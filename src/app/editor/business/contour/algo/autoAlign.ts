// autoAlign.ts — Contour「自动拉直」纯逻辑
//
// 语义（用户口径）：用户的"长/宽"是拿尺子按**最小外包矩形**量的，所以自动拉直要做两件事：
//   ① 定向：求最小外包矩形的方向，把零件转正（这一步与手工 ALIGN AXIS 同义）
//   ② 吸附：把轮廓**变成**这个外包矩形本身 —— 四条边取轮廓"最外的点"，边一律是直线（清掉贝塞尔手柄）
// 于是导出 DXF 画出来的就是用户量到的那块料，不会因为手绘描边的毛刺/缺角差几毫米。
//
// 角度求法：
//   ① 粗：最小外接矩形方向（0.25° 步长扫，见 minAreaRect）
//   ② 精：在该角度附近以 0.01° 细扫（refineMinAreaAngle）—— 吸附后的长宽就是这个矩形的长宽，
//      角度差 0.25° 在 1000px 的料上就是 4px 的尺寸差，粗扫的精度不够
//
// 异形件（带弧线/斜边）没有"该拉平的那条边" → 用**矩形度**（轮廓面积 ÷ 最小外包矩形面积）
// 判定：≥ RECT_FILL_MIN 才自动拉直，否则原样返回（aligned:false），留给用户手动点边。
//
// 纯函数（无 DOM），可被 test/contour-ai-verify.mjs 直接断言。

export type Pt = { x: number; y: number };
type Handle = { x: number; y: number };
/** 导出这些类型：holeGeom 等模块要从这里取（旧项目因宽松配置没报错） */
export type { BezierPointLike, RectLike };
type BezierPointLike = {
  x: number;
  y: number;
  type?: string;
  cpIn?: Handle | null;
  cpOut?: Handle | null;
};
type RectLike = { cx: number; cy: number; width: number; height: number; angle: number };

/** 矩形度阈值：轮廓面积 / 最小外接矩形面积 ≥ 该值才自动拉直 */
const RECT_FILL_MIN = 0.95;
/** 最小外接矩形的角度扫描步长（度） */
const MIN_RECT_STEP_DEG = 0.25;
/** 角度精修步长（度）——吸附后的长宽由这个角度决定，粗扫的 0.25° 不够准 */
const FINE_STEP_DEG = 0.01;

/** 多边形面积（绝对值，鞋带公式） */
export function polygonArea(poly: Pt[]): number {
  if (!poly || poly.length < 3) return 0;
  let a = 0;
  for (let i = 0; i < poly.length; i++) {
    const p1 = poly[i];
    const p2 = poly[(i + 1) % poly.length];
    a += p1.x * p2.y - p2.x * p1.y;
  }
  return Math.abs(a / 2);
}

/** 有向面积（鞋带公式）：> 0 逆时针，< 0 顺时针 —— 吸附成矩形时要保住原轮廓的绕向 */
function polygonSignedArea(poly: Pt[]): number {
  if (!poly || poly.length < 3) return 0;
  let a = 0;
  for (let i = 0; i < poly.length; i++) {
    const p1 = poly[i];
    const p2 = poly[(i + 1) % poly.length];
    a += p1.x * p2.y - p2.x * p1.y;
  }
  return a / 2;
}

function bboxOf(poly: Pt[]) {
  let minX = Infinity; let minY = Infinity; let maxX = -Infinity; let maxY = -Infinity;
  for (const p of poly) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  return { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY };
}

