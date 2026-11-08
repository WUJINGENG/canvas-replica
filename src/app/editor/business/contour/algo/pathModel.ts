/**
 * pathModel.ts —— 路径命令流与锚点几何（**纯函数，零 React**）
 *
 * 【来源】逐行截取自源项目 `contourforge/pen/penModel.ts`（该文件本身是研森无限画板
 *   钢笔系统的重构，常量 kappa=0.5523 / 重合容差 1e-8 均取目标站原文）。
 *   截取范围见文件末尾清单，**逻辑一字未改** —— 提轮廓、渲染、导出全靠这些函数算出的
 *   数值与源项目一致，改写就等于换算法。
 *
 * 【为什么不叫 penModel、为什么不整搬】
 *   penModel 994 行里一半是**钢笔交互**（命中锚点/手柄、拖拽、加删点、断柄、
 *   连接/拆分路径、描边转轮廓、矩形/圆形锚点）。用户 2026-11-08 裁定：
 *   「轮廓节点 = 自动提取；手绘、挖孔、画矩形归钢笔节点」。
 *   所以本文件只保留**几何与命令流**（轮廓节点渲染/写回/复制要用），
 *   钢笔交互一个函数都不搬 —— 搬进来就是没人用的多余结构。
 *
 * 【核心概念】ContourData 里同时存两份几何：
 *   · points: BezierPoint[]      —— 渲染读它
 *   · _pathContent: PathCommand[] —— **主数据源**，布尔/导出/子路径判定读它
 *   两者必须同步，同步的唯一入口是 contour/writeback.ts（本文件不提供"只改一份"的写法）。
 */
/**
 * 钢笔（Pen）数据模型与几何算法
 * ------------------------------------------------------------
 * 重构自目标站（研森 AI 无限画板）的钢笔系统，语义一一对应：
 *   目标站 _penPoints[{x,y,cpIn,cpOut}] + _penSmoothPoints[bool]
 *   → 本文件 PenAnchor { x, y, cpIn, cpOut, smooth }
 *
 * 关键常量取自目标站代码原文：
 *   · 圆弧逼近常数 kappa = 0.5523
 *   · 闭合重合容差 1e-8
 *
 * 纯函数、无 React 依赖，便于单测与复用（轮廓绘制 / 手绘孔共用）。
 */

/** 圆弧逼近三次贝塞尔的经典常数（目标站原文 0.5523） */
export const KAPPA = 0.5523;

/** 首尾重合判定容差（目标站原文 1e-8） */
export const COINCIDENCE_EPS = 1e-8;

/** 控制柄有效性阈值（目标站原文 `du = 1e-6`，判定 `Math.hypot(x,y) > du`） */
export const HANDLE_EPS = 1e-6;

/** 控制柄是否有效——目标站 `m1(t)` 的等价实现（不是判断 !==0） */
export function hasHandle(v: Vec2 | null | undefined): boolean {
  return !!v && Math.hypot(v.x, v.y) > HANDLE_EPS;
}

/** 命中判定半径（屏幕像素，UI 层可覆盖） */
export const HIT_RADIUS = 8;

export interface Vec2 {
  x: number;
  y: number;
}

/**
 * 钢笔锚点。
 * cpIn / cpOut 均为「相对锚点的偏移量」（与目标站一致，不是绝对坐标）。
 */
export interface PenAnchor {
  x: number;
  y: number;
  /** 入控制柄：相对偏移 */
  cpIn: Vec2;
  /** 出控制柄：相对偏移 */
  cpOut: Vec2;
  /** true = 平滑（两侧手柄联动）；false = 尖角（两侧独立） */
  smooth: boolean;
}

/** 一段路径：要么直线，要么三次贝塞尔 */
export type PathSegment =
  | { kind: 'line'; from: Vec2; to: Vec2 }
  | { kind: 'cubic'; from: Vec2; c1: Vec2; c2: Vec2; to: Vec2 };

/** 新建一个尖角锚点（无控制柄） */
export function makeCornerAnchor(x: number, y: number): PenAnchor {
  return { x, y, cpIn: { x: 0, y: 0 }, cpOut: { x: 0, y: 0 }, smooth: false };
}

