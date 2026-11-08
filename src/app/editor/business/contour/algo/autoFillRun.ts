// autoFillRun.ts — Contour 页「自动回填」的纯逻辑（无 DOM，可在 Node 里直接断言）
//
// 本轮口径（用户确认）：AI 读图只发生在 **AI 会话页**。用户在核对面板勾好"图片子集 + 行子集"，
// 点【进入 Contour】带过来的就是**已经核对过的 12 列行 + 每行的文字定位框**。
// 所以 Contour 页不再调用任何模型，只剩三段计算：
//   ① 提轮廓：alpha 蒙版 → 轮廓（在 ImageProcessor 里，需要 canvas）
//   ② 配对：文字框**整框覆盖率** ↔ 轮廓，全局最优指派（本文件；几何算法复用 aiRead.pairPartsToContours）
//      —— 旧口径是"文字框中心点落在哪个轮廓里 + 先到先得"，一图多模板时会错位，2026-09 已换掉。
//      这里只负责把配对结果翻译成"回填行 + 提示文案"；判据本身在 aiRead，改判据请改那边并跑
//      test/contour-pairing-verify.mjs。
//   ③ 回填：名称 / Physical W·H / 数量 写回轮廓，随后拉直（本文件产出补丁，调用方落盘）
// 时效因此只取决于"AI 页的请求次数 × 单次模型耗时 ÷ 并发"——与这里的计算无关。
//
// 坐标前提：定位框是归一化的（0~1），× 原图宽高即得像素中心，与轮廓同一坐标系，无需标定。
import {
  pairPartsToContours,
  buildApplyPatch,
  parseQty,
  C_NAME,
  C_SUB,
  C_SIZE,
  C_QTY,
  C_CAT,
  type ContourLike,
  type PartRead,
  type PairHow,
  type ReadUnit,
} from './aiRead';
// 从旧项目 utils/aiAutoFill.js 取出的 normalizeBox（轮廓配对专用，见 lib/box.ts 头部说明）
import { normalizeBox } from './box';
import { regularSizeText } from './aiRead';

/** 一张图的拉直结果（矩形件转正的数量 + 异形件清单） */
type AlignReport = { aligned: number; skipped: { label: string; ratio: number }[] };

/** 报告里的一行 = 一条文字 ↔ 一个轮廓（可在报告里改名/改尺寸/改数量/改配对） */
type FillRow = {
  key: string;
  jobId: string;
  checked: boolean;
  /** ★ 用料表行身份（rid）：贯穿"交接 → 回填 → 轮廓 → 导出"，用于**按身份绑定**（不靠名称） */
  rowId: string;
  /** 显示名 = 子部件名称（片名）；与 DXF 图层名同口径 */
  name: string;
  /** 物料名称（row[1]）——页面字段回填 + DXF TEXT 文字 */
  partName: string;
  /** 物料类别（row[0]）——只用于导出文件名（模板变量 {category}）；分文件只看「名称」（用户口径 2026-10-05） */
  partCategory: string;
  /** 子部件名称（row[2]，空则退回物料名称） */
  subName: string;
  /** 常规尺寸（已去掉"空…"挖空段） */
  sizeText: string;
  /** 轻量提示（未配对/被抢占/轮廓与尺寸比例不符）；空 = 正常 → 页面"尺寸"字段旁显示 */
  sizeHint: string;
  /** 是否做过"长宽对调"纠错 —— **自动对调已取消**（比例无法证明长宽填反，见 aiRead.aspectMismatchOf）。
   *  字段与 sizeFixOnly 通道保留：将来若做"用户手动确认后对调"仍可用。当前恒为 false。 */
  swapped: boolean;
  qty: number;
  contourId: string | null;
  how: PairHow;
  conflict: boolean;
  aspectMismatch: boolean;
};

/** 一张图的回填结果 */
export type JobFill = {
  jobId: string;
  jobName: string;
  /** 非空 = 这张图没跑成（没有轮廓/图片坏了），标红跳过，不中断整批 */
  error: string;
  rows: FillRow[];
  /** 图上没读到文字的轮廓（保持原值不改，只是列出来让用户知道） */
  unpaired: string[];
  align: AlignReport;
  ms?: number;
};

/** 一行 12 列 + 它的文字定位框 → 待回填的部件 */
function rowToPart(row: string[], bbox: unknown, idx: number, unit: ReadUnit = 'cm', rowId = ''): PartRead {
  const r = Array.isArray(row) ? row : [];
  const name = String(r[C_NAME] || '').trim();
  return {
    idx,
    row: r,
    // ★ 用料表**行身份**（rid）：从交接一路带到这里 —— 导出时用它把「轮廓 ↔ 用料表行」绑死。
    //   为什么不能用名称：用料表里的名称会被用户改（实测：9MM夹板 → 8MM），一改就断。
    rowId: String(rowId || ''),
    name,                                                             // 物料名称
    category: String(r[C_CAT] || '').trim(),                           // 物料类别（导出文件名模板变量用）
    subName: String(r[C_SUB] || '').trim() || name,                   // 子部件名称（空则退回物料名称）
    sizeText: regularSizeText(String(r[C_SIZE] || '').trim()),        // 常规尺寸（去掉"空…"挖空段）
    unit,
    qty: parseQty(r[C_QTY]),
    bbox: normalizeBox(bbox),
    confidence: null,   // 不再调模型，没有置信度这个概念（配对用不上）
  };
}

