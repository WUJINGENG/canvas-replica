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

/**
 * 凸包（Andrew monotone chain，O(n log n)）—— 方向扫描前的降噪预处理。
 * 行业常见做法：最小外接矩形必有一边与凸包共线（旋转卡壳定理），
 * 所以角度扫描只需要在凸包上做：内凹缺口/毛刺尖点自然被滤掉，
 * 不参与包围盒面积计算，比直接对所有原始点扫描更抗毛刺、也更快。
 */
function convexHull(points: Pt[]): Pt[] {
  const seen = new Set<string>();
  const pts: Pt[] = [];
  for (const p of points) {
    const key = `${p.x},${p.y}`;
    if (seen.has(key)) continue;
    seen.add(key);
    pts.push(p);
  }
  if (pts.length < 3) return pts;
  pts.sort((a, b) => (a.x === b.x ? a.y - b.y : a.x - b.x));
  const cross = (o: Pt, a: Pt, b: Pt) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lower: Pt[] = [];
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop();
    lower.push(p);
  }
  const upper: Pt[] = [];
  for (let i = pts.length - 1; i >= 0; i--) {
    const p = pts[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop();
    upper.push(p);
  }
  upper.pop();
  lower.pop();
  return lower.concat(upper);
}

/**
 * 角度稳定性校验：真正的矩形在最优角度附近，包围盒面积曲线平缓（宽谷底）；
 * 被毛刺带偏的错误最优角，往往是个孤立尖峰——离开一点点面积就迅速回升。
 * 在最优角 ±(2×stepDeg) 处取样，若面积相对最优值暴涨，判定该角度不可信。
 */