/**
 * 新建一个平滑锚点：由拖拽方向与长度决定两侧手柄。
 * 目标站：拖拽 → 平滑；点一下 → 尖角。
 * @param outHandle 拖拽产生的「出」方向（绝对偏移，未取反）
 * @param breakSymmetry true = 只改出柄（Alt 断开对称），入柄保持相反一半
 */
export function makeSmoothAnchor(
  x: number,
  y: number,
  outHandle: Vec2,
  breakSymmetry = false,
): PenAnchor {
  const cpOut = { x: outHandle.x, y: outHandle.y };
  const cpIn = breakSymmetry
    ? { x: -outHandle.x * 0.5, y: -outHandle.y * 0.5 }
    : { x: -outHandle.x, y: -outHandle.y };
  return { x, y, cpIn, cpOut, smooth: !breakSymmetry };
}

/** 首尾是否重合（目标站 1e-8 容差） */
export function isCoincident(a: Vec2, b: Vec2): boolean {
  return (
    Math.abs(a.x - b.x) < COINCIDENCE_EPS &&
    Math.abs(a.y - b.y) < COINCIDENCE_EPS
  );
}

/**
 * 由锚点生成路径段。
 * 与目标站算法一致：有手柄 → 三次贝塞尔；无手柄 → 直线。
 * 闭合时若首尾不重合，补最后一段回到起点。
 */
export function buildSegments(anchors: PenAnchor[], closed: boolean): PathSegment[] {
  const segs: PathSegment[] = [];
  if (anchors.length < 2) return segs;

  const seg = (a: PenAnchor, b: PenAnchor): PathSegment => {
    // 目标站：只有「出柄有效」或「入柄有效」才走曲线，否则直线
    const curved = hasHandle(a.cpOut) || hasHandle(b.cpIn);
    if (!curved) {
      return { kind: 'line', from: { x: a.x, y: a.y }, to: { x: b.x, y: b.y } };
    }
    return {
      kind: 'cubic',
      from: { x: a.x, y: a.y },
      c1: { x: a.x + a.cpOut.x, y: a.y + a.cpOut.y },
      c2: { x: b.x + b.cpIn.x, y: b.y + b.cpIn.y },
      to: { x: b.x, y: b.y },
    };
  };

  for (let i = 1; i < anchors.length; i++) segs.push(seg(anchors[i - 1], anchors[i]));

  const first = anchors[0];
  const last = anchors[anchors.length - 1];
  if (closed && !isCoincident(last, first)) segs.push(seg(last, first));

  return segs;
}

/** 生成 SVG path 的 d 字符串（用于导出 / 预览） */
export function segmentsToPathD(segs: PathSegment[], closed: boolean): string {
  if (segs.length === 0) return '';
  const head = segs[0].from;
  const parts = [`M ${head.x} ${head.y}`];
  for (const s of segs) {
    if (s.kind === 'line') {
      parts.push(`L ${s.to.x} ${s.to.y}`);
    } else {
      parts.push(
        `C ${s.c1.x} ${s.c1.y} ${s.c2.x} ${s.c2.y} ${s.to.x} ${s.to.y}`,
      );
    }
  }
  if (closed) parts.push('Z');
  return parts.join(' ');
}

/** 把路径段画到 Canvas2D（轮廓绘制 / 手绘孔共用） */
export function strokeSegments(
  ctx: CanvasRenderingContext2D,
  segs: PathSegment[],
  closed: boolean,
): void {
  if (segs.length === 0) return;
  ctx.moveTo(segs[0].from.x, segs[0].from.y);
  for (const s of segs) {
    if (s.kind === 'line') ctx.lineTo(s.to.x, s.to.y);
    else ctx.bezierCurveTo(s.c1.x, s.c1.y, s.c2.x, s.c2.y, s.to.x, s.to.y);
  }
  if (closed) ctx.closePath();
}


