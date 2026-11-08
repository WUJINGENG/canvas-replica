// aiRead.ts — Contour 侧的配对/换算纯逻辑（识别本身已收拢到 AI 会话页，这里不再调模型）
//
// 【谁在读图】AI 助手会话页（唯一识别通道）：识别域提示词 → 12 列用料行 + 每行的文字定位框
//   {"materials":[{"category","name","subPart","size","qty","split","process","text_bbox"}]}
//   用户在核对面板勾好图片/行 →【进入 Contour】→ 这里拿到的就是**已核对过**的数据。
//   所以本文件只保留"读图之后"的部分：几何配对、尺寸/数量换算、写回补丁。
//
// 【坐标前提】Contour 的轮廓点 = 上传原图的自然像素坐标
//   （ImageProcessor: canvasRef.width = imageElement.width；maskCanvas.width = img.width）
//   定位框是归一化的，× 原图宽高即与轮廓同一坐标系 —— 配对不需要任何标定。
//
// 【单位】识别提示词规定 size 是 cm；Contour 的 Physical W/H 是 mm → ×10。
//
// 纯函数（无 DOM），可被 test/contour-ai-verify.mjs 直接断言。

export type ReadUnit = 'cm' | 'mm';
type Bbox = [number, number, number, number];

/** 待回填的一条材料（= 一行 12 列用料行 + 配对需要的派生字段） */
export type PartRead = {
  /** 在 rows 里的下标（与 bbox 一一对应） */
  idx: number;
  /**
   * 用料表**行身份**（rid）—— 导出时用它把「轮廓 ↔ 用料表行」绑死。
   * 为什么不能用名称：用料表里的名称会被用户改（实测：9MM夹板 → 8MM），一改就断。
   */
  rowId: string;
  /** 12 列标准行（jsonToAutoFill 产出，与 AI 会话核对面板完全一致） */
  row: string[];
  /** 物料名称（row[1]）——回填到页面字段；DXF 里写成 TEXT 文字 */
  name: string;
  /** 物料类别（row[0]）——只用于**导出文件名**（模板变量 {category}）；分文件只看「名称」（用户口径 2026-10-05） */
  category: string;
  /** 子部件名称（row[2]，空则退回物料名称）——DXF **图层名**（片名），也是轮廓 label */
  subName: string;
  /** **常规尺寸**（row[3] 去掉"空…"挖空段后的原文，如 "60*40"）——回填到页面字段 */
  sizeText: string;
  unit: ReadUnit;
  qty: number;
  bbox: Bbox | null;
  /** 识别置信度（可选）：仅用于"两个部件抢同一个轮廓"时决胜；本通道不产生它 → null */
  confidence?: number | null;
};

/** 配对只需要轮廓的这些字段（避免依赖 ImageProcessor 的完整类型） */
export type ContourLike = {
  id: string;
  label: string;
  locked?: boolean;
  points: { x: number; y: number }[];
  rect?: { cx: number; cy: number; width: number; height: number; angle: number } | null;
};

export type PairHow = 'inside' | 'partial' | 'nearest' | 'none' | 'order';

type PairRow = {
  part: PartRead;
  contourId: string | null;
  how: PairHow;
  /** 文字框中心到轮廓的距离（像素；inside 记为 0）—— 争抢同一轮廓时用它决胜 */
  dist: number;
  conflict: boolean;
  /** 轮廓与标注尺寸的**形状比例不符**（长短比差超过容差）——只用于提示"请核对配对"，
   *  **不再据此对调长宽**（比例无法证明填反，见 aspectMismatchOf 的说明） */
  aspectMismatch: boolean;
};

/** 就近配对容差 = 原图对角线 × 该比例 */
const NEAR_THRESHOLD_RATIO = 0.03;
/** 宽高比相对差超过该值 → 提示"不一致" */
const ASPECT_TOLERANCE = 0.15;

