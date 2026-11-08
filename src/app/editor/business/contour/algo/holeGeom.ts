// holeGeom.ts — "手动挖空（孔）"的几何生成与换算（纯函数、无 DOM，可 Node 直跑断言）
//
// 用户场景（2026-10-06）：模板图里是挖空的，但实物照片上看不出挖空（只有个孔位标记）→
//   需要在 Contour 操作区**手动加孔**，而且尺寸要**按 mm 输**（不能靠手绘估）。
//
// 数据契约（与导出链一致，别改）：`ContourData.holes: BezierPoint[][]`，
//   孔的点与轮廓**同一画布坐标系**；导出时按轮廓 `rect` + `physicalWidth/Height` 缩放，
//   并强制顺时针输出（见 ImageProcessor 导出段的 "Reverse winding for CW"）。
//   → 所以这里只要保证"孔在画布上的大小 = 它在实物上的 mm × 比例"，导出尺寸就自然正确。
import type { BezierPointLike, RectLike } from './autoAlign';

/**
 * 轮廓的「画布像素 ÷ 物理毫米」比例（X / Y 两个方向，取自 rect 宽高对 physicalWidth/Height）。
 * ⚠ 前提：轮廓已摆正（本项目的直角对齐会**自动**执行）→ `rect.angle ≈ 0`，X/Y 比例就等于长/短边比例。
 *   若轮廓带着明显旋转，导出仍按"长边/短边"匹配缩放，这里会有一点偏差（实测场景里很少见，先接受）。
 * 退化保护：任一入参缺失/为 0 → 该方向返回 1（宁可 1:1，也不要 NaN 把轮廓搞坏）。
 */
export function pxPerMm(rect: RectLike, physW: number, physH: number) {
  const rw = Number(rect?.width) || 0;
  const rh = Number(rect?.height) || 0;
  const pw = Number(physW) || 0;
  const ph = Number(physH) || 0;
  const x = rw > 0 && pw > 0 ? rw / pw : 1;
  const y = rh > 0 && ph > 0 ? rh / ph : 1;
  return { x, y };
}

/** 矩形孔的四角（以 (cx, cy) 为中心，画布像素尺寸 wPx × hPx） */
export function rectHolePoints(cx: number, cy: number, wPx: number, hPx: number): BezierPointLike[] {
  const hw = Math.max(0.5, wPx) / 2;
  const hh = Math.max(0.5, hPx) / 2;
  return [
    { x: cx - hw, y: cy - hh, type: 'corner' },
    { x: cx + hw, y: cy - hh, type: 'corner' },
    { x: cx + hw, y: cy + hh, type: 'corner' },
    { x: cx - hw, y: cy + hh, type: 'corner' },
  ];
}

/** 圆形孔的点（以 (cx, cy) 为中心；直径 mm × 比例 = 画布直径；段数够多即可近似圆） */
export function circleHolePoints(
  cx: number,
  cy: number,
  dMm: number,
  k: { x: number; y: number },
  segments = 48
): BezierPointLike[] {
  const n = Math.max(12, Math.min(180, Math.round(segments)));
  const rx = (Math.max(0.5, dMm) * k.x) / 2;
  const ry = (Math.max(0.5, dMm) * k.y) / 2;
  const out: BezierPointLike[] = [];
  for (let i = 0; i < n; i += 1) {
    const a = (i / n) * Math.PI * 2;
    out.push({ x: cx + Math.cos(a) * rx, y: cy + Math.sin(a) * ry, type: 'corner' });
  }
  return out;
}

/** 一个孔在**物理尺寸**上的宽高（mm）—— 面板列表显示用（画布像素 ÷ 比例） */
export function holeSizeMm(points: BezierPointLike[], k: { x: number; y: number }) {
  const list = Array.isArray(points) ? points : [];
  if (list.length === 0) return { w: 0, h: 0 };
  let minX = Infinity; let maxX = -Infinity; let minY = Infinity; let maxY = -Infinity;
  for (const p of list) {
    if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  if (!Number.isFinite(minX) || !Number.isFinite(minY)) return { w: 0, h: 0 };
  const kx = Number(k?.x) > 0 ? k.x : 1;
  const ky = Number(k?.y) > 0 ? k.y : 1;
  return { w: (maxX - minX) / kx, h: (maxY - minY) / ky };
}

/** 孔的中心（画布像素）—— 拖动/显示用 */
export function holeCenter(points: BezierPointLike[]) {
  const list = Array.isArray(points) ? points : [];
  if (list.length === 0) return { x: 0, y: 0 };
  let sx = 0; let sy = 0; let n = 0;
  for (const p of list) {
    if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
    sx += p.x; sy += p.y; n += 1;
  }
  return n > 0 ? { x: sx / n, y: sy / n } : { x: 0, y: 0 };
}