/** 一批行 + 定位框 → 待配对的部件（boxes 与 rows 同长、同下标；缺框为 null） */
export function rowsToParts({ rows = [], boxes = [], rowIds = [], unit = 'cm' as ReadUnit }: {
  rows?: string[][];
  boxes?: unknown[];
  /** ★ 与 rows 同长同下标的**行身份**（rid）；老数据为空数组 */
  rowIds?: string[];
  unit?: ReadUnit;
} = {}): PartRead[] {
  return (Array.isArray(rows) ? rows : []).map((row, i) => rowToPart(row, boxes?.[i], i, unit, rowIds?.[i] || ''));
}

/**
 * 配对结果 → 报告行。
 * checked 默认规则：配上了、且轮廓没被锁定 → 勾选（锁定的轮廓一律不自动改，用户自己决定）。
 */
export function buildFillRows({ jobId, parts, contours, imageW, imageH, lockedIds }: {
  jobId: string;
  parts: PartRead[];
  contours: ContourLike[];
  imageW: number;
  imageH: number;
  lockedIds?: Set<string>;
}): { rows: FillRow[]; unpaired: string[] } {
  const locked = lockedIds || new Set(contours.filter((c) => c.locked).map((c) => c.id));
  const { rows: paired, unpairedContourIds } = pairPartsToContours({ parts, contours, imageW, imageH });
  const rows: FillRow[] = paired.map((p, i) => {
    const row: FillRow = {
      key: `${jobId}-${i}`,
      jobId,
      rowId: String((p.part as any).rowId || ''),      // ★ 行身份透传（配对不改变身份）
      checked: !!p.contourId && !locked.has(p.contourId),
      name: p.part.subName,
      partName: p.part.name,
      partCategory: p.part.category,
      subName: p.part.subName,
      sizeText: p.part.sizeText,
      sizeHint: '',
      swapped: false,
      qty: p.part.qty,
      contourId: p.contourId,
      how: p.how,
      conflict: p.conflict,
      aspectMismatch: p.aspectMismatch,
    };
    // 提示：'✓' 不打扰，其余（按顺序配对/就近配对/比例不符…）都轻提示，让用户知道哪些是推断的
    let note = noteOf(row);
    // 轮廓与标注的形状比例不符 → **只提示，一个数字都不动**（用户实测口径）：
    // 比例判据无法区分"长宽填反"与"没填反"（60*40 与 40*60 是同一个形状比例），
    // 而且轮廓 rect 的长宽方向本身不保证（详见 aiRead.aspectMismatchOf）。
    // 旧实现在这里自动对调 → 把本来正确的尺寸改错，swapped 还会穿透"未勾选/已锁定"强行写回。
    if (p.aspectMismatch && p.contourId && !p.conflict) {
      note = { text: '轮廓与尺寸比例不符，请核对配对', warn: true };
    }
    row.sizeHint = note.text === '✓' ? '' : note.text;
    return row;
  });
  return { rows, unpaired: unpairedContourIds };
}

/** 报告行 → applyPatches 的入参
 *  正常行：勾中 + 有配对才写回（锁定轮廓跳过 —— 防自动改内容）
 *  **长宽对调纠错行**（swapped）：即便没被勾中/轮廓锁定，也放行一个"只修尺寸"的补丁
 *  —— 长宽填反是**数据错误**，不修就永远错；名称/类别/数量仍然不动。 */
export function applyItemsOf(rows: FillRow[], unit: ReadUnit = 'cm'): {
  jobId: string;
  contourId: string;
  patch: ReturnType<typeof buildApplyPatch>;
  sizeFixOnly?: boolean;
}[] {
  return (Array.isArray(rows) ? rows : [])
    .filter((r) => r && r.contourId && (r.checked || r.swapped))
    .map((r) => ({
      jobId: r.jobId,
      contourId: r.contourId as string,
      sizeFixOnly: !r.checked,
      patch: buildApplyPatch({
        rowId: r.rowId,        // ★ 行身份 → 写进轮廓 partRowId（导出时按身份绑定用料表行）
        name: r.partName,      // 物料名称 → 轮廓字段 + DXF TEXT
        category: r.partCategory, // 物料类别 → 导出文件名（模板变量）
        subName: r.subName,    // 子部件名称 → 轮廓 label + DXF 图层名
        sizeText: r.sizeText,  // 常规尺寸
        hint: r.sizeHint,      // 轻量提示（正常为空）
        sizeOnly: !r.checked,  // 未勾中（含锁定轮廓）→ 只修尺寸
        unit,
        qty: r.qty,
      }),
    }));
}


/** 报告里的一行该怎么提示（✓ / 就近配对 / 轮廓与尺寸比例不符 / 轮廓被抢占） */
function noteOf(row: FillRow): { text: string; warn: boolean } {
  if (!row) return { text: '', warn: false };
  if (row.conflict) return { text: '轮廓被抢占，请改选', warn: true };
  if (row.how === 'none') return { text: '未配对', warn: true };
  if (row.aspectMismatch) return { text: '轮廓与尺寸比例不符，请核对配对', warn: true };
  if (row.how === 'order') return { text: '按顺序配对', warn: false };
  // 半进半出：文字框只有一部分压在这个轮廓里（一图多模板、模板挨得近时可能出现）→ 轻提示核对
  if (row.how === 'partial') return { text: '部分落在轮廓内，请核对配对', warn: false };
  return { text: row.how === 'nearest' ? '就近配对' : '✓', warn: false };
}
