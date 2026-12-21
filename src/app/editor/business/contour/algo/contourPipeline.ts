// contourPipeline.ts — 提轮廓流水线（**不依赖 React**，只依赖 DOM canvas）
//
// 为什么单独成模块（用户口径："不要补丁式，片面处理修复" + "自动必须和手工同一条逻辑"）：
//   同一套「解码图片 → 生成蒙版 → 提轮廓 → 配对 → 回填」现在要跑在两个地方：
//     ① 编辑页挂载时自动跑（ImageProcessor.runAutoFill）
//     ② 核对面板【Save + DXF】之后**在后台静默跑**（用户口径：不要"待处理"入口、无需提示）
//   两处必须是**同一份代码**：以前"手工 3 次平滑、自动 3 次各写一份"就出过"手工对、自动不对"。
//   所以这里放的都是纯计算/纯 DOM 函数，编辑页改为 import 它们，不再各自留一份副本。
//
// 本模块的原样搬迁来源：ImageProcessor.tsx 的 generateMask / buildContoursFromMask /
// buildHandoffJob / applyPatches 内核 / CONTOUR_COLORS / 类型 ContourData·JobState。
import { extractContourGroups, getMinAreaRect, type Rect } from './vision';
import { boxBlurChannel } from './boxBlur';
import { DEFAULT_SIMPLIFY_PX } from './simplify';
import { convertToBezierPoints, type BezierPoint } from './bezier-utils';
import { anchorsFromPoints, anchorsToCommands, type PathCommand } from './pathModel';
import { rowsToParts, buildFillRows } from './autoFillRun';
// 图片指纹（旧项目在 utils/pendingItems.js；我们只需指纹部分，见 lib/fingerprint.ts）
import { itemFingerprint } from './fingerprint';
import type { ReadUnit } from './aiRead';
import { hasAlphaChannel, matteSolidBackground } from './whiteBgMatte';