/** 配对口径（改这些会改变「哪一行配到哪个轮廓」，改完跑 test/contour-pairing-verify.mjs） */
const PAIR_DEFAULTS = {
  /** 覆盖率采样网格 K×K（框内格子中心取样）→ 覆盖率最小刻度 = 1/K² */
  covGrid: 5,
  /** 覆盖率 ≥ 该值才算"压上了"（低于它就当没压上、只看距离）—— 防"擦到一角"就被当成归属 */
  minCov: 0.2,
  /** 覆盖率 ≥ 该值 → 认定「框主要落在这个轮廓里」（how='inside'） */
  insideCov: 0.5,
  /** 「不配」的代价：比任何真实候选都差 → 只有真的没有候选时才留空（宁缺毋滥） */
  unpairedCost: 2,
  /** 并列时「面积最小者优先」的权重（同一框中被多个轮廓同时包住 → 取最贴合的那个） */
  areaEps: 1e-3,
  /** 再并列时「置信度高者优先」的权重（沿用旧口径：争抢决胜） */
  confEps: 1e-6,
  /** 最后按行序决胜（权重，保证结果确定、不随遍历顺序变） */
  idxEps: 1e-9,
};

/** 像素矩形（文字框） */
type PxRect = { x0: number; y0: number; x1: number; y1: number };

/** 文字框 → K×K 采样点（取格子中心，避免采样点正好压在轮廓边上让覆盖率跳变） */
function gridPoints(px: PxRect, k: number): { x: number; y: number }[] {
  const pts: { x: number; y: number }[] = [];
  for (let a = 0; a < k; a++) {
    for (let b = 0; b < k; b++) {
      pts.push({
        x: px.x0 + (px.x1 - px.x0) * ((a + 0.5) / k),
        y: px.y0 + (px.y1 - px.y0) * ((b + 0.5) / k),
      });
    }
  }
  return pts;
}

/** 矩形到轮廓外接框的最短距离（0 = 相交）—— 用来在算距离前把明显够不着的轮廓剔掉 */
function rectToBBoxDist(px: PxRect, bb: { minX: number; minY: number; maxX: number; maxY: number }): number {
  if (!Number.isFinite(bb.minX)) return Infinity;
  const dx = Math.max(bb.minX - px.x1, px.x0 - bb.maxX, 0);
  const dy = Math.max(bb.minY - px.y1, px.y0 - bb.maxY, 0);
  return Math.hypot(dx, dy);
}

/**
 * 最小代价指派（匈牙利算法，经典 O(n³) 写法，输入必须是方阵）。
 *
 * 为什么要全局最优、而不是逐行挑最近的：
 *   一图多模板时模板挤在一起，逐行"就近/先到先得"会出现连锁错位 ——
 *   A 行抢走了本该属于 B 行的模板，B 行只能退而求其次拿走 C 行的，C 行落空。
 *   逐行贪心没有回退能力，一处抢错就整片错位。全局最优会为了总代价最小而
 *   主动让"更贴的那一行"拿那个模板。
 *
 * @returns number[] assign[i] = 第 i 行分到的列（-1 = 没分到）
 */
