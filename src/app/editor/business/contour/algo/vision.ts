// 用内联版 d3-contour（原因见 d3-contour-lite.ts 头部：项目 antd 依赖冲突无法装新包）
import { contours } from './d3-contour-lite';
import { boxBlurChannel } from './boxBlur';
import { DEFAULT_SIMPLIFY_PX, simplifyRing } from './simplify';

export interface Point {
  x: number;
  y: number;
}

export interface Rect {
  cx: number;
  cy: number;
  width: number;
  height: number;
  angle: number;
}


type ContourGroup = {
  exterior: Point[];
  holes: Point[][];
};

/**
 * 从蒙版图像提取轮廓组。
 *
 * 【与源项目的有意偏离（2026-11-08，用户选 B：把真正起作用的旋钮接出来）】
 *   源项目这里写着 `.thresholds([0.5])` 硬编码，而形参 `threshold` **全程未被引用**
 *   （实测传 0 / 128 / 127.5 输出逐字节相同，5 种形状皆如此 —— 见 assert-contour-params.mjs）。
 *   同时 contourPipeline 调用时传的是 `extractContourGroups(imgData, 0, 200)`，那个 0 也是空转。
 *
 *   本文件把 threshold **接上**，口径定为「alpha 前景判定值，0-255」：
 *     内部换算 = (threshold - 0.5) / 255
 *   为什么减 0.5：源项目硬编码的 0.5 正好落在整数 127 与 128 之间；
 *     (128 - 0.5) / 255 = 127.5 / 255 = **0.5 精确相等** → 默认值下与源项目**逐位相同**，
 *     不是"近似"。（若直接用 128/255 = 0.50196 就会差一档，等于悄悄改了算法。）
 *   → 默认 128 与源项目等价；调高=更严（轮廓收缩），调低=更松（含淡边）。
 *
 * 【锚点精简（GB-19，用户 2026-11-26 选 1a/4a）】
 *   原来这里是一份私有 RDP（ε=0.3px，比像素台阶还小 → 台阶全留成锚点，轮廓歪歪扭扭）。
 *   现在外环和孔都走 simplify.simplifyRing（全项目唯一精简实现），ε = 「锚点精简度」旋钮，默认 1px。
 *   输出契约不变：环首尾闭合（最后一点 = 第一点），下游按原样消费。
 */
export function extractContourGroups(
  imageData: ImageData,
  threshold: number = 128,
  minArea: number = 200,
  simplifyPx: number = DEFAULT_SIMPLIFY_PX,
): ContourGroup[] {
  const width = imageData.width;
  const height = imageData.height;
  const data = imageData.data;

  // 蒙版模糊：统一走 lib/boxBlur（见该文件顶部说明：同序累加、逐位等价、2.2×）
  const smoothed = boxBlurChannel(data, width, height, { stride: 4, offset: 3, divisor: 255 });

  // 等值线阈值：0-255 的 alpha 口径换算到 boxBlur 输出的 0~1 域（换算依据见函数头注释）
  const isoLevel = (threshold - 0.5) / 255;

  const generatedContours = contours()
    .size([width, height])
    .thresholds([isoLevel])
    (smoothed);

  const groups: ContourGroup[] = [];

  for (const multiPolygon of generatedContours) {
    if (!multiPolygon.coordinates) continue;
    for (const polygon of multiPolygon.coordinates) {
      if (!polygon || polygon.length === 0) continue;

      const exteriorRing = polygon[0];
      if (!exteriorRing || exteriorRing.length < 10) continue;

      let area = 0;
      for (let i = 0; i < exteriorRing.length - 1; i++) {
        const p1 = exteriorRing[i];
        const p2 = exteriorRing[i + 1];
        area += p1[0] * p2[1] - p2[0] * p1[1];
      }
      area = Math.abs(area / 2);
      if (area < minArea) continue;

      const exterior = closedRing(exteriorRing, simplifyPx);
      if (exterior.length < 3) continue;

      const holes: Point[][] = [];
      for (let i = 1; i < polygon.length; i++) {
        const holeRing = polygon[i];
        if (!holeRing || holeRing.length < 10) continue;
        let holeArea = 0;
        for (let j = 0; j < holeRing.length - 1; j++) {
          const p1 = holeRing[j];
          const p2 = holeRing[j + 1];
          holeArea += p1[0] * p2[1] - p2[0] * p1[1];
        }
        holeArea = Math.abs(holeArea / 2);
        if (holeArea < minArea) continue;
        const hole = closedRing(holeRing, simplifyPx);
        if (hole.length >= 3) {
          holes.push(hole);
        }
      }

      groups.push({ exterior, holes });
    }
  }

  groups.sort((a, b) => {
    let areaA = 0, areaB = 0;
    for (let i = 0; i < a.exterior.length - 1; i++) areaA += a.exterior[i].x * a.exterior[i + 1].y - a.exterior[i + 1].x * a.exterior[i].y;
    for (let i = 0; i < b.exterior.length - 1; i++) areaB += b.exterior[i].x * b.exterior[i + 1].y - b.exterior[i + 1].x * b.exterior[i].y;
    return Math.abs(areaB) - Math.abs(areaA);
  });

  return groups;
}

/** d3 等值线环 → 精简后的闭合点列（末点补回首点，保持原输出契约）*/
function closedRing(ring: number[][], simplifyPx: number): Point[] {
  const out = simplifyRing(ring.map(p => ({ x: p[0], y: p[1] })), { epsilon: simplifyPx });
  if (out.length > 0) out.push({ x: out[0].x, y: out[0].y });
  return out;
}

export function getMinAreaRect(points: Point[]): Rect | null {
  if (points.length < 3) return null;

  let minArea = Infinity;
  let bestRect: Rect | null = null;

  const step = Math.max(1, Math.floor(points.length / 200));
  const sampled = points.filter((_, i) => i % step === 0);

  for (let angle = 0; angle < 90; angle++) {
    const rad = angle * Math.PI / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);

    let minX = Infinity, maxX = -Infinity;
    let minY = Infinity, maxY = -Infinity;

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

    if (area < minArea) {
      minArea = area;
      const cx_rot = (minX + maxX) / 2;
      const cy_rot = (minY + maxY) / 2;

      const cx = cx_rot * cos + cy_rot * sin;
      const cy = -cx_rot * sin + cy_rot * cos;

      bestRect = {
        cx, cy, width: w, height: h, angle
      };
    }
  }
  return bestRect;
}