export type ContourData = {
  id: string;
  label: string;
  points: BezierPoint[];
  /**
   * 平滑标记平行数组 —— 目标站 `_penSmoothPoints` 的等价字段（**权威源**）
   * true = 平滑（两侧控制柄联动） / false = 尖角（各自独立）
   * 与 points 等长、按下标对应；缺失时回退读 point.type
   */
  _penSmoothPoints?: boolean[];
  holes: BezierPoint[][];
  /** 孔也有各自的平滑标记（与 holes 一一对应） */
  _holeSmoothPoints?: boolean[][];
  pointsHistory: BezierPoint[][];
  /** 撤销栈里的平滑标记快照（与 pointsHistory 一一对应） */
  _pointsSmoothHistory?: boolean[][];
  /**
   * 撤销栈里的**圆角半径**快照（与 pointsHistory 一一对应、等长）
   * 为什么要有它：pointsHistory 只存点，半径不跟着进栈的话 Ctrl+Z 回退不了圆角
   */
  _cornerRadiusHistory?: number[];
  /**
   * ★ **主数据源**：路径命令流（目标站 `_pathContent`，源码 fyt L211308/L211340）
   *
   * 模型（与源码一致）：
   *   · 一条 `move-to` 起一条子路径 → 多子路径（孔 / 拆开的个体）就是同一条命令流里的多个 move-to
   *   · 锚点由它反推（源码 `aX` L20985），闭合状态由「最后一条 move-to 的点 == 最后一个端点」判定（`Stt` L26562）
   *   · 渲染优先级（源码 `Eu` L26706）：**有 `_pathContent` 就用它**，否则才用 `_penPoints` 重建
   *
   * 坐标系：源码存「图层局部坐标 + x/y 偏移」（fyt L211292-211304 减 minX/minY）；
   *         我们全项目（渲染 / 命中 / 导出 / 布尔）都用画布**绝对像素**，故这里也存绝对坐标 ——
   *         刚体平移不改变几何，混用两套坐标系才会出错。
   */
  _pathContent?: PathCommand[];
  rect: Rect | null;
  selectedAnchorIndices: number[];
  primarySelectedIdx: number | null;
  visible: boolean;
  locked: boolean;
  /**
   * 布尔组：本条是某组成员时指向组 id（源码 `parentGroupId` L11862）。
   *
   * ⚠ 这三个字段是**轮廓级**的（源码里挂在图形对象上），不是作业级的 ——
   * `JobState` 里那几个同名字段是早期占位，读写一律走这里。
   * 语义：成员**不删**、只打标 → 所以随时能切 4 种运算、能一键打散还原。
   */
  parentGroupId?: string;
  /** 本条本身就是一个布尔组（对应源码 `kind:'group'` + `boolType`） */
  isBoolGroup?: boolean;
  /** 布尔组的运算类型（源码 `boolType`）；谁先选谁是相减的底 */
  boolType?: 'union' | 'difference' | 'intersection' | 'exclude';
  /**
   * 轮廓描边色（目标站 `t.strokeColor`）—— **每个轮廓一份**
   * 目标站 gL 的「描边」圆色块直接写回被选中图形对象的这个字段
   */
  color: string;
  /**
   * 轮廓填充色（目标站 `t.fillColor`）—— **每个轮廓一份**
   * 缺省 = 不填充（目标站 fillColor 为 "transparent" 时走 none 变体）
   */
  fillColor?: string;
  /**
   * 轮廓真实描边宽度（目标站 `t.strokeWidth`，单位 = 图像像素）—— **每个轮廓一份**
   * 用途：① 渲染时按真实宽度画描边；②「描边转轮廓」按这个宽度外扩生成填充轮廓
   * 缺省 = 不描边
   */
  strokeWidth?: number;
  /**
   * 圆角半径（目标站 `layer.cornerRadius`，单位 = 图像像素）—— **每个轮廓一份**
   * ★ 只存半径，**不存算好的路径**：渲染时现算（源码 `Eu` L26698 → `Ctt` L26595）
   * ★ 规则：只对「两侧都没有控制柄」的尖角倒角；
   *        切线长 = min(radius / tan(θ/2), 邻边*0.49)（源头 0.49 截断，见 Ctt L26638）
   * 缺省 / 0 = 直角；UI 上限 = min(图形像素宽, 高) / 2（源码 L150026-150027）
   */
  cornerRadius?: number;
  /* ★ GB-16 P6 删掉「变换六件套」rotation / flipX / flipY / originalWidth / originalHeight：
   *   2026-11-13 加进来后从没被写过（画布上没有旋转 / 翻转轮廓的入口），只有锚点编辑在判断它们。
   *   零件在排版里的朝向是排版卡的事（layout.partOverrides，D6），不在轮廓几何上。 */
  physicalWidth: number;
  physicalHeight: number;
  copyCount: number;
  /** 物料名称（用料表「名称」列）：页面字段回填 + DXF 里的 TEXT 文字 */
  partName?: string;
  /** ★ 用料表**行身份**（rid）：交接带来、回填写进轮廓 —— 导出/反写按身份绑定（不靠名称） */
  partRowId?: string;
  /** 物料类别（用料表「类别」列）：只用于**导出文件名**（模板变量 {category}）；分文件只看「名称」（用户口径 2026-10-05） */
  partCategory?: string;
  /** 常规尺寸（已去掉"空…"挖空段）：页面字段回填 */
  sizeText?: string;
  /** 轻量提示（未配对/被抢/轮廓与尺寸比例不符/图上没读到名称）—— 显示在"尺寸"字段旁，空 = 正常 */
  sizeHint?: string;
  /**
   * 这条轮廓怎么来的：pen = 钢笔/形状工具（含用料表矩形），extract = 自动提取。
   * 异常清理只针对提取件。旧数据缺字段时按默认名推断。
   */
  origin?: "pen" | "extract";
};