function minCostAssignment(a: number[][]): number[] {
  const n = a.length;
  if (n === 0) return [];
  const u = new Array(n + 1).fill(0);
  const v = new Array(n + 1).fill(0);
  const p = new Array(n + 1).fill(0);      // p[j] = 列 j 分给的行（1 起；0 = 空）
  const way = new Array(n + 1).fill(0);
  for (let i = 1; i <= n; i++) {
    p[0] = i;
    let j0 = 0;
    const minv = new Array(n + 1).fill(Infinity);
    const used = new Array(n + 1).fill(false);
    do {
      used[j0] = true;
      const i0 = p[j0];
      let delta = Infinity;
      let j1 = 0;
      for (let j = 1; j <= n; j++) {
        if (used[j]) continue;
        const cur = a[i0 - 1][j - 1] - u[i0] - v[j];
        if (cur < minv[j]) { minv[j] = cur; way[j] = j0; }
        if (minv[j] < delta) { delta = minv[j]; j1 = j; }
      }
      for (let j = 0; j <= n; j++) {
        if (used[j]) { u[p[j]] += delta; v[j] -= delta; }
        else if (minv[j] !== Infinity) minv[j] -= delta;
      }
      j0 = j1;
    } while (p[j0] !== 0);
    do {
      const j1 = way[j0];
      p[j0] = p[j1];
      j0 = j1;
    } while (j0);
  }
  const res = new Array(n).fill(-1);
  for (let j = 1; j <= n; j++) if (p[j]) res[p[j] - 1] = j - 1;
  return res;
}

type PairOptions = {
  parts: PartRead[];
  contours: ContourLike[];
  imageW: number;
  imageH: number;
  nearThresholdRatio?: number;
  aspectTolerance?: number;
  /** 覆盖率采样网格 K×K（测试可传小值） */
  covGrid?: number;
};

// 12 列下标（与 constants/columns.js / dxfItem.js 同口径）
export const C_CAT = 0; export const C_NAME = 1; export const C_SUB = 2;
export const C_SIZE = 3; export const C_QTY = 4; export const C_PROC = 11;

/** 尺寸串 → [长, 宽]。识别口径：挖空写在"空"之后（41*46.5空25*24 → 41/46.5），与 mergeRows.parseSizeNums 一致 */
export function parseSizeNums(text: string): [number, number] | null {
  const main = String(text || '').split('空')[0]
    .replace(/[（(][^)）]*[)）]/g, ' ')          // 括号里的补充说明不参与
    .replace(/(厘米|毫米|cm|mm)/gi, ' ')
    .replace(/[×✕✖╳＊Xx]/g, '*')
    .replace(/[、，,／/]/g, '*');
  const m = main.match(/(\d+(?:\.\d+)?)\s*(?:\*|\s)\s*(\d+(?:\.\d+)?)/);
  return m ? [parseFloat(m[1]), parseFloat(m[2])] : null;
}

/** 数量串 → 正整数（"×2" / "2件" → 2；读不到 → 1） */
export function parseQty(v: unknown): number {
  const n = parseInt(String(v ?? '').replace(/[^\d]/g, ''), 10);
  return Number.isFinite(n) && n > 0 ? n : 1;
}

/**
 * 尺寸原文 → **常规尺寸**：挖空段（"空" 之后）整段去掉，顺手清掉尾部空白与分隔符。
 *   例 "41*46.5空25*24" → "41*46.5"；"60*40" → "60*40"。
 * 与 parseSizeNums（取长宽时也 split('空')[0]）同口径 —— 页面回填显示的就是这个常规尺寸。
 */
export function regularSizeText(text: string): string {
  return String(text || '')
    .split('空')[0]
    .replace(/[\s、，,]+$/g, '')
    .replace(/[*×✕✖╳＊／/]+$/g, '')
    .trim();
}


/** 图上单位 → mm（Contour 的 Physical W/H 单位） */
function toMm(value: number, unit: ReadUnit): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.round((unit === 'mm' ? n : n * 10) * 100) / 100;
}

// ============ 几何：点/多边形 ============

function polygonArea(poly: { x: number; y: number }[]): number {
  let a = 0;
  for (let i = 0; i < poly.length; i++) {
    const p1 = poly[i];
    const p2 = poly[(i + 1) % poly.length];
    a += p1.x * p2.y - p2.x * p1.y;
  }
  return Math.abs(a / 2);
}

function bboxOf(poly: { x: number; y: number }[]) {
  let minX = Infinity; let minY = Infinity; let maxX = -Infinity; let maxY = -Infinity;
  for (const p of poly) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  return { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY };
}