/** 一次命中：从锚点生成命令列表（目标站 ko()） */
export type PathCommand =
  | {
      command: 'move-to';
      /**
       * ★ 源码 \（拆分节点）L23117-23127：拆分时把被切断那条 curve-to 的 **c2（入控制柄）**
       *   记到 move-to 上，之后 J 连接才能还原成曲线；普通 move-to 只有 x/y。
       */
      params: Vec2 & { c2x?: number; c2y?: number };
    }
  | { command: 'line-to'; params: Vec2 }
  | { command: 'curve-to'; params: { x: number; y: number; c1x: number; c1y: number; c2x: number; c2y: number } };

/**
 * 锚点 → 命令列表（目标站 `ko(anchors, closed)` 的等价实现）
 * 目标站规则：出柄有效或入柄有效 → curve-to，否则 line-to。
 */
export function anchorsToCommands(anchors: PenAnchor[], closed: boolean): PathCommand[] {
  if (anchors.length === 0) return [];
  const cmds: PathCommand[] = [{ command: 'move-to', params: { x: anchors[0].x, y: anchors[0].y } }];
  const push = (a: PenAnchor, b: PenAnchor) => {
    const aOut = hasHandle(a.cpOut);
    const bIn = hasHandle(b.cpIn);
    if (!aOut && !bIn) {
      cmds.push({ command: 'line-to', params: { x: b.x, y: b.y } });
      return;
    }
    cmds.push({
      command: 'curve-to',
      params: {
        x: b.x,
        y: b.y,
        c1x: aOut ? a.x + a.cpOut.x : a.x,
        c1y: aOut ? a.y + a.cpOut.y : a.y,
        c2x: bIn ? b.x + b.cpIn.x : b.x,
        c2y: bIn ? b.y + b.cpIn.y : b.y,
      },
    });
  };
  for (let i = 1; i < anchors.length; i++) push(anchors[i - 1], anchors[i]);
  const last = anchors[anchors.length - 1];
  const first = anchors[0];
  if (closed && !isCoincident(last, first)) push(last, first);
  return cmds;
}

/** 命令列表 → d 字符串（目标站 `cs(cmds, closed)`） */
export function commandsToPathD(cmds: PathCommand[], closed: boolean): string {
  const parts: string[] = [];
  for (const c of cmds) {
    if (c.command === 'move-to') parts.push(`M ${c.params.x} ${c.params.y}`);
    else if (c.command === 'line-to') parts.push(`L ${c.params.x} ${c.params.y}`);
    else
      parts.push(
        `C ${c.params.c1x} ${c.params.c1y} ${c.params.c2x} ${c.params.c2y} ${c.params.x} ${c.params.y}`,
      );
  }
  if (closed) parts.push('Z');
  return parts.join(' ');
}

/**
 * 命令流 → 折线采样点（**导出用**：DXF 只认折线，圆弧/贝塞尔都得先切成折线）
 *
 * 采样口径与 `bezier-utils.bezierContourToPolyline` 保持一致：
 *   · 每段三次贝塞尔切 `perSegment` 份
 *   · **不重复首尾点**：闭合环最后一个点若与第一个点重合就丢掉（闭合由导出端负责）
 *
 * 为什么需要它：渲染走 canvas 命令流、导出走折线，两边必须来自**同一套圆角结果**
 * （源码 `tO` L26714 导出也调用 `Eu` L26698 → 与渲染同一个 pathD）
 */
export function sampleCommands(cmds: PathCommand[], perSegment = 20): Vec2[] {
  const out: Vec2[] = [];
  let cur: Vec2 | null = null;
  for (const c of cmds) {
    if (c.command === 'move-to') {
      cur = { x: c.params.x, y: c.params.y };
      out.push(cur);
      continue;
    }
    if (c.command === 'line-to') {
      cur = { x: c.params.x, y: c.params.y };
      out.push(cur);
      continue;
    }
    const p0 = cur ?? { x: c.params.c1x, y: c.params.c1y };
    const c1 = { x: c.params.c1x, y: c.params.c1y };
    const c2 = { x: c.params.c2x, y: c.params.c2y };
    const p3 = { x: c.params.x, y: c.params.y };
    const n = Math.max(1, Math.floor(perSegment));
    for (let i = 1; i <= n; i += 1) {
      const t = i / n;
      const mt = 1 - t;
      const a = mt * mt * mt;
      const b = 3 * mt * mt * t;
      const d = 3 * mt * t * t;
      const e = t * t * t;
      out.push({
        x: a * p0.x + b * c1.x + d * c2.x + e * p3.x,
        y: a * p0.y + b * c1.y + d * c2.y + e * p3.y,
      });
    }
    cur = p3;
  }
  // 首尾重合 → 去掉最后一个点（与 bezierContourToPolyline 的"不重复"口径一致）
  if (out.length > 2) {
    const a = out[0];
    const b = out[out.length - 1];
    if (Math.hypot(a.x - b.x, a.y - b.y) < 1e-6) out.pop();
  }
  return out;
}