export type JobState = {
  id: string;
  name: string;
  url: string;
  imageElement: HTMLImageElement;
  maskCanvas: HTMLCanvasElement;

  threshold: number;
  invertMask: boolean;
  /**
   * 最小面积过滤（像素²）—— 源项目把它硬编码在调用处（200），这里接成字段。
   * 与 threshold / simplifyPx 一起构成"提取质量"三旋钮（invertMask 是死字段，不做旋钮）。
   */
  minArea?: number;
  /** 锚点精简度（像素，GB-19）：精简后轮廓离原始像素边界的最大偏差，默认 DEFAULT_SIMPLIFY_PX */
  simplifyPx?: number;
  status: 'selection' | 'preview';
  areaUnit: 'm2' | 'ft2';

  contours: ContourData[];
  activeContourId: string | null;
  /** 布尔组：该轮廓是某组成员时指向组 id（源码 parentGroupId L11862） */
  parentGroupId?: string;
  /** 该轮廓本身是一个布尔组（对应源码 kind:'group' + boolType） */
  isBoolGroup?: boolean;
  /** 布尔组的运算类型（源码 boolType） */
  boolType?: 'union' | 'difference' | 'intersection' | 'exclude';
  /** 多选轮廓 id（布尔运算需要 ≥2 条；对应源码 selectedLayerIds） */
  selectedContourIds?: string[];
  /** 正在编辑的布尔组 id（源码 editingBoolGroupId） */
  editingBoolGroupId?: string | null;

  /** 底图的像素宽高。**要跟着作业一起存**：后台静默跑的时候手里没有 imageElement
   *（作业是从后端/本地取回来的，只有数据），而配对需要图片尺寸才能把定位框映到轮廓上。 */
  imgW?: number;
  imgH?: number;

  /** 交接项的**稳定 id**（见 utils/contourHandoff：底图↔作业项严格一一对应）。
   *  取图时按它回到交接记录里精确取这一项，**不用名字**（名字会撞名 → 底图串格）。 */
  itemId?: string;

  /** 顶栏缩略图用的小图 dataURL（长边 ≤ THUMB_MAX_SIDE）。
   *  为什么单独存一份：缩略图只有 64px，而 `url` 是整幅原图（3072² = 9.4M 像素）。
   *  10 张大图同时挂 `<img src={url}>` → 浏览器要解码 10 幅全图（≈377MB）才能显示 10 个 64px 方块，
   *  这是"进用料表 / 进 Contour 都卡"的一大块内存与解码开销。存小图后按需解码的成本几乎为 0。
   *  ⚠ 它必须**参与持久化**（不是运行时字段）：恢复作业时没有 imageElement，现算不出来。 */
  thumb?: string;
};

/**
 * 前景判定阈值（alpha，0-255 口径）。
 * 源项目把 128 存进 JobState 却从未接线（等值线硬编码 0.5）——
 * 现在 vision 已接上，换算 (128-0.5)/255 = 0.49804 **精确复现**那个 0.5。
 * 所以"默认值 = 源项目行为"，不是近似。
 */
export const DEFAULT_THRESHOLD = 128;

/**
 * 最小面积过滤（像素²）。源项目硬编码在调用处 `extractContourGroups(imgData, 0, 200)` 的第三个参数。
 * 作用：小于此面积的碎片直接丢弃（图纸上的小螺丝、孔屑最容易误检）。
 */
export const DEFAULT_MIN_AREA = 200;

/** 锚点精简度默认值（像素）：值由 simplify.ts 持有，这里转出给 params.ts（与另两个默认值同一出口）。 */
export { DEFAULT_SIMPLIFY_PX };

// 顶栏缩略图小图的长边像素（96 够 64px 显示框用，PNG 体积约 5~15KB/张）
const THUMB_MAX_SIDE = 96;

/** 生成小缩略图 dataURL（长边 ≤ max）。原图解码一次就顺手算出来，之后缩略图条只解码这张小图。
 *  用 PNG 而不是 JPEG：底图是抠好底的（带 alpha），JPEG 会把透明区压成黑块。
 *  任何失败（桩 canvas / 尚未解码 / 跨域污染）都返回空串 —— 调用方退回用原图 url，不影响功能。 */