/** 射线法：点是否在多边形内 */
export function pointInPolygon(pt: { x: number; y: number }, poly: { x: number; y: number }[]): boolean {
  if (!poly || poly.length < 3) return false;
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x; const yi = poly[i].y;
    const xj = poly[j].x; const yj = poly[j].y;
    const intersect = ((yi > pt.y) !== (yj > pt.y))
      && (pt.x < ((xj - xi) * (pt.y - yi)) / ((yj - yi) || 1e-12) + xi);
    if (intersect) inside = !inside;
  }
  return inside;
}

function distToSegment(p: { x: number; y: number }, a: { x: number; y: number }, b: { x: number; y: number }): number {
  const dx = b.x - a.x; const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return Math.hypot(p.x - a.x, p.y - a.y);
  let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/** 点到多边形边界的最短距离（像素） */
function distToPolygon(pt: { x: number; y: number }, poly: { x: number; y: number }[]): number {
  if (!poly || poly.length < 2) return Infinity;
  let best = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const d = distToSegment(pt, poly[i], poly[(i + 1) % poly.length]);
    if (d < best) best = d;
  }
  return best;
}

// 标注尺寸的形状比例 vs 轮廓最小外接矩形的形状比例：**只看长短比，不看谁叫长谁叫宽**。
//
// ⚠ 为什么这里只能"提示"，绝不能据此改数据（用户实测口径）：
//   · 轮廓的 rect 来自 getMinAreaRect（vision.ts）——它的 width/height 只保证是外接矩形的两条边，
//     **不保证 width ≥ height**（谁大谁小取决于扫描角的顺序），所以"反向匹配"根本不代表长宽填反；
//   · 更要命的是：`60*40` 与 `40*60` 是**同一个形状比例**，仅凭比例永远无法区分"填反"与"没填反"。
//   旧实现用 `min(正向差, 反向差) > tol` 判定"填反"并**自动对调**，于是两个方向都对不上时
//   （异形件、轮廓粘连/毛刺、配对可疑）也会把**本来正确的尺寸**改错，而且 swapped 会穿透
//   "未勾选/已锁定"的拦截强行写回。实测：尺寸是对的，结果被对调了。
//   现在：比例不符 → 只给一句提示让用户核对，一个数字都不动。
function aspectMismatchOf(part: PartRead, contour: ContourLike, fallback: { width: number; height: number }, tol: number): boolean {
  const nums = parseSizeNums(part.sizeText);
  if (!nums || nums[0] <= 0 || nums[1] <= 0) return false;
  const rect = contour.rect;
  const aw = rect && rect.width ? rect.width : fallback.width;
  const ah = rect && rect.height ? rect.height : fallback.height;
  if (!aw || !ah) return false;
  const got = Math.max(aw, ah) / Math.min(aw, ah);      // 轮廓长短比（≥1）
  const want = Math.max(nums[0], nums[1]) / Math.min(nums[0], nums[1]);  // 标注长短比（≥1）
  return Math.abs(want - got) / got > tol;
}

/**
 * 自动配对：**文字框整体** ↔ 轮廓，做**全局最优指派**（一行一轮廓，允许留空）。
 *
 * 为什么不用"文字框中心落在哪个轮廓里 / 就近 + 先到先得"（2026-09 改口径）：
 *   一图多模板时模板挨得很近（实拍照片里纸样常常边贴边），
 *   · **只看中心点**：一行手写标注哪怕整个框 70% 压在自己的模板上，只要中心点偏到
 *     邻块那 30% 里，就会被判成邻块的 —— 这正是用户反馈的"错位"；
 *   · **先到先得**：一处抢错会连锁（A 抢了 B 的模板 → B 去抢 C 的 → C 落空），逐行贪心没有回退能力。
 *   现在改为：
 *     ① 判据 = **覆盖率**（文字框内 K×K 采样点落在轮廓内的比例）—— 整框比单点稳得多；
 *     ② 指派 = **全局最小代价**（匈牙利算法）—— 会让"更贴的那一行"拿模板，而不是谁先扫到谁拿；
 *     ③ 代价分层：压上了按覆盖率（压得越满越便宜）＜ 没压上但够得着按距离 ＜ 不配（最贵）；
 *     ④ 并列时依次取 面积更小（更贴合的轮廓）→ 置信度更高 → 行序更前，保证结果确定。
 *   结果：**只要行和它的模板都在，就配上正确的那个；宁可留空给人工选，也不错配。**
 */