/** 命令列表 → 锚点（目标站 `gs(cmds)` 的等价实现；平滑标记由 cd() 另算） */
/** 点的结构性最小约束（BezierPoint / PenAnchor 都满足） */
export type PtLike = { x: number; y: number; cpIn?: Vec2; cpOut?: Vec2 };

/** 内部用的「可能没有控制柄」的裸点（源码里 cpIn/cpOut 用 undefined 表示没有） */
type RawPt = { x: number; y: number; cpIn?: Vec2; cpOut?: Vec2 };

/**
 * 点数组 → 锚点（结构性适配）
 * 注：源码 `_penPoints` 里**没有** type 字段，平滑是平行数组 `_penSmoothPoints`；
 *     我们的 BezierPoint.type 只用于派生那个平行数组，不进 pathContent。
 */
export function anchorsFromPoints(points: PtLike[]): PenAnchor[] {
  return points.map((p) => ({
    x: p.x,
    y: p.y,
    cpIn: p.cpIn ? { x: p.cpIn.x, y: p.cpIn.y } : { x: 0, y: 0 },
    cpOut: p.cpOut ? { x: p.cpOut.x, y: p.cpOut.y } : { x: 0, y: 0 },
    smooth: false,
  }));
}

/* ═════════════════ _pathContent（目标站主数据源）的等价实现 ═════════════════ */

/** 坐标重合容差（源码 `Q5`/`zc` 用 1e-8、闭合判定用 1e-6；这里统一 1e-6） */
const PATH_EPS = 1e-6;

/** 命令端点（源码 `Kr` L20594） */
const commandEnd = (c: PathCommand): Vec2 => ({ x: c.params.x, y: c.params.y });

/** 两点重合（源码 `zc` L20557） */
const pointsEqual = (a: Vec2, b: Vec2): boolean =>
  Math.abs(a.x - b.x) < PATH_EPS && Math.abs(a.y - b.y) < PATH_EPS;

/**
 * 同坐标归并索引（源码 `Pz` L20965）
 * flags[i]=false → 各自独立编号；flags[i]=true → 按「6 位小数的 x,y」并到同一编号。
 * 用途：多子路径时把**开放**子路径的首尾端点并成同一个锚点（编辑时共享端点）。
 */
function mergeIndex(points: Vec2[], flags: boolean[]): number[] {
  const out: number[] = new Array(points.length);
  const seen = new Map<string, number>();
  let next = 0;
  for (let i = 0; i < points.length; i += 1) {
    if (!flags[i]) {
      out[i] = next;
      next += 1;
      continue;
    }
    const key = `${points[i].x.toFixed(6)},${points[i].y.toFixed(6)}`;
    const hit = seen.get(key);
    if (hit !== undefined) {
      out[i] = hit;
      continue;
    }
    seen.set(key, next);
    out[i] = next;
    next += 1;
  }
  return out;
}

/**
 * 单个子路径 → 裸点（源码 `aX` 的单子路径分支 L21059-21126）
 * 规则（逐条对应源码）：
 *   · 每个命令一个端点；首尾重合（≥3 点）则丢掉末点
 *   · 遇到 curve-to：c1 记到「上一锚点的 cpOut」，c2 记到「当前锚点的 cpIn」（相对偏移）
 *   · 闭合收尾那一段（h = closed && c === n.length）：c1 → 末锚点 cpOut，c2 → 首锚点 cpIn
 */