export function makeThumb(img: HTMLImageElement | null | undefined, max = THUMB_MAX_SIDE): string {
  try {
    const w = Number(img?.width || 0);
    const h = Number(img?.height || 0);
    if (!img || w <= 0 || h <= 0) return '';
    const s = Math.min(1, max / Math.max(w, h));
    const tw = Math.max(1, Math.round(w * s));
    const th = Math.max(1, Math.round(h * s));
    const c = document.createElement('canvas');
    c.width = tw;
    c.height = th;
    const ctx = c.getContext('2d');
    if (!ctx) return '';
    ctx.drawImage(img, 0, 0, tw, th);
    const url = c.toDataURL('image/png');
    return typeof url === 'string' && url.startsWith('data:image') ? url : '';
  } catch (e) {
    return '';
  }
}

// 轮廓配色（按序号循环）；编辑页手动加轮廓也用这一份，保证同一张图上配色口径一致
export const CONTOUR_COLORS = ['#3b82f6', '#ef4444', '#22c55e', '#f59e0b', '#8b5cf6', '#ec4899', '#06b6d4', '#f97316', '#14b8a6', '#6366f1'];

/** 蒙版画布 → 它当前承载的"像素尺寸签名"。用来判断"这份蒙版还算不算数"。
 *  为什么用 WeakMap 而不是画布上的 dataset：不污染 DOM、也不怕桩 canvas 没有 dataset；
 *  画布被 GC 时条目自动消失，不占内存。 */
const maskSig = new WeakMap<HTMLCanvasElement, string>();
const maskSignature = (job: JobState): string => (
  `${Number(job?.imageElement?.width || 0)}x${Number(job?.imageElement?.height || 0)}`
);

/** 由图片的 alpha 通道生成蒙版（自带 2px 盒式模糊，消掉锯齿边缘）。
 *  原样搬自 ImageProcessor（那段只有 job 一个入参，天然可复用）。
 *  ⚠ 它**只读 alpha**，与 `threshold` / `invertMask` 无关 —— 所以这两个字段变化时不必重算。 */
export function generateMask(job: JobState): void {
  const w = job.imageElement.width;
  const h = job.imageElement.height;

  if (job.maskCanvas.width !== w || job.maskCanvas.height !== h) {
    job.maskCanvas.width = w;
    job.maskCanvas.height = h;
  }

  const mCtx = job.maskCanvas.getContext('2d', { willReadFrequently: true });
  if (!mCtx) return;

  mCtx.drawImage(job.imageElement, 0, 0);
  const imgData = mCtx.getImageData(0, 0, w, h);
  const data = imgData.data;
  const size = w * h;

  // 2px 盒式模糊：统一走 lib/boxBlur（类型数组 + 同序累加 → 与原 `new Array(size)` 版**逐位相同**，
  // 3072² 实测 944ms → 426ms）。原实现是三个装箱 double 数组 + 每像素 5 次内层循环。
  const blurred = boxBlurChannel(data, w, h, { stride: 4, offset: 3, divisor: 1 });

  for (let i = 0; i < size; i++) {
    const v = Math.round(blurred[i]);
    const idx = i * 4;
    data[idx] = v;
    data[idx + 1] = v;
    data[idx + 2] = v;
    data[idx + 3] = v;
  }
  mCtx.putImageData(imgData, 0, 0);
  // 登记签名：这份画布现在确实装着"这张尺寸的图"的蒙版了（见 ensureMask）
  if (size > 0) maskSig.set(job.maskCanvas, maskSignature(job));
}

/** **按需**生成蒙版（幂等）：已经算过且尺寸没变就直接返回 true，不重算。
 *
 *  为什么需要它（用户口径：进 Contour 很卡、点不成功）：
 *    蒙版是 3072² 上的整幅模糊，单张 ≈560ms（纯同步、不可中断）。恢复作业时**无条件**给
 *    每一张都算一遍 = 10 张白占 5.6 秒主线程，而 Contour **一次只看一张图**、且恢复出来的
 *    作业大多停在 preview 态（根本不看蒙版）—— 这份时间与内存全是白花的。
 *    改为按需后：进页面不再预跑，真正要用（切到选择模式 / 手刷蒙版 / 提轮廓）时才在那一张上算。
 *
 *  幂等判据 = "画布 + 像素尺寸签名"：
 *    · 没算过 → 算（并登记签名）
 *    · 算过、尺寸没变 → 直接返回（改 threshold 滑块不再无意义重算 560ms）
 *    · 尺寸变了（换了图）→ 重算
 *    · 用户用手刷改过蒙版 → 签名仍在，不会被覆盖（手刷结果必须保留）
 *  蒙版画布在恢复时是 **0×0** 的（不预分配 = 不占 37.7MB/张），首次 ensureMask 才会真正分配尺寸。
 */