export function pairPartsToContours({
  parts,
  contours,
  imageW,
  imageH,
  nearThresholdRatio = NEAR_THRESHOLD_RATIO,
  aspectTolerance = ASPECT_TOLERANCE,
  covGrid = PAIR_DEFAULTS.covGrid,
}: PairOptions): { rows: PairRow[]; unpairedContourIds: string[] } {
  const w = imageW || 1;
  const h = imageH || 1;
  const nearTol = Math.hypot(w, h) * nearThresholdRatio;
  const K = Math.max(2, Math.round(covGrid));

  const geo = contours.map((c) => {
    const poly = c.points || [];
    return { c, poly, bb: bboxOf(poly), area: polygonArea(poly) };
  });
  const maxArea = geo.reduce((m, g) => Math.max(m, g.area), 0) || 1;

  // ① 每行 × 每轮廓 → 候选（覆盖率 / 距离 / 代价）。够不着的轮廓直接不成候选。
  const cand: { j: number; cov: number; dist: number; cost: number }[][] = [];
  parts.forEach((part, i) => {
    const list: { j: number; cov: number; dist: number; cost: number }[] = [];
    if (part.bbox && geo.length) {
      const px: PxRect = {
        x0: part.bbox[0] * w, y0: part.bbox[1] * h,
        x1: part.bbox[2] * w, y1: part.bbox[3] * h,
      };
      const cx = (px.x0 + px.x1) / 2;
      const cy = (px.y0 + px.y1) / 2;
      const center = { x: cx, y: cy };
      const pts = gridPoints(px, K);
      geo.forEach((g, j) => {
        let cov = 0;
        if (g.poly.length >= 3 && rectToBBoxDist(px, g.bb) === 0) {
          let hit = 0;
          for (const p of pts) if (pointInPolygon(p, g.poly)) hit += 1;
          cov = hit / pts.length;
        }
        const pressed = cov >= PAIR_DEFAULTS.minCov;      // 才算"压上了"（擦到一角不算）
        let dist: number;
        if (pressed) {
          // 压上了：中心点还在框里就算"在轮廓内"（dist=0），否则给个到边界距离供页面参考
          dist = pointInPolygon(center, g.poly) ? 0 : distToPolygon(center, g.poly);
        } else {
          // 没压上：只有"够得着"（外接框距离在容差内）才继续，并按真实距离判定
          if (rectToBBoxDist(px, g.bb) > nearTol) return;
          dist = distToPolygon(center, g.poly);
          if (!(dist <= nearTol)) return;
        }
        const base = pressed ? (1 - cov) : (1 + dist / nearTol);
        const cost = base
          + PAIR_DEFAULTS.areaEps * (g.area / maxArea)
          - PAIR_DEFAULTS.confEps * (part.confidence ?? 0.5)
          + PAIR_DEFAULTS.idxEps * i;
        list.push({ j, cov, dist, cost });
      });
    }
    cand.push(list);
  });

  // ② 全局最小代价指派：方阵 = (行 + 虚拟行) × (轮廓 + 虚拟列)。
  //   · 行 × 轮廓       → 真实候选代价（没有候选 = "不配"代价）
  //   · 行 × 虚拟列     → 不配（代价 = unpairedCost，比任何候选都差）
  //   · 虚拟行 × 轮廓   → 轮廓空着（代价 0，不做任何强制配对）
  const P = parts.length;
  const C = geo.length;
  const n = P + C;
  const matrix: number[][] = [];
  for (let i = 0; i < n; i++) {
    const row = new Array(n).fill(0);
    for (let j = 0; j < n; j++) {
      if (i < P && j < C) {
        const hit = cand[i].find((x) => x.j === j);
        row[j] = hit ? hit.cost : PAIR_DEFAULTS.unpairedCost;
      } else if (i < P) {
        row[j] = PAIR_DEFAULTS.unpairedCost;      // 这一行不配
      }
      // 虚拟行（i ≥ P）→ 一律 0：轮廓不被认领是允许的
    }
    matrix.push(row);
  }
  const assign = n > 0 ? minCostAssignment(matrix) : [];

  const rows: PairRow[] = parts.map((part, i) => {
    const base: PairRow = { part, contourId: null, how: 'none', dist: Infinity, conflict: false, aspectMismatch: false };
    const j = i < assign.length ? assign[i] : -1;
    if (j < 0 || j >= C) return base;
    const hit = cand[i].find((x) => x.j === j);
    if (!hit) return base;                        // 虚拟行占了这块轮廓 → 该行没配上
    const g = geo[j];
    // how 只影响页面上那句提示：主要压在里面=✓；只压了一部分=提示核对；靠"离得近"=就近配对
    const how: PairHow = hit.cov >= PAIR_DEFAULTS.insideCov
      ? 'inside'
      : (hit.cov >= PAIR_DEFAULTS.minCov ? 'partial' : 'nearest');
    return {
      part,
      contourId: g.c.id,
      how,
      dist: hit.dist,
      conflict: false,
      aspectMismatch: aspectMismatchOf(part, g.c, g.bb, aspectTolerance),
    };
  });

  // ③ 被抢占：这一行本来最想要某个轮廓，但全局最优把它让给了更贴的行 → 标出来让人核对
  //   （不改配对结果，只做提示 —— 页面显示"轮廓被抢占，请改选"）
  rows.forEach((r, i) => {
    if (!cand[i].length) return;
    let best = cand[i][0];
    for (const x of cand[i]) if (x.cost < best.cost) best = x;
    const bestId = geo[best.j].c.id;
    if (r.contourId !== bestId) rows[i] = { ...r, conflict: true };
  });

  const claimed = new Set(rows.map((r) => r.contourId).filter(Boolean) as string[]);

  // ④ 顺序兜底：**没有文字定位框**的部件（核对面板里手动补的行、或文本改到匹配不上的行）按顺序配。
  // 只在"部件数 == 轮廓数"时启用（宁可不配，也不错配）：行序 ↔ 轮廓的阅读顺序（先上后下、先左后右），
  // 已被认领的轮廓跳过。这样这些行的 名称/子部件名称/尺寸/数量 也能回填 ——
  // 否则实测症状就是：手动补的行在 Contour 页一点信息都没有，轮廓上还亮"图上没读到名称"。
  // ⚠ 只兜"没有文字框、根本算不了覆盖率"的行；有框却没配上的行**不兜**（宁可留白让人手选，也不错配）。
  if (parts.length === contours.length && parts.some((p) => !p.bbox)) {
    const order = geo.map((_, i) => i).sort((a, b) => (
      (geo[a].bb.minY - geo[b].bb.minY) || (geo[a].bb.minX - geo[b].bb.minX)
    ));
    let oi = 0;
    rows.forEach((r, i) => {
      if (r.contourId || parts[i].bbox) return;
      while (oi < order.length && claimed.has(geo[order[oi]].c.id)) oi++;
      if (oi >= order.length) return;
      const g = geo[order[oi]];
      rows[i] = {
        part: parts[i],
        contourId: g.c.id,
        how: 'order',
        dist: 0,
        conflict: false,
        aspectMismatch: aspectMismatchOf(parts[i], g.c, g.bb, aspectTolerance),
      };
      claimed.add(g.c.id);
      oi++;
    });
  }

  const unpairedContourIds = contours.filter((c) => !claimed.has(c.id)).map((c) => c.id);
  return { rows, unpairedContourIds };
}