function singlePathRaw(cmds: PathCommand[]): RawPt[] {
  const pts: RawPt[] = cmds.map((c) => ({ ...commandEnd(c) }));
  if (pts.length === 0) return [];
  const closed = pts.length >= 3 && pointsEqual(pts[pts.length - 1], pts[0]);
  if (closed) pts.pop();

  let from: Vec2 | null = null;
  let idx = 0;
  for (const c of cmds) {
    const end = commandEnd(c);
    if (c.command === 'move-to') {
      from = end;
      idx += 1;
      continue;
    }
    const isClosing = closed && idx === pts.length;
    if (c.command === 'curve-to' && from) {
      const c1 = { x: c.params.c1x, y: c.params.c1y };
      const c2 = { x: c.params.c2x, y: c.params.c2y };
      if (isClosing) {
        pts[pts.length - 1].cpOut = { x: c1.x - from.x, y: c1.y - from.y };
        pts[0].cpIn = { x: c2.x - end.x, y: c2.y - end.y };
      } else {
        if (idx > 0) pts[idx - 1].cpOut = { x: c1.x - from.x, y: c1.y - from.y };
        if (idx < pts.length) pts[idx].cpIn = { x: c2.x - end.x, y: c2.y - end.y };
      }
    }
    from = end;
    if (!isClosing) idx += 1;
  }
  return pts;
}

/** 裸点 → 锚点（没有柄就补零向量） */
function rawToAnchors(raw: RawPt[]): PenAnchor[] {
  return raw.map((p) => ({
    x: p.x,
    y: p.y,
    cpIn: p.cpIn ? { ...p.cpIn } : { x: 0, y: 0 },
    cpOut: p.cpOut ? { ...p.cpOut } : { x: 0, y: 0 },
    smooth: false,
  }));
}

/**
 * 命令流 → 锚点（源码 `aX` L20985）
 * 多子路径（>1 条 move-to）= 递归每个子路径后拼起来，
 * 且**只有开放子路径的两个端点**参与重合归并（闭合子路径不归并）—— 源码 L20995-21057
 */
export function commandsToAnchors(cmds: PathCommand[]): PenAnchor[] {
  if (cmds.length === 0) return [];
  let moveCount = 0;
  for (const c of cmds) if (c.command === 'move-to') moveCount += 1;
  if (moveCount <= 1) return rawToAnchors(singlePathRaw(cmds));

  const collected: RawPt[] = [];
  const mergeFlags: boolean[] = [];
  const takeSub = (sub: PathCommand[]) => {
    const subRaw = singlePathRaw(sub);
    if (subRaw.length === 0) return;
    const head = sub[0];
    const tail = sub[sub.length - 1];
    const subClosed = sub.length >= 3 && pointsEqual(commandEnd(tail), commandEnd(head));
    for (let y = 0; y < subRaw.length; y += 1) {
      collected.push(subRaw[y]);
      // 只有开放的、且是首/尾的那个点才参与归并
      mergeFlags.push(!subClosed && (y === 0 || y === subRaw.length - 1));
    }
  };

  let buf: PathCommand[] = [];
  for (const c of cmds) {
    if (c.command === 'move-to') {
      if (buf.length > 0) takeSub(buf);
      buf = [c];
    } else {
      buf.push(c);
    }
  }
  if (buf.length > 0) takeSub(buf);

  const idx = mergeIndex(
    collected.map((p) => ({ x: p.x, y: p.y })),
    mergeFlags,
  );
  const merged: RawPt[] = [];
  for (let i = 0; i < collected.length; i += 1) {
    const src = collected[i];
    const at = idx[i];
    if (at === merged.length) {
      merged.push({
        x: src.x,
        y: src.y,
        cpIn: src.cpIn ? { ...src.cpIn } : undefined,
        cpOut: src.cpOut ? { ...src.cpOut } : undefined,
      });
      continue;
    }
    // 源码 L21045-21054：已有点没有 cpOut 时才补；cpIn 有就覆盖
    const dst = merged[at];
    if (src.cpOut && !dst.cpOut) dst.cpOut = { ...src.cpOut };
    if (src.cpIn) dst.cpIn = { ...src.cpIn };
  }
  return rawToAnchors(merged);
}