export function ensureMask(job: JobState | null | undefined): boolean {
  const cv = job?.maskCanvas;
  if (!cv || !job?.imageElement) return false;
  const sig = maskSignature(job);
  if (cv.width > 0 && cv.height > 0 && maskSig.get(cv) === sig) return true;
  generateMask(job as JobState);
  return maskSig.get(cv) === sig;
}

/**
 * 轮廓（主环 + 孔）→ `_pathContent` 命令流（一条 `move-to` 一条子路径）
 *
 * 源码依据：
 *   · 创建时：`fyt` L211308 `const g = ko(u, f)` / L211340 `_pathContent: g`
 *   · 孔 = 额外子路径：同一份命令流里第二个 `move-to` 起头（`pathContentSubpaths` 可切出来）
 *   · 闭合标志由首尾点是否重合决定，不是字段（见 `isCommandsClosed`，源码 `Stt` L26562）
 */
export function buildPathContent(
  points: BezierPoint[],
  holes: BezierPoint[][],
  closed: boolean,
): PathCommand[] {
  const cmds = anchorsToCommands(anchorsFromPoints(points), closed);
  for (const h of holes ?? []) {
    if (!h || h.length < 2) continue;
    cmds.push(...anchorsToCommands(anchorsFromPoints(h), true));
  }
  return cmds;
}

/** 蒙版 → 轮廓（含孔洞、锚点精简、最小外包矩形）。原样搬自 ImageProcessor。 */
export function buildContoursFromMask(job: JobState): ContourData[] {
  // 蒙版按需生成：恢复出来的作业**不预生成**蒙版（省 560ms/张 + 37.7MB/张），
  // 真正要提轮廓时才在这一张上算。算过且尺寸没变则直接命中，不重算。
  ensureMask(job);
  // 防御：蒙版按需化之后，画布可能是 0×0（图片没解码出来 / 作业缺 imageElement 时 ensureMask 补不上尺寸）。
  // 此时 `getImageData(0, 0, 0, 0)` 会抛 IndexSizeError —— 直接返回空，让调用方走"没提到轮廓"的正常分支。
  if (!job.maskCanvas.width || !job.maskCanvas.height) return [];
  const mCtx = job.maskCanvas.getContext('2d');
  if (!mCtx) return [];
  const imgData = mCtx.getImageData(0, 0, job.maskCanvas.width, job.maskCanvas.height);
  /**
   * 【2026-11-08 偏离说明（用户选 B）】源项目这里写死 `extractContourGroups(imgData, 0, 200)` ——
   *   那个 0 传进未接线的形参是空转；现在 vision 已接上 threshold，**必须改传 job.threshold**，
   *   否则 0 会变成"alpha≥0 全算前景"（整幅图当一个轮廓），是实打实的错。
   *   minArea / simplifyPx 同理，缺字段时兜到默认值（200 / 2px），漏传不会跑飞。
   */
  const groups = extractContourGroups(
    imgData,
    Number(job.threshold ?? DEFAULT_THRESHOLD),
    Number(job.minArea ?? DEFAULT_MIN_AREA),
    Number(job.simplifyPx ?? DEFAULT_SIMPLIFY_PX),
  );
  if (groups.length === 0) return [];

  /*
   * ★ GB-19（用户 2026-11-26 选 1a/2a）：锚点精简已在 extractContourGroups 里一步做完
   *   （simplify.simplifyRing：RDP + 共线合并 + 面积回正）。原来这里的「角点保护平滑」删掉：
   *   默认 30° 时像素台阶 100% 被判角点 → 它从来没生效过；调高后它又会把直边磨圆、面积缩水。
   *
   * ★ 2026-11-30 试过再叠一层「几何拟合」(algo/fit.ts)，实测**否决并删除**：
   *   真实夹具逐层对照（scripts/diag-real.ts）显示 simplify 之后偏离原始仅 1.9px、
   *   锚点已降到 25~70 个；再走 fit 反而变成偏离 9~40px、锚点涨到 79~288 个，
   *   凸角数虚增（19→86）、面积漂 4%。原因：RDP 留下的角点是**真实特征**（剪口/突出角），
   *   折线连接它们才是正确的 CAD 几何；拟合给直边加鼓包、把拐角磨成曲线 = 吃掉特征。
   *   → 锯齿由 simplify 的 ε 控制，不在这一层解决。
   */
  return groups.map((group, idx) => {
    const ext = group.exterior;
    const holes = group.holes;
    const rect = getMinAreaRect(ext);
    const bezierPts = convertToBezierPoints(ext, false);
    const bezierHoles = holes.map(h => convertToBezierPoints(h, false));
    return {
      id: Math.random().toString(36).substring(7),
      label: `轮廓 ${idx + 1}`,
      origin: "extract",
      points: bezierPts,
      holes: bezierHoles,
      // ★ 主数据源（源码 fyt L211340）：提取出来的环天然闭合，故 closed=true
      _pathContent: buildPathContent(bezierPts, bezierHoles, true),
      pointsHistory: [],
      rect,
      selectedAnchorIndices: [],
      primarySelectedIdx: null,
      visible: true,
      locked: false,
      /**
       * 初始颜色 = 空串（= 渲染层用令牌默认色 var(--accent)）。
       * 用户 2026-11-08：「初始状态，颜色对齐我们令牌，不要搞花里胡哨的」
       * —— 原来按彩虹表逐条分配红/蓝/绿/橙，一张图纸提出来像调色盘。
       * 空串而不是写死 hex：改令牌自动生效，数据里不复制令牌值。
       */
      color: "",
      physicalWidth: 100,
      physicalHeight: 80,
      copyCount: 1,
    };
  });
}