function isAngleStable(hull: Pt[], angleDeg: number, bestArea: number, stepDeg: number = MIN_RECT_STEP_DEG): boolean {
  if (bestArea <= 1e-9) return false;
  const areaAt = (deg: number) => {
    const rad = (deg * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    let minX = Infinity; let maxX = -Infinity; let minY = Infinity; let maxY = -Infinity;
    for (const p of hull) {
      const rx = p.x * cos - p.y * sin;
      const ry = p.x * sin + p.y * cos;
      if (rx < minX) minX = rx;
      if (rx > maxX) maxX = rx;
      if (ry < minY) minY = ry;
      if (ry > maxY) maxY = ry;
    }
    return (maxX - minX) * (maxY - minY);
  };
  const neighborSpan = stepDeg * 2;
  const ratio1 = areaAt(angleDeg - neighborSpan) / bestArea;
  const ratio2 = areaAt(angleDeg + neighborSpan) / bestArea;
  // 谷底平缓判定：邻域面积相对最优值的增幅 ≤ 15% 才算稳定。
  return ratio1 <= 1.15 && ratio2 <= 1.15;
}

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

/**
 * 点集的算术质心（简单平均，不是面积加权质心）——够用：这里只是"边长投票"选出旋转
 * 角度之后找一个稳定、自然的旋转中心，转哪个点都不影响吸附/判定结果，只影响转正后
 * 零件留在原处的具体位置。用平均点比面积质心实现简单、对退化/自相交形状更鲁棒。
 */
function centroidOf(poly: Pt[]): Pt {
  if (!poly.length) return { x: 0, y: 0 };
  let sx = 0; let sy = 0;
  for (const p of poly) { sx += p.x; sy += p.y; }
  return { x: sx / poly.length, y: sy / poly.length };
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
  /**
   * ★ 2026-12-20：选角方式换回"最小外接矩形"（凸包降噪版）后，同样没有
   * "某条边的直角顶点"这个概念——该字段当前恒为旋转中心（形状质心）+ errorDeg=0 的占位值，
   * 纯粹为了不破坏返回类型形状。代码库里目前没有任何调用方读取这个字段
   * （autoAlignContours 只用 aligned/snapped/points/rect/holes），如果以后要重新展示
   * "找到的基准点"，不要凭空再造语义，先确认有没有真实展示需求。
   */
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
  /** 孔跟着外环绕同一个顶点、同一个角度转正（不吸附——孔不是矩形角）；无孔传入则为空数组 */
  holes: T[][];
  /** 沿两条边的跨度（= 用户读出的长边 × 宽边；angle 归零） */
  rect: RectLike;
};

/**
 * ★ 2026-12-20：convexHull / isAngleStable 定义在文件上方（minAreaRect 之前），
 * 是本次"换回最小外接矩形"新增的抗毛刺工具函数——凸包做扫描前降噪，
 * 角度稳定性校验识别被毛刺带偏的孤立尖峰最优角。详见各自函数体注释。
 * 上一版"边长投票找主导方向"的专用工具函数（resampleClosed / rotationFromDirections 的
 * 继任者、以及投票分桶逻辑本身）已随这次改版移除，不再保留。
 */

/**
 * 「直角对齐」——模拟用户实际测量习惯：「找直边，不分长短」，顺着这条直边摆正再读长宽。
 *
 * ★ 2026-12-20 选角方式改回「最小外接矩形」（凸包降噪 + 角度稳定性校验版）：
 *   中间试过"边长加权投票找主导方向"（2026-12-19），但实测跑不出自动拉直效果，换回面积法；
 *   同时针对面积法最早暴露的老问题（80 条真实 DXF 数据验证过：直接对全部点做面积扫描，
 *   约一半会被犄角旮旯的小豁口/毛刺的瞬时转折角带偏）补两层抗毛刺处理：
 *   ① 定向：角度扫描只在**凸包**上做（旋转卡壳定理：最小外接矩形必有一边与凸包共线）——
 *      内凹缺口/毛刺尖点不参与凸包，自然被滤掉，比对全部原始点扫描更抗干扰。
 *      仍是 0.25° 粗扫（minAreaRect）+ 0.01° 精修（refineMinAreaAngle），逻辑复用现成函数。
 *   ② 稳定性校验：选出最优角后，在 ±(2×粗扫步长) 处取样包围盒面积——真矩形的面积谷底
 *      平缓，被毛刺带偏的假最优角往往是孤立尖峰（邻域面积暴涨）。不稳定就标记
 *      `angleTrustworthy=false`，强制不吸附（只转正、保留原形状），不会把异形件拉歪。
 *   ③ 摆正：绕形状质心（不锚定某个"直角顶点"）按校验后的角度旋转。
 *   ④ 取长宽：转正后的包围盒宽高 = 该方向上的跨度。
 *   ⑤ 吸附与否：**角度稳定性 + 三条形状判据全部满足**才吸附成矩形四角（前提：抠图干净、
 *      毛刺很少）——
 *      · 角度稳定（见②）；
 *      · 外凸量 ≤ 短边跨度 × 2%（且 ≤ 2px）：没有局部凸起 / 粘连物；
 *      · 中位弯曲量 ≤ 短边跨度 × 1%（且 ≤ 1px）：整条边不是弯的（扇形圆弧被这一条挡住）；
 *      · 覆盖度（轮廓面积 ÷ 稳健矩形面积）≥ 99%：内部没有缺口（三角形 / L 形 / 切角被这一条挡住）；
 *      否则**只转正、保留原形状** —— 绝不把真实形状抹掉（这一步逻辑未变）。
 *   ⚠ `no-right-angle` 这个 reason 分支目前仍没有产生路径（面积法总能给出一个角度，哪怕是
 *     圆形），留在联合类型里只是为了不破坏调用方已有的 switch/比较逻辑；圆形这类真的没有
 *     方向意义的形状，由吸附判据兜底：覆盖度/弯曲量不达标就 `snapped=false`，只摆正不吸附。
 *
 * ⚠ 不做透视矫正（用户口径：透视不用管）：斜拍造成的梯形失真这里不处理。
 * ⚠ 方向估计只用"锚点"（贝塞尔手柄不参与）；旋转与吸附仍作用于**原始点**（保住曲线与手柄）。
 * 纯函数、无 DOM，可 Node 直跑断言。
 */
export function alignByRightAngle<T extends BezierPointLike>(
  points: T[],
  opts: { probeFrac?: number; maxCornerErrorDeg?: number; bulgeMax?: number; coverMin?: number; bendMax?: number } = {},
  /** 孔 —— 只跟着转正（绕同一顶点、同一角度），不参与矩形判定/不被吸附（用户点名的"关联"缺陷同款修法） */
  holes: readonly T[][] = []
): RightAngleAlignResult<T> {
  // probeFrac/maxCornerErrorDeg 是旧"找候选直角"算法的参数，换成边长投票选角后不再使用；
  // 继续保留在 opts 类型里（没删字段）是为了不破坏调用方已经传的参数对象的类型兼容性。
  // 阈值按"抠图干净、毛刺很少"的真实前提设定（用户口径 2026-10-05）：
  //   原来给毛刺留的 6% 外凸容差太宽 —— 真实弧边/异形会被当成"毛刺级"放行、拉成矩形；收紧到 2%。
  const bulgeMax = opts.bulgeMax ?? 0.02;   // 外凸量 > 短边跨度 2%（且 > 2px）→ 判为局部凸起/异形，不吸附
  const coverMin = opts.coverMin ?? 0.99;   // 覆盖度 < 99% → 内部有缺口（三角形/L 形/切角），不吸附
  const bendMax = opts.bendMax ?? 0.01;     // 中位弯曲量 > 短边跨度 1%（且 > 1px）→ 判为扇形圆弧，不吸附
  const emptyRect: RectLike = { cx: 0, cy: 0, width: 0, height: 0, angle: 0 };
  const anchors: Pt[] = (Array.isArray(points) ? points : []).map((p) => ({ x: p.x, y: p.y }));
  if (anchors.length < 4) {
    return { aligned: false, reason: 'degenerate', corner: null, rotationDeg: 0, fillRatio: 0, coverRatio: 0, bendRatio: 0, snapped: false, points, holes: holes.map((h) => h.slice()), rect: emptyRect };
  }
  // 去重：相邻重复点会让方向向量变成 0
  const clean: Pt[] = [];
  for (const p of anchors) {
    const last = clean[clean.length - 1];
    if (!last || Math.hypot(p.x - last.x, p.y - last.y) > 1e-6) clean.push(p);
  }
  if (clean.length < 4) {
    return { aligned: false, reason: 'degenerate', corner: null, rotationDeg: 0, fillRatio: 0, coverRatio: 0, bendRatio: 0, snapped: false, points, holes: holes.map((h) => h.slice()), rect: emptyRect };
  }

  // ══════ 主导方向：最小外接矩形 + 凸包降噪 + 角度稳定性校验（换回面积法，2026-12-20）══════
  // 背景：边长投票法在实测中出不了自动拉直效果，改回业内常规的"最小外接矩形选角"，
  //   但补两层抗毛刺处理，避免退回最早"直接选面积最小"被毛刺带偏的老问题：
  //   ① 角度扫描只在凸包上做（旋转卡壳定理：最小外接矩形必有一边与凸包共线）——
  //      内凹缺口/毛刺尖点天然不参与包围盒面积计算，比对全部原始点扫描更抗干扰；
  //   ② 选出最优角后做"角度稳定性校验"：真矩形的面积谷底平缓，被毛刺带偏的假最优角
  //      往往是孤立尖峰（邻域面积暴涨）。不稳定就判定为不可信，退化为只转正不吸附
  //      （留给后面的三指标吸附判据兜底，不会把异形件强行拉成矩形）。
  const hull = convexHull(clean);
  const hullForScan = hull.length >= 3 ? hull : clean;
  const coarseRect = minAreaRect(hullForScan);
  if (!coarseRect || !coarseRect.width || !coarseRect.height) {
    return {
      aligned: false, reason: 'degenerate', corner: null, rotationDeg: 0, fillRatio: 0, coverRatio: 0, bendRatio: 0, snapped: false, points,
      holes: holes.map((h) => h.slice()), rect: emptyRect,
    };
  }
  let rotationDeg = refineMinAreaAngle(hullForScan, coarseRect.angle);
  // 归一化到 [-45°, 45°)（矩形转 90° 等价，取最小旋转量）
  rotationDeg = ((((rotationDeg + 45) % 90) + 90) % 90) - 45;

  // 角度稳定性校验：邻域面积暴涨 → 这个角大概率被毛刺带偏，不可信
  const bestAreaAtAngle = (() => {
    const rad = (rotationDeg * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    let minX = Infinity; let maxX = -Infinity; let minY = Infinity; let maxY = -Infinity;
    for (const p of hullForScan) {
      const rx = p.x * cos - p.y * sin;
      const ry = p.x * sin + p.y * cos;
      if (rx < minX) minX = rx;
      if (rx > maxX) maxX = rx;
      if (ry < minY) minY = ry;
      if (ry > maxY) maxY = ry;
    }
    return (maxX - minX) * (maxY - minY);
  })();
  const angleTrustworthy = isAngleStable(hullForScan, rotationDeg, bestAreaAtAngle);

  // 旋转中心：用形状质心（不锚定某个"直角顶点"，质心是最自然的"原地转正"基准——
  //   转哪个点都不影响吸附结果，只影响转完之后零件留在原处的具体位置，质心最符合直觉）。
  const centroid = centroidOf(clean);
  const best = { p: centroid, err: 0 };
  // 绕"基准直角顶点"转正（顶住角尺的那个角不动，整体转过来）
  const rotated = rotatePoints(points as BezierPointLike[], rotationDeg, best.p.x, best.p.y) as T[];
  // 孔跟着同一个顶点、同一个角度转正 —— 只转不吸附（孔不是外环，不能被吸附成矩形四角）
  const rotatedHoles = holes.map((h) => rotatePoints(h as unknown as BezierPointLike[], rotationDeg, best.p.x, best.p.y) as unknown as T[]);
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
  const snapped = angleTrustworthy
    && bulge <= bulgeLimit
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
    // 孔只转正、不吸附 —— 与 outPoints 是否被吸附成矩形四角无关，孔的点集形状始终保留
    holes: rotatedHoles,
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
export function autoAlignContours<T extends { locked?: boolean; points?: BezierPointLike[]; holes?: BezierPointLike[][] }>(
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
    // 孔必须和外环一起转正——漏传会让孔留在旋转前的老坐标系里，与外环错位
    // （手动拉直 alignContourAtPoint 早就这么做了，这里补齐自动拉直同一处缺口）。
    const holesIn = Array.isArray(c.holes) ? (c.holes as BezierPointLike[][]) : [];
    const res = alignByRightAngle(c.points as BezierPointLike[], opts, holesIn);
    if (!res.aligned) {
      skipped += 1;
      return c;
    }
    if (res.snapped) aligned += 1; else rotated += 1;
    const next: any = { ...(c as any), points: res.points, rect: res.rect };
    if (holesIn.length) next.holes = res.holes;
    return next as T;
  });
  return { contours: out, aligned, rotated, skipped };
}
