// wasteRect.js — 空余矩形（按需计算）：Deepnest 首页「空 WxH」的迁移版
//
// 语义：在裁片包围盒内，找出「不落在裁片材料上」的最大矩形区域（含内孔与缺口），
//       写进用料表尺寸串的「空」段 —— parser.js:28 会解析它，processor.js:73 按负数量扣减。
//
// 算法与 Deepnest 一致（index.html:982-1014）：把包围盒划成网格，逐格判断"该格中心是否在裁片内"，
// 再对每行做柱状图最大矩形（GeometryUtil.largestRectangleArea）。
// 与 Deepnest 的两处差异（都是为了能在浏览器里跑得动）：
//   · 网格上限从 300×300 降到 110×110（纯 JS 点测试，300 格会慢到几秒/片）
//   · 空余面积小于 minAreaCm2（默认 5 cm²，与 Deepnest 的 Min Empty Area 默认值一致）不写
//
// 注意：这是**按需**功能（面板上的按钮触发），不会在导入时自动跑。

import { GeometryUtil } from './vendor/geometryutil.js';
import { pointInPolygon } from './geometry.js';

const GRID_CAP = 110;
const MIN_AREA_CM2 = 5;

/**
 * 单片裁片的空余矩形
 * @param {{bbox:object, points:number[][]}} part
 * @param {{gridCap?:number, minAreaCm2?:number}} opts
 * @returns {{ wMm:number, hMm:number, xMm:number, yMm:number, areaCm2:number, source:'waste', holeCount:number }|null}
 */
function computeWasteRect(part, { gridCap = GRID_CAP, minAreaCm2 = MIN_AREA_CM2 } = {}) {
  const b = part.bbox;
  if (!b || !(b.w > 0) || !(b.h > 0)) return null;

  const cols = Math.max(1, Math.min(gridCap, Math.ceil(b.w)));   // 1mm 一格
  const rows = Math.max(1, Math.min(gridCap, Math.ceil(b.h)));
  const sx = b.w / cols;
  const sy = b.h / rows;

  // 逐行累积柱状图高度：格子"没料"（不在裁片内）才算空余
  const heights = new Array(cols).fill(0);
  let best = null;

  for (let r = 0; r < rows; r += 1) {
    const gy = b.minY + (r + 0.5) * sy;
    for (let c = 0; c < cols; c += 1) {
      const gx = b.minX + (c + 0.5) * sx;
      const hasMaterial = pointInPolygon([gx, gy], part.points);
      heights[c] = hasMaterial ? 0 : heights[c] + 1;
    }
    const res = GeometryUtil.largestRectangleArea(heights);
    const area = res.w * res.h; // 格数
    if (res.w > 0 && res.h > 0 && (!best || area > best.areaCells)) {
      best = { w: res.w, h: res.h, x: res.x, y: r - res.h + 1, areaCells: area };
    }
  }
  if (!best) return null;

  const wMm = best.w * sx;
  const hMm = best.h * sy;
  const areaCm2 = (wMm / 10) * (hMm / 10);
  if (areaCm2 < minAreaCm2) return null;

  return {
    wMm,
    hMm,
    xMm: b.minX + best.x * sx,
    yMm: b.minY + best.y * sy,
    areaCm2,
    source: 'waste',
    holeCount: (part.holes || []).length,
  };
}

/**
 * 批量计算（分片让出主线程，可显示进度）
 * @param {Array} parts
 * @param {{ onProgress?:(done:number,total:number)=>void, chunk?:number, gridCap?:number, minAreaCm2?:number }} opts
 * @returns {Promise<Map<number|string, object|null>>} partId → 空余矩形（null = 没有达到阈值的空余）
 */
export async function computeWasteForParts(parts, {
  onProgress, chunk = 6, gridCap = GRID_CAP, minAreaCm2 = MIN_AREA_CM2,
} = {}) {
  const out = new Map();
  const list = parts || [];
  for (let i = 0; i < list.length; i += 1) {
    out.set(list[i].id, computeWasteRect(list[i], { gridCap, minAreaCm2 }));
    if ((i + 1) % chunk === 0 || i === list.length - 1) {
      if (onProgress) onProgress(i + 1, list.length);
      // eslint-disable-next-line no-await-in-loop
      await new Promise((r) => setTimeout(r, 0)); // 让出主线程，避免界面卡死
    }
  }
  return out;
}