/** 交接里的一项（一张图） → 可用的作业对象（解码图片 + 建蒙版画布 + 生成蒙版）。
 *  原样搬自 ImageProcessor.buildHandoffJob；新增的是把像素宽高一起记在作业上（imgW/imgH）。 */
export async function buildHandoffJob(
  item: any,
  index: number,
  /** \u2605 2026-12-20\uff1a\u767d\u5e95\u62a0\u56fe\u7684\u5bb9\u5dee/\u7fbd\u5316\u53c2\u6570\uff0c\u7531\u8c03\u7528\u65b9\uff08extract.ts\uff09\u4ece\u9762\u677f\u53c2\u6570\u4f20\u8fdb\u6765\u3002
   *  \u7f3a\u7701\u65f6\u56de\u843d\u5230 whiteBgMatte.ts \u81ea\u5df1\u7684\u9ed8\u8ba4\u503c\uff08\u51fd\u6570\u5185\u90e8\u5df2\u6709\u9ed8\u8ba4\uff09\u3002\u4e0e threshold \u4e09\u65cb\u94ae\u4e0d\u540c\uff1a
   *  \u8fd9\u4e24\u4e2a\u5fc5\u987b\u5728 buildHandoffJob \u8fd0\u884c\u671f\u95f4\u5c31\u7528\u4e0a\uff08\u51b3\u5b9a alpha \u600e\u4e48\u751f\u6210\uff09\uff0c\u4e0d\u80fd\u7528\"\u8dd1\u5b8c\u518d\u8986\u76d6\"\u7684\u5957\u8def\u3002 */
  matteOpts?: { tolerance?: number; feather?: number },
): Promise<JobState> {
  const img = new Image();
  let matteApplied = false; // 防重入：处理成功后会重新赋值 img.src 触发第二次 onload，这次要直接放行
  await new Promise<void>((resolve, reject) => {
    img.onload = () => {
      if (matteApplied) {
        // 第二轮 onload（上一轮把 img.src 换成了处理后的 data URL）：直接完成，不再探测——
        // 否则会重复 toDataURL/重新赋值 img.src，造成 onload 死循环。
        resolve();
        return;
      }
      // ★ 2026-12-20（白底抠图预处理）：大模型生图稳定产出的是「纯白背景」而非真正透明
      //   背景——generateMask() 只认 alpha 通道，不处理就会把整张图当成一块前景。这里在
      //   图片刚解码完成、还没进入 mask 流程之前，检测一次：已经带真实 alpha 的图（用户
      //   自己上传的、本来就抠好的 PNG）直接跳过，不重复处理、不误伤已有素材；没有 alpha
      //   的图尝试用「已知纯色背景」的确定性算法（flood fill + 颜色距离 + 边缘羽化）抠出
      //   近似透明背景，成功就把结果画回同一张图（img.src 替换成处理后的 data URL），后续
      //   generateMask()/buildContoursFromMask() 完全不用改，天然吃到这份 alpha。
      //   识别不到可信的纯色背景（复杂背景照片）时按兜底原样放行，不强行处理、不破坏原图。
      try {
        const probe = document.createElement('canvas');
        probe.width = img.width;
        probe.height = img.height;
        const pctx = probe.getContext('2d', { willReadFrequently: true });
        if (pctx && img.width > 0 && img.height > 0) {
          pctx.drawImage(img, 0, 0);
          const probeData = pctx.getImageData(0, 0, img.width, img.height);
          if (!hasAlphaChannel(probeData.data, img.width, img.height)) {
            const matted = matteSolidBackground(probeData.data, img.width, img.height, matteOpts);
            if (matted) {
              pctx.putImageData(probeData, 0, 0);
              matteApplied = true;
              img.src = probe.toDataURL('image/png');
              return; // 等待新一轮 onload；这次会命中下面的 matteApplied 分支直接完成，不再重复探测
            }
          }
          // 已经有 alpha，或者没能识别出可信的纯色背景：原图不用动，直接完成。
        }
      } catch {
        // 探测/处理失败：原样使用这张图，不阻断主流程。
      }
      resolve();
    };
    img.onerror = () => reject(new Error('图片解码失败（交接数据可能已损坏）'));
    img.src = String(item?.image || '');
  });
  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = img.width;
  maskCanvas.height = img.height;
  const job: JobState = {
    id: Math.random().toString(36).substring(7),
    name: item?.name || `图 ${index + 1}`,
    url: String(item?.image || ''),
    imageElement: img,
    maskCanvas,
    threshold: DEFAULT_THRESHOLD,
    invertMask: true,
    minArea: DEFAULT_MIN_AREA,
    simplifyPx: DEFAULT_SIMPLIFY_PX,
    // 图片指纹（内容指纹）：判定"这张图之前提过轮廓没有" —— 图没变就不该重提（用户口径）
    srcFingerprint: itemFingerprint({ image: item?.image }),
    status: 'selection',
    areaUnit: 'm2',
    contours: [],
    activeContourId: null,
    imgW: img.width,
    imgH: img.height,
    // 记住"我是交接里的哪一项"：以后取底图按 id 精确取，不按名字（撞名会串格）
    itemId: handoffItemId(item, index),
    // 缩略图小图：原图已经解码好了，顺手算一张（缩略图条只解码它，不再解码整幅原图）
    thumb: makeThumb(img),
  } as JobState;
  generateMask(job);
  return job;
}