/** 最小外接矩形（角度按 stepDeg 扫描，与 vision.ts 的 getMinAreaRect 同构但更细） */
function minAreaRect(poly: Pt[], stepDeg: number = MIN_RECT_STEP_DEG): RectLike | null {
  if (!poly || poly.length < 3) return null;
  // 采样：点数很多时按步长抽，控制扫描成本（与 vision.ts 同做法）
  const step = Math.max(1, Math.floor(poly.length / 200));
  const sampled = poly.filter((_, i) => i % step === 0);

  let bestArea = Infinity;
  let best: RectLike | null = null;
  for (let angle = 0; angle < 90; angle += stepDeg) {
    const rad = (angle * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    let minX = Infinity; let maxX = -Infinity; let minY = Infinity; let maxY = -Infinity;
    for (const p of sampled) {
      const rx = p.x * cos - p.y * sin;
      const ry = p.x * sin + p.y * cos;
      if (rx < minX) minX = rx;
      if (rx > maxX) maxX = rx;
      if (ry < minY) minY = ry;
      if (ry > maxY) maxY = ry;
    }
    const w = maxX - minX;
    const h = maxY - minY;
    const area = w * h;
    if (area < bestArea) {
      bestArea = area;
      const cxRot = (minX + maxX) / 2;
      const cyRot = (minY + maxY) / 2;
      best = {
        cx: cxRot * cos + cyRot * sin,
        cy: -cxRot * sin + cyRot * cos,
        width: w,
        height: h,
        angle,
      };
    }
  }
  return best;
}

/** 矩形度：轮廓面积 ÷ 最小外接矩形面积（矩形=1；圆≈0.785；异形更低） */
function fillRatioOf(poly: Pt[], rect: RectLike): number {
  const box = rect.width * rect.height;
  if (!box) return 0;
  return Math.min(1, polygonArea(poly) / box);
}

/**
 * 角度精修：在粗扫角度附近以细步长找真正的最小面积角（度，归一化到 [0,90)）。
 * 用**同一个旋转式**（rx = x·cos − y·sin，ry = x·sin + y·cos），所以返回的角度可直接喂给
 * rotatePoints 把形状转正；平局保留粗扫角度（不为零点几度来回抖）。
 */
function refineMinAreaAngle(
  poly: Pt[],
  angleDeg: number,
  spanDeg: number = MIN_RECT_STEP_DEG,
  stepDeg: number = FINE_STEP_DEG
): number {
  if (!poly || poly.length < 3) return angleDeg;
  const norm = (a: number) => ((a % 90) + 90) % 90;
  // 与 minAreaRect 同样的采样口径：点数很多时抽稀，控制扫描成本
  const step = Math.max(1, Math.floor(poly.length / 200));
  const sampled = step > 1 ? poly.filter((_, i) => i % step === 0) : poly;

  const areaAt = (deg: number) => {
    const rad = (deg * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    let minX = Infinity; let maxX = -Infinity; let minY = Infinity; let maxY = -Infinity;
    for (const p of sampled) {
      const rx = p.x * cos - p.y * sin;
      const ry = p.x * sin + p.y * cos;
      if (rx < minX) minX = rx;
      if (rx > maxX) maxX = rx;
      if (ry < minY) minY = ry;
      if (ry > maxY) maxY = ry;
    }
    return (maxX - minX) * (maxY - minY);
  };

  const base = norm(angleDeg);
  let best = base;
  let bestArea = areaAt(base);
  for (let d = -spanDeg; d <= spanDeg + 1e-9; d += stepDeg) {
    const a = norm(base + d);
    const area = areaAt(a);
    if (area < bestArea - 1e-9) { bestArea = area; best = a; }
  }
  return best;
}

/**
 * ★ 2026-11-25 **精细版最小外接矩形**（对外唯一出口）：0.25° 粗扫 + ±0.25° 内 0.01° 精修。
 *
 * 用户口径：现实里量尺寸是"把零件摆正、量最小外接矩形"，拍照时摆不正 ——
 *   所以量的是**最小面积方向**的长宽，与照片角度、是否拉直无关。
 * 为什么要精修：vision.getMinAreaRect 是 1° 步长，角度最多偏 0.5°，
 *   细长件的短边会被多算 ≈ 长边 × sin(0.5°)（1000×100 的件多 8.7mm、比例偏 ~8%）。
 * 旋转式与 minAreaRect / refineMinAreaAngle 一致（rx = x·cos − y·sin，ry = x·sin + y·cos），
 *   返回的 angle 可直接用同一公式把形状转正；宽高按**全部点**在该角度下重新量（不抽稀），
 *   保证外框尺寸精确。
 * 调用方：contour/export/geometry.ts rectifyPixels（卡片比例对比 + 导出 DXF 共用）。
 */
export function minAreaRectRefined(poly: Pt[]): RectLike | null {
  const coarse = minAreaRect(poly);
  if (!coarse) return null;
  const angle = refineMinAreaAngle(poly, coarse.angle);
  const rad = (angle * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  let minX = Infinity; let maxX = -Infinity; let minY = Infinity; let maxY = -Infinity;
  for (const p of poly) {
    const rx = p.x * cos - p.y * sin;
    const ry = p.x * sin + p.y * cos;
    if (rx < minX) minX = rx;
    if (rx > maxX) maxX = rx;
    if (ry < minY) minY = ry;
    if (ry > maxY) maxY = ry;
  }
  const cxRot = (minX + maxX) / 2;
  const cyRot = (minY + maxY) / 2;
  return {
    cx: cxRot * cos + cyRot * sin,
    cy: -cxRot * sin + cyRot * cos,
    width: maxX - minX,
    height: maxY - minY,
    angle,
  };
}

/**
 * 吸附：把点集替换成它自己的轴对齐包围盒的四个角 —— "在矩形包围圈里取最外的点"。
 * 绕向与原多边形一致（DXF 折线方向不变），边是直线，所以贝塞尔手柄一律清掉。
 */
function snapToBoundingRect<T extends BezierPointLike>(points: T[]): T[] {
  if (!points || points.length < 3) return points;
  const bb = bboxOf(points);
  const ccw = polygonSignedArea(points) >= 0;
  const corners: [number, number][] = ccw
    ? [[bb.minX, bb.minY], [bb.maxX, bb.minY], [bb.maxX, bb.maxY], [bb.minX, bb.maxY]]
    : [[bb.minX, bb.minY], [bb.minX, bb.maxY], [bb.maxX, bb.maxY], [bb.maxX, bb.minY]];
  const template = points[0] as any;
  return corners.map(([x, y]) => {
    const p: any = { ...template, x, y, type: 'corner' };
    delete p.cpIn;
    delete p.cpOut;
    return p as T;
  });
}

/** 绕 (cx, cy) 旋转点集（贝塞尔手柄是相对偏移，只旋转不平移）—— 与 performAlignment 一致 */
function rotatePoints<T extends BezierPointLike>(
  points: T[],
  rotationDeg: number,
  cx: number,
  cy: number
): T[] {
  const rad = (rotationDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return points.map((p) => {
    const nx = p.x - cx;
    const ny = p.y - cy;
    const out: BezierPointLike = { ...p, x: nx * cos - ny * sin + cx, y: nx * sin + ny * cos + cy };
    if (p.cpIn) {
      out.cpIn = { x: p.cpIn.x * cos - p.cpIn.y * sin, y: p.cpIn.x * sin + p.cpIn.y * cos };
    }
    if (p.cpOut) {
      out.cpOut = { x: p.cpOut.x * cos - p.cpOut.y * sin, y: p.cpOut.x * sin + p.cpOut.y * cos };
    }
    return out as T;
  });
}

type AlignResult<T extends BezierPointLike> = {
  /** 是否已拉直（false = 异形/退化，原样返回，留给用户手动点边） */
  aligned: boolean;
  reason: 'ok' | 'irregular' | 'degenerate';
  /** 矩形度（0~1），异形件看这个值判断"有多不像矩形" */
  fillRatio: number;
  rotationDeg: number;
  /** 拉直后的轮廓点：**就是最小外包矩形的四个角**（直线边，无手柄） */
  points: T[];
  /** 最小外包矩形（轴对齐，angle 归零）—— 用户量的长宽就是这个 width × height */
  rect: RectLike;
};

/**
 * 自动拉直一个轮廓：转正 + 吸附成最小外包矩形。
 * 异形件不做（返回原数据 + aligned:false）。
 * 调用方负责把拉直前的点压进 pointsHistory（撤销）。
 */
export function alignContour<T extends BezierPointLike>(
  points: T[],
  opts: { fillMin?: number } = {}
): AlignResult<T> {
  const fillMin = opts.fillMin ?? RECT_FILL_MIN;
  const rect = minAreaRect(points);
  if (!rect || !rect.width || !rect.height) {
    return { aligned: false, reason: 'degenerate', fillRatio: 0, rotationDeg: 0, points, rect: rect || { cx: 0, cy: 0, width: 0, height: 0, angle: 0 } };
  }
  const fillRatio = fillRatioOf(points, rect);
  if (fillRatio < fillMin) {
    return { aligned: false, reason: 'irregular', fillRatio, rotationDeg: 0, points, rect };
  }

  // ① 定向：粗扫（最小外接矩形方向）+ 细扫精修。
  // 符号：minAreaRect 的扫描与 rotatePoints 用的是**同一个**旋转式
  //（rx = x·cos − y·sin，ry = x·sin + y·cos），所以"面积最小的那个角度"就是
  //"把这个形状转成轴对齐所需的角度"——同号，不是反号。
  const rotationDeg = refineMinAreaAngle(points, rect.angle);

  // ② 落位：绕最小外接矩形中心转正（只转不平移，零件大致留在原处）。
  //    下面的包围盒取的是**全部原始点**（含被抽稀掉的），保证吸附后不漏掉任何一点。
  const rotated = rotatePoints(points, rotationDeg, rect.cx, rect.cy);
  const bb = bboxOf(rotated);

  // ③ 吸附：轮廓 = 它自己的轴对齐包围圈（四角取最外的点）—— 这才是用户量长宽的那块料
  const snapped = snapToBoundingRect(rotated);

  return {
    aligned: true,
    reason: 'ok',
    fillRatio,
    rotationDeg,
    points: snapped,
    rect: { cx: (bb.minX + bb.maxX) / 2, cy: (bb.minY + bb.maxY) / 2, width: bb.width, height: bb.height, angle: 0 },
  };
}

// ============================================================================
// 直角对齐（alignByRightAngle）—— 模拟用户"把模板靠进 90° 三角尺再读长宽"的场景
// 用户口径 2026-10-05：不处理透视（斜拍照旧），只做"找直角 → 摆正 → 沿两条边取长宽"。
// ============================================================================

export type RightAngleAlignResult<T extends BezierPointLike> = {
  aligned: boolean;
  reason: 'ok' | 'no-right-angle' | 'degenerate';
  /** 找到的基准直角：顶点 + 直角误差（|转折角 − 90°|，度；越小越像直角） */
  corner: { x: number; y: number; errorDeg: number } | null;
  rotationDeg: number;
  /** 转正后的矩形度（轮廓面积 ÷ 包围盒面积）—— 诊断用 */
  fillRatio: number;
  /** **覆盖度**（轮廓面积 ÷ 稳健矩形面积）—— 判定用：内部有大缺口（三角形 / L 形）会远低于 1 */
  coverRatio: number;
  /** **弯曲量**（四条边"中位偏离"的最大值 ÷ 短边跨度）—— 判定用：区分"整条边在弯"（扇形圆弧）与"局部毛刺" */
  bendRatio: number;
  /** 是否吸附成了矩形四角（外凸是"毛刺级" **且** 覆盖度达标才吸附；否则只转正、保留原形状） */
  snapped: boolean;
  points: T[];
  /** 沿两条边的跨度（= 用户读出的长边 × 宽边；angle 归零） */
  rect: RectLike;
};

/** 闭合折线等距重采样（count 个点）：这样"前后各取 k 个点"就是固定的弧长探针，索引简单可靠 */
function resampleClosed(poly: Pt[], count: number): Pt[] {
  const n = poly.length;
  if (n < 2 || count < 3) return poly.slice();
  const cum: number[] = [0];
  for (let i = 1; i <= n; i++) {
    const a = poly[i - 1];
    const b = poly[i % n];
    cum.push(cum[i - 1] + Math.hypot(b.x - a.x, b.y - a.y));
  }
  const perim = cum[n];
  if (!(perim > 0)) return poly.slice();
  const out: Pt[] = [];
  let seg = 0;
  for (let k = 0; k < count; k++) {
    const target = (perim * k) / count;
    while (seg < n - 1 && cum[seg + 1] < target) seg += 1;
    const segLen = cum[seg + 1] - cum[seg];
    const t = segLen > 0 ? (target - cum[seg]) / segLen : 0;
    const a = poly[seg];
    const b = poly[(seg + 1) % n];
    out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
  }
  return out;
}

/**
 * 由"直角的两条边方向"求旋转角（度，归一化到 [-45°, +45°) = 最小旋转）。
 * 用**倍角向量平均**：90° 周期映射到 360° 后取平均，
 * 于是"一条边偏 +5°、另一条边偏 −5°"会互相抵消（两条边都不精确正交时不偏向任何一条）。
 */
function rotationFromDirections(d1: Pt, d2: Pt): number {
  const a1 = Math.atan2(d1.y, d1.x);
  const a2 = Math.atan2(d2.y, d2.x);
  const c = Math.cos(a1 * 4) + Math.cos(a2 * 4);
  const s = Math.sin(a1 * 4) + Math.sin(a2 * 4);
  const meanA = Math.atan2(s, c) / 4;
  return ((((((-meanA * 180) / Math.PI) + 45) % 90) + 90) % 90) - 45;
}

/**
 * 「直角对齐」——模拟用户把实物模板靠进 90° 三角尺、沿尺边读长宽的测量动作。
 *
 *   ① 找角：沿轮廓等距重采样，对每个点取"前后各 ≈probeFrac 周长"算转折角；合格的
 *      （误差 ≤ maxCornerErrorDeg，默认 20°）按位置**聚类**成若干候选直角；再在候选里选
 *      "**两条边连成的矩形面积最小**"的那个（用户口径 2026-10-05：用户靠角尺量时，就是让
 *      模板贴住那个角、框出来的矩形最小）。一个候选都没有 → no-right-angle（圆 / 纯弧边件）。
 *   ② 摆正：把这个角当作"顶进角尺的角" —— 用它的两条边方向做**最小二乘正交平均**
 *      （两条边都不是精确 90° 时取折中，不让其中一条把整体带偏），绕**该角顶点**旋转。
 *   ③ 取长宽：转正后的包围盒宽高 = 沿这两条边的跨度（用户读的长边 / 宽边）。
 *   ④ 吸附与否：**三条判据同时满足**才吸附成矩形四角（前提：抠图干净、毛刺很少）——
 *      · 外凸量 ≤ 短边跨度 × 2%（且 ≤ 2px）：没有局部凸起 / 粘连物；
 *      · 中位弯曲量 ≤ 短边跨度 × 1%（且 ≤ 1px）：整条边不是弯的（扇形圆弧被这一条挡住）；
 *      · 覆盖度（轮廓面积 ÷ 稳健矩形面积）≥ 99%：内部没有缺口（三角形 / L 形 / 切角被这一条挡住）；
 *      否则**只转正、保留原形状** —— 绝不把真实形状抹掉。
 *
 * ⚠ 不做透视矫正（用户口径：透视不用管）：斜拍造成的梯形失真这里不处理。
 * ⚠ 方向估计只用"锚点"（贝塞尔手柄不参与）；旋转与吸附仍作用于**原始点**（保住曲线与手柄）。
 * 纯函数、无 DOM，可 Node 直跑断言。
 */
export function alignByRightAngle<T extends BezierPointLike>(
  points: T[],
  opts: { probeFrac?: number; maxCornerErrorDeg?: number; bulgeMax?: number; coverMin?: number; bendMax?: number } = {}
): RightAngleAlignResult<T> {
  const probeFrac = opts.probeFrac ?? 0.08;
  const maxErr = opts.maxCornerErrorDeg ?? 20;
  // 阈值按"抠图干净、毛刺很少"的真实前提设定（用户口径 2026-10-05）：
  //   原来给毛刺留的 6% 外凸容差太宽 —— 真实弧边/异形会被当成"毛刺级"放行、拉成矩形；收紧到 2%。
  const bulgeMax = opts.bulgeMax ?? 0.02;   // 外凸量 > 短边跨度 2%（且 > 2px）→ 判为局部凸起/异形，不吸附
  const coverMin = opts.coverMin ?? 0.99;   // 覆盖度 < 99% → 内部有缺口（三角形/L 形/切角），不吸附
  const bendMax = opts.bendMax ?? 0.01;     // 中位弯曲量 > 短边跨度 1%（且 > 1px）→ 判为扇形圆弧，不吸附
  const emptyRect: RectLike = { cx: 0, cy: 0, width: 0, height: 0, angle: 0 };
  const anchors: Pt[] = (Array.isArray(points) ? points : []).map((p) => ({ x: p.x, y: p.y }));
  if (anchors.length < 4) {
    return { aligned: false, reason: 'degenerate', corner: null, rotationDeg: 0, fillRatio: 0, coverRatio: 0, bendRatio: 0, snapped: false, points, rect: emptyRect };
  }
  // 去重：相邻重复点会让方向向量变成 0
  const clean: Pt[] = [];
  for (const p of anchors) {
    const last = clean[clean.length - 1];
    if (!last || Math.hypot(p.x - last.x, p.y - last.y) > 1e-6) clean.push(p);
  }
  if (clean.length < 4) {
    return { aligned: false, reason: 'degenerate', corner: null, rotationDeg: 0, fillRatio: 0, coverRatio: 0, bendRatio: 0, snapped: false, points, rect: emptyRect };
  }

  const rs = resampleClosed(clean, 360);
  const k = Math.max(2, Math.round(rs.length * probeFrac));

  // ① 每个采样点的"转折角"与 90° 的偏差（直行 = 180°，直角转弯 = 90°）
  const errOf: number[] = new Array(rs.length).fill(Infinity);
  const dirOf: ({ p: Pt; d1: Pt; d2: Pt } | null)[] = new Array(rs.length).fill(null);
  for (let i = 0; i < rs.length; i++) {
    const p = rs[i];
    const a = rs[(i - k + rs.length) % rs.length];
    const b = rs[(i + k) % rs.length];
    const v1 = { x: p.x - a.x, y: p.y - a.y };   // 进入这个点的方向
    const v2 = { x: b.x - p.x, y: b.y - p.y };   // 离开这个点的方向
    const l1 = Math.hypot(v1.x, v1.y);
    const l2 = Math.hypot(v2.x, v2.y);
    if (l1 < 1e-6 || l2 < 1e-6) continue;
    const cosT = (v1.x * v2.x + v1.y * v2.y) / (l1 * l2);
    const turnDeg = (Math.acos(Math.max(-1, Math.min(1, cosT))) * 180) / Math.PI;
    errOf[i] = Math.abs(turnDeg - 90);
    dirOf[i] = { p, d1: v1, d2: v2 };
  }

  // ② 候选聚类：相邻（索引差 ≤ 2k ≈ 一个角的宽度）的合格点属于**同一个角**，
  //    每个角只留"最像 90°"的那个点作代表（一个矩形件因此得到 ≤ 4 个候选）。
  const cands: { i: number; err: number; p: Pt; d1: Pt; d2: Pt }[] = [];
  for (let i = 0; i < rs.length; i++) {
    if (!(errOf[i] <= maxErr) || !dirOf[i]) continue;
    const last = cands[cands.length - 1];
    const d = dirOf[i] as { p: Pt; d1: Pt; d2: Pt };
    if (last && i - last.i <= 2 * k) {
      if (errOf[i] < last.err) { last.i = i; last.err = errOf[i]; last.p = d.p; last.d1 = d.d1; last.d2 = d.d2; }
    } else {
      cands.push({ i, err: errOf[i], p: d.p, d1: d.d1, d2: d.d2 });
    }
  }
  // 环形首尾其实同簇（跨越 i=0 的那个角）→ 合并，避免同一个角被数两次
  if (cands.length > 1) {
    const first = cands[0];
    const last = cands[cands.length - 1];
    if (first.i + rs.length - last.i <= 2 * k) {
      if (last.err < first.err) cands[0] = last;
      cands.pop();
    }
  }
  if (!cands.length) {
    // 没有任何"够像直角"的点：把**最接近**的那个角的误差带回去，提示文案才说得准
    // （否则界面上会显示"偏了 0°"，等于没信息）。
    let near: { x: number; y: number; errorDeg: number } | null = null;
    for (let i = 0; i < rs.length; i++) {
      if (!dirOf[i] || !Number.isFinite(errOf[i])) continue;
      if (!near || errOf[i] < near.errorDeg) near = { x: rs[i].x, y: rs[i].y, errorDeg: errOf[i] };
    }
    return {
      aligned: false, reason: 'no-right-angle', corner: near,
      rotationDeg: 0, fillRatio: 0, coverRatio: 0, bendRatio: 0, snapped: false, points, rect: emptyRect,
    };
  }

  // ③ 在候选直角里选"**两条边连成的矩形面积最小**"的那个（用户口径 2026-10-05）：
  //    用户靠角尺量时，就是让模板贴住那个角、框出来的矩形最小；选错角会让长宽偏大。
  //    面积相同（差 < 1e-9）时取"更像直角"的（err 小）。面积用 360 点重采样算（比锚点更完整）。
  let best = cands[0];
  let rotationDeg = rotationFromDirections(best.d1, best.d2);
  let bestArea = Infinity;
  for (const cand of cands) {
    const rot = rotationFromDirections(cand.d1, cand.d2);
    const rotatedRs = rotatePoints(rs as BezierPointLike[], rot, cand.p.x, cand.p.y) as Pt[];
    const bb = bboxOf(rotatedRs);
    const area = bb.width * bb.height;
    if (area < bestArea - 1e-9 || (area <= bestArea + 1e-9 && cand.err < best.err)) {
      bestArea = area;
      best = cand;
      rotationDeg = rot;
    }
  }

  // ④ 在选中角附近细扫精修（±2°、步长 0.05°）：直角本身有零点几度的量测误差，
  //    精修把"面积最小"做到该角附近的真正最小（与"保证最小面积"同义，尺寸再省千分之几）。
  for (let d = -2; d <= 2 + 1e-9; d += 0.05) {
    const rot = rotationDeg + d;
    const rotatedRs = rotatePoints(rs as BezierPointLike[], rot, best.p.x, best.p.y) as Pt[];
    const bb = bboxOf(rotatedRs);
    const area = bb.width * bb.height;
    if (area < bestArea - 1e-9) { bestArea = area; rotationDeg = rot; }
  }
  rotationDeg = ((((rotationDeg + 45) % 90) + 90) % 90) - 45;

  // 绕"基准直角顶点"转正（顶住角尺的那个角不动，整体转过来）
  const rotated = rotatePoints(points as BezierPointLike[], rotationDeg, best.p.x, best.p.y) as T[];
  const bb = bboxOf(rotated as Pt[]);
  const boxW = bb.width;
  const boxH = bb.height;
  const boxArea = boxW * boxH;
  const fillRatio = boxArea > 0 ? Math.min(1, polygonArea(rotated as Pt[]) / boxArea) : 0;

  // ---- 稳健取边 + 外凸量（决定"吸附成矩形"还是"只摆正"）----
  // 把点按"离哪条边最近"分组，每条边用**分位数**取稳健位置（把最外的 5% 当噪声/毛刺去掉），
  // 再量"最外点相对稳健位置凸出多少"：
  //   · 毛刺矩形：外凸只有几个像素（跨度的一两个百分点）→ 吸附，把毛刺吃掉；
  //   · 弧边件：整条边整体拱起（跨度的十几~几十个百分点）→ **不吸附**，保留真实弧边。
  const groups: Record<'L' | 'R' | 'T' | 'B', number[]> = { L: [], R: [], T: [], B: [] };
  // ⚠ 只收"贴着某条边"的点（距最近边 ≤ 短边跨度的 12%）：
  //   凹形件（L 形 / 三角形）**缺口内侧的点**离所有边都远，若混进来会把"稳健边"往内拉 →
  //   ① 覆盖度虚高（本该拦住的形状漏过）；② 吸附后的尺寸被拉小。排除它们，两边都恢复正常。
  const nearLimit = Math.max(1, Math.min(boxW, boxH) * 0.12);
  for (const p of rotated as Pt[]) {
    const dl = p.x - bb.minX;
    const dr = bb.maxX - p.x;
    const dt = p.y - bb.minY;
    const db = bb.maxY - p.y;
    const m = Math.min(dl, dr, dt, db);
    if (m > nearLimit) continue;   // 内侧点（缺口/凹口）不参与边定位
    if (m === dl) groups.L.push(p.x);
    else if (m === dr) groups.R.push(p.x);
    else if (m === dt) groups.T.push(p.y);
    else groups.B.push(p.y);
  }
  const quant = (arr: number[], q: number) => {
    if (!arr.length) return NaN;
    const sorted = [...arr].sort((a, b) => a - b);
    const idx = Math.min(sorted.length - 1, Math.max(0, Math.round((sorted.length - 1) * q)));
    return sorted[idx];
  };
  // ⚠ 分位数方向：左/上边取 **99% 分位**（靠内的一侧）；右/下边反之取 1% 分位。
  //   取反了会把毛刺当成真实边（尺寸偏大、弧边也会被误判成直边）。
  //   ⚠ 2026-10-05 用户口径："抠图是比较干净的、毛刺很少" —— 所以只用 1% 分位**去掉极端离群点**
  //   （偶发的一两个粘连点/污点），**不能**像原来那样用 5% 去噪：干净轮廓上最外的那 5% 就是**真实边界**，
  //   当成噪声切掉会让吸附出来的尺寸**偏小**。
  const qL = quant(groups.L, 0.99);
  const qR = quant(groups.R, 0.01);
  const qT = quant(groups.T, 0.99);
  const qB = quant(groups.B, 0.01);
  const x0 = Number.isFinite(qL) ? qL : bb.minX;
  const x1 = Number.isFinite(qR) ? qR : bb.maxX;
  const y0 = Number.isFinite(qT) ? qT : bb.minY;
  const y1 = Number.isFinite(qB) ? qB : bb.maxY;
  const bulge = Math.max(x0 - bb.minX, bb.maxX - x1, y0 - bb.minY, bb.maxY - y1);
  const refSpan = Math.max(1, Math.min(boxW, boxH));
  // **弯曲量**（第三条判据）：四条边各自"点偏离稳健边线"的**中位数**，取最大，再除以短边跨度。
  //   为什么单看外凸量不够（2026-10-05 用户实测："轻微扇形圆弧下来的模板被判成突出、结果成了矩形"）：
  //   · 毛刺 = **少数点**尖峰外凸 → 大多数点贴在真实边上 → 中位偏离 ≈ 0；
  //   · 扇形圆弧 = **整条边**连续弯曲 → 一半的点离边线都远 → 中位偏离 ≈ 弧高的一半。
  //   轻微圆弧的外凸量与覆盖度都很小（弧高 2% 时面积只少 1.3%），只有"中位偏离"能识别它。
  const devMedian = (arr: number[], robust: number) => {
    if (!arr.length) return 0;
    const devs = arr.map((v) => Math.abs(v - robust));
    return quant(devs, 0.5) ?? 0;
  };
  const bend = Math.max(
    devMedian(groups.L, x0),
    devMedian(groups.R, x1),
    devMedian(groups.T, y0),
    devMedian(groups.B, y1),
  );
  const bendRatio = bend / refSpan;
  // 覆盖度：轮廓面积 ÷ **稳健矩形**面积 —— 专门拦"内部有大缺口"的形状。
  // ⚠ 2026-10-05 用户实测："本来不是矩形的，都被拉成矩形了" —— 根因是当时只看了"外凸量"：
  //   三角形 / L 形 / 带大缺口的件，点全在包围盒**内部**（没有外凸），外凸判据一路放行 →
  //   吸附就把缺口填平、形状被破坏。所以**必须同时看覆盖度**：
  //   · 毛刺矩形：外凸毛刺级 ✓、中位偏离 0 ✓、覆盖度 ≈ 1 ✓ → 吸附（把毛刺吃掉）；
  //   · 三角形 / L 形：覆盖度 0.5~0.8 ✗ → 不吸附（保留真实形状）；
  //   · 弧边 / 扇形圆弧 / 切角件：外凸量或**弯曲量**超阈值 ✗ → 不吸附。
  //   ⚠ 三条判据互补兜底：凹形件（缺口内侧点会轻微拉小稳健矩形）覆盖度可能虚高 → 外凸量兜住；
  //     轻微圆弧外凸量与覆盖度都合格 → **弯曲量**兜住。
  const robustW = Math.max(0, x1 - x0);
  const robustH = Math.max(0, y1 - y0);
  const robustArea = robustW * robustH;
  const coverRatio = robustArea > 0 ? Math.min(1, polygonArea(rotated as Pt[]) / robustArea) : 0;
  // 三条判据的阈值都配**像素级下限**：干净抠图的边缘也有 1~2px 的像素锯齿/提取误差，
  // 小件（短边只有几十像素）上那点误差占比很大，只按百分比判会把正常矩形也拦掉。
  const bulgeLimit = Math.max(bulgeMax * refSpan, 2);    // 外凸：至少容忍 2px
  const bendLimit = Math.max(bendMax * refSpan, 0.5);    // 弯曲：至少容忍 0.5px（纯像素锯齿对"中位偏离"几乎无影响）
  const snapped = bulge <= bulgeLimit
    && bend <= bendLimit
    && coverRatio >= coverMin;

  let rect: RectLike;
  let outPoints: T[];
  if (snapped) {
    // 吸附成"稳健矩形"：边长 = 去掉毛刺后的边线距离 —— 这才是用户拿尺子量的那块料
    rect = {
      cx: (x0 + x1) / 2,
      cy: (y0 + y1) / 2,
      width: robustW,
      height: robustH,
      angle: 0,
    };
    const tmpl = rotated[0] as BezierPointLike;
    const ccw = polygonSignedArea(rotated as Pt[]) >= 0;
    const pairs: [number, number][] = ccw
      ? [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]
      : [[x0, y0], [x0, y1], [x1, y1], [x1, y0]];
    outPoints = pairs.map(([x, y]) => {
      const p: any = { ...tmpl, x, y, type: 'corner' };
      delete p.cpIn;
      delete p.cpOut;
      return p as T;
    });
  } else {
    // 有弧边 / 异形：只摆正、保留真实形状；长宽按真实跨度（包围盒）
    rect = { cx: (bb.minX + bb.maxX) / 2, cy: (bb.minY + bb.maxY) / 2, width: boxW, height: boxH, angle: 0 };
    outPoints = rotated;
  }

  return {
    aligned: true,
    reason: 'ok',
    corner: { x: best.p.x, y: best.p.y, errorDeg: best.err },
    rotationDeg,
    fillRatio,
    coverRatio,
    bendRatio,
    snapped,
    points: outPoints,
    rect,
  };
}

/**
 * 批量"自动直角对齐"（编辑页自动跑 与 后台静默跑 **共用这一份实现**，避免口径漂移）。
 *
 * 口径（用户 2026-10-05：效果确认后改为**自动执行**、撤掉手动按钮）：
 *   · 未锁定、点数足够的轮廓 → 跑 alignByRightAngle：
 *       四边形件 → 转正 + 吸附成稳健矩形；弧边/扇形/缺口件 → **只转正、形状原样保留**；
 *       找不到直角（圆 / 纯弧）→ 原样不动；
 *   · **锁定轮廓一律不动**（用户锁住 = 不想被自动改）。
 *
 * ⚠ 调用时机必须在"配对回填"**之后**：拉直会把轮廓绕角顶点转走，
 *   先拉直再配对，图纸上原位的文字框就对不上了（老注释里的同一条口径）。
 */
export function autoAlignContours<T extends { locked?: boolean; points?: BezierPointLike[] }>(
  contours: T[],
  opts: Parameters<typeof alignByRightAngle>[1] = {}
): { contours: T[]; aligned: number; rotated: number; skipped: number } {
  let aligned = 0;
  let rotated = 0;
  let skipped = 0;
  const list = Array.isArray(contours) ? contours : [];
  const out = list.map((c) => {
    if (!c || c.locked || !Array.isArray(c.points) || (c.points as BezierPointLike[]).length < 4) {
      skipped += 1;
      return c;
    }
    const res = alignByRightAngle(c.points as BezierPointLike[], opts);
    if (!res.aligned) {
      skipped += 1;
      return c;
    }
    if (res.snapped) aligned += 1; else rotated += 1;
    return { ...(c as any), points: res.points, rect: res.rect } as T;
  });
  return { contours: out, aligned, rotated, skipped };
}