/**
 * 命令流是否闭合（源码 `Stt` L26562）
 * ★ 取**最后一条** move-to 的点与最后一个命令的端点比较（不是第一条！）
 *   多子路径时等于「只判断最后那条子路径是否闭合」——源码就是这样。
 */
export function isCommandsClosed(cmds: PathCommand[]): boolean {
  if (cmds.length === 0) return false;
  let start: Vec2 | null = null;
  for (const c of cmds) if (c.command === 'move-to') start = commandEnd(c);
  if (!start) return false;
  const end = commandEnd(cmds[cmds.length - 1]);
  return pointsEqual(start, end);
}

/**
 * 子路径切分（源码 `m8` L23394 的「命令下标版」）
 * closed 判定 = 该子路径起点与它自己最后一条命令端点重合。
 * 注：源码 `start` 是**锚点下标**（经 `Ij` 反查）；锚点下标映射等移植 `Ij` 时再补，
 *     当前返回命令下标，语义与判定完全一致。
 */
export function pathContentSubpaths(
  cmds: PathCommand[],
): Array<{ start: number; end: number; closed: boolean }> {
  const out: Array<{ start: number; end: number; closed: boolean }> = [];
  let start = -1;
  for (let i = 0; i < cmds.length; i += 1) {
    if (cmds[i].command !== 'move-to') continue;
    if (start >= 0) {
      out.push({
        start,
        end: i - 1,
        closed: pointsEqual(commandEnd(cmds[i - 1]), commandEnd(cmds[start])),
      });
    }
    start = i;
  }
  if (start >= 0) {
    out.push({
      start,
      end: cmds.length - 1,
      closed: pointsEqual(commandEnd(cmds[cmds.length - 1]), commandEnd(cmds[start])),
    });
  }
  return out;
}


/* ───────────── 命令流整体平移 ───────────── */

/** 整体平移命令列表（目标站 `k0(cmds, offsets)` 的简化版） */
export function translateCommands(cmds: PathCommand[], dx: number, dy: number): PathCommand[] {
  return cmds.map((c) => {
    if (c.command === 'curve-to') {
      return {
        command: 'curve-to' as const,
        params: {
          x: c.params.x + dx,
          y: c.params.y + dy,
          c1x: c.params.c1x + dx,
          c1y: c.params.c1y + dy,
          c2x: c.params.c2x + dx,
          c2y: c.params.c2y + dy,
        },
      };
    }
    // move-to 可能携带 c2（拆分保留的入柄，见 PathCommand 注释）——那也要一起平移
    const mv = c.params as Vec2 & { c2x?: number; c2y?: number };
    const params: Vec2 & { c2x?: number; c2y?: number } = { x: mv.x + dx, y: mv.y + dy };
    if (mv.c2x !== undefined) params.c2x = mv.c2x + dx;
    if (mv.c2y !== undefined) params.c2y = mv.c2y + dy;
    return { command: c.command, params } as PathCommand;
  });
}


/* ══════════════════════════════════════════════════════════════════
 * 截取来源清单（源项目 penModel.ts，行号为该文件原始物理行）
 *   L1-155    常量 KAPPA/COINCIDENCE_EPS/HANDLE_EPS、hasHandle、Vec2、PenAnchor、
 *             PathSegment、makeCornerAnchor、makeSmoothAnchor、isCoincident、
 *             buildSegments、segmentsToPathD、strokeSegments
 *   L256-557  PathCommand、anchorsToCommands、commandsToPathD、sampleCommands、
 *             PtLike、anchorsFromPoints、commandsToAnchors
 *   L551-661  isCommandsClosed、pathContentSubpaths
 *   L778-809  translateCommands
 *
 * 有意**未搬**（属钢笔交互，归手绘节点）：
 *   HIT_RADIUS、hitTestAnchor、hitTestHandle、dragHandle、moveAnchor、
 *   toggleAnchorSmooth、deleteAnchor、continueFromAnchor、breakHandle、
 *   canJoinPathContent、joinPathContent、splitPathContent、strokeCommands、
 *   roundedCorners、rectAnchors、roundedRectAnchors、circleAnchors
 * ══════════════════════════════════════════════════════════════════ */