/** 交接项的**稳定 id** —— 唯一口径，只此一处。
 *  为什么必须收敛：建作业、上传图片写路径、恢复取图三处都要用同一个 id；
 *  先前"一处写 String(i)、一处写 it{i}"就会永远对不上 → 等于底图没绑定（用户口径：每个图区一一对应）。
 *  有自带 id 用它（核对面板组装交接时会给），缺省按下标（列表页单图上传这类没有 id 的场景）。 */
export const handoffItemId = (item: any, index = 0) => (
  item?.id != null ? String(item.id) : `it${index}`
);

/** 在交接记录里找到**这个作业项对应的那一项**（一一对应，绝不用名字当唯一身份）。
 *  顺序：① itemId（精确）→ ② 名字（老记录没存 itemId）→ ③ 下标（最老记录）。
 *  注：②③ 只在老数据上生效；新数据一律走 ①。 */
export const findHandoffItem = (items: any[], job: any, index = 0): any => {
  const list: any[] = Array.isArray(items) ? items : [];
  const id = job?.itemId != null ? String(job.itemId) : '';
  if (id) {
    const idx = list.findIndex((x, k) => x && handoffItemId(x, k) === id);
    if (idx >= 0) return list[idx];
  }
  const byName = list.find((x) => x && x.name === job?.name);
  if (byName) return byName;
  return list[index] || null;
};