/**
 * 核对表里（可能被人工改过的）一行 → 写回轮廓的补丁。
 * 名称/子部件名称/常规尺寸 三个字段：页面字段回填 + DXF 命名（图层名 = 子部件名称、TEXT = 物料名称）。
 * 尺寸读不出来就不带 W/H（保留原值）。
 */
export function buildApplyPatch(input: {
  /** ★ 用料表**行身份**（rid）——写进轮廓 `partRowId`，供导出/反写按身份绑定（不靠名称） */
  rowId?: string;
  name?: string;
  category?: string;
  subName?: string;
  sizeText?: string;
  unit?: ReadUnit;
  qty?: unknown;
  /** 轻量提示（未配对/被抢占/轮廓与尺寸比例不符）→ 页面"尺寸"字段旁显示，空则不提示 */
  hint?: string;
  /** 只修尺寸（超长宽对调这种数据错误）：**即使轮廓锁定也允许写回**，名称/数量等一律不带 */
  sizeOnly?: boolean;
}): {
  label?: string;
  partName?: string;
  sizeText?: string;
  sizeHint?: string;
  physicalWidth?: number;
  physicalHeight?: number;
  copyCount?: number;
  partCategory?: string;
  /** ★ 行身份（rid）——导出时按它绑定用料表行 */
  partRowId?: string;
} {
  const patch: {
    label?: string;
    partName?: string;
    sizeText?: string;
    sizeHint?: string;
    physicalWidth?: number;
    physicalHeight?: number;
    copyCount?: number;
    partCategory?: string;
    partRowId?: string;
  } = {};
  const name = String(input?.name || '').trim();     // 物料名称
  const sub = String(input?.subName || '').trim();   // 子部件名称（片名）
  const label = sub || name;                         // 图层名口径：片名优先，空则退回物料名称
  if (label) patch.label = label;
  if (name) patch.partName = name;
  const category = String(input?.category || '').trim();   // 物料类别（导出文件名模板变量用）
  if (category) patch.partCategory = category;
  // ★ 行身份（rid）：写进轮廓 —— 导出时用它绑定用料表行（**与名称是否被改无关**，
  //   实测用户把"9MM夹板"改名成"8MM"后，靠名称反查就断了）。
  const rowId = String((input as any)?.rowId || '').trim();
  if (rowId) patch.partRowId = rowId;
  const size = regularSizeText(input?.sizeText || '');
  if (size) patch.sizeText = size;
  const hint = String(input?.hint || '').trim();
  if (hint) patch.sizeHint = hint;
  // sizeOnly：只写尺寸相关字段（长宽对调纠错用），名称/类别/数量都不动
  const sizeOnly = input?.sizeOnly === true;
  if (sizeOnly) {
    const numsOnly = parseSizeNums(input?.sizeText || '');
    if (numsOnly && numsOnly[0] > 0 && numsOnly[1] > 0) {
      const u: ReadUnit = input?.unit === 'mm' ? 'mm' : 'cm';
      patch.physicalWidth = toMm(numsOnly[0], u);
      patch.physicalHeight = toMm(numsOnly[1], u);
    }
    return patch;
  }

  const unit: ReadUnit = input?.unit === 'mm' ? 'mm' : 'cm';
  const nums = parseSizeNums(input?.sizeText || '');
  if (nums && nums[0] > 0 && nums[1] > 0) {
    patch.physicalWidth = toMm(nums[0], unit);
    patch.physicalHeight = toMm(nums[1], unit);
  }
  patch.copyCount = parseQty(input?.qty);
  return patch;
}