/** 作业的像素尺寸：优先内存里的 imageElement（编辑页），否则用存下来的 imgW/imgH（后台静默跑）。
 *  两者都没有时退回 1（宁可配对退化成"按顺序"，也不能抛错整批失败）。 */
export const jobImageSize = (job: any): { imageW: number; imageH: number } => {
  const w = Number(job?.imageElement?.width || job?.imgW || 0);
  const h = Number(job?.imageElement?.height || job?.imgH || 0);
  return { imageW: w > 0 ? w : 1, imageH: h > 0 ? h : 1 };
};

/** 行 + 定位框 + 轮廓 → 回填行（配对 + 提示）。新图路径与"复用已有轮廓"路径共用这一处，
 *  保证两条路径的配对口径完全一致。 */
export function computeFill({ jobId, contours, rows, boxes, rowIds, unit, imageW, imageH }: {
  jobId: string;
  contours: ContourData[];
  rows?: string[][];
  boxes?: unknown[];
  /** ★ 与 rows 同长同下标的**行身份**（rid）——回填时写进轮廓，导出/反写按身份绑定 */
  rowIds?: string[];
  unit: ReadUnit;
  imageW: number;
  imageH: number;
}): { rows: ReturnType<typeof buildFillRows>['rows']; unpaired: string[] } {
  const parts = rowsToParts({ rows: rows || [], boxes: boxes || [], rowIds: rowIds || [], unit });
  return buildFillRows({ jobId, parts, contours: contours as any, imageW, imageH });
}

/** 回填补丁 → 写进作业列表（**纯函数**：不碰 React state，编辑页与后台静默跑共用）。
 *  原样搬自 ImageProcessor.applyPatches 的内核：只改 名称/类别/尺寸/数量/提示，
 *  不动 points/holes/历史；锁定轮廓一律跳过（"只修尺寸"的补丁例外）。 */
export function applyPatchItems<T extends { id: string; contours: ContourData[] }>(
  jobs: T[],
  items: { jobId: string; contourId: string; patch: Partial<ContourData>; sizeFixOnly?: boolean }[],
): T[] {
  if (!items || items.length === 0) return jobs;
  const byJob = new Map<string, Map<string, { patch: Partial<ContourData>; sizeFixOnly?: boolean }>>();
  for (const it of items) {
    const m = byJob.get(it.jobId) || new Map<string, { patch: Partial<ContourData>; sizeFixOnly?: boolean }>();
    m.set(it.contourId, { patch: it.patch, sizeFixOnly: it.sizeFixOnly });
    byJob.set(it.jobId, m);
  }
  return jobs.map((job) => {
    const m = byJob.get(job.id);
    if (!m) return job;
    return {
      ...job,
      contours: job.contours.map((c) => {
        const hit = m.get(c.id);
        if (!hit || (c.locked && !hit.sizeFixOnly)) return c;
        return { ...c, ...hit.patch };
      }),
    };
  });
}

/** 一批交接里的一项该不该"复用已有轮廓"：按**图片内容指纹**判定（不是文件名）。
 *  命中 → 只重算配对/回填，几何一个点都不动（手工改过、手工删过的轮廓原样保留）。 */
export const findReusableJob = (jobs: JobState[], item: any): JobState | null => {
  const fp = itemFingerprint({ image: item?.image });
  if (!fp) return null;
  return jobs.find((j) => (j as any).srcFingerprint === fp) || null;
};
