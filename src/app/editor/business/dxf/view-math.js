// viewMath.js — 大预览图的视图数学（纯函数，可测）
//
// 视图 = 固定 viewBox（自适应"整图"那一帧，单位 mm、y 已翻转）+ 像素变换 { tx, ty, z }：
//   · tx / ty —— 平移，单位就是**屏幕像素**（不再做 mm↔px 换算）
//   · z       —— 缩放倍数
// 渲染时用 CSS：transform: translate(tx px, ty px) scale(z)，transform-origin: 0 0。
//
// 为什么换成像素变换：
//   ① 之前"改 viewBox 的 x/y"这条路在用户环境里表现异常（纵向不动）——像素 translate 与其无关
//   ② 横向与纵向走**同一行代码**（都是 tx/ty 加像素），原理上不可能一个动一个不动
//   ③ 顺带修掉"缩放总是偏到画布中间"：那是 meet 留黑边导致光标位置换算错，现在直接在像素空间算

const clampZ = (z, minZ, maxZ) => Math.min(Math.max(z, minZ), maxZ);

// 自适应"整图"帧：把并集包围盒放成 viewBox（y 取负），留 4% 边
export function fitBBox(bounds) {
  const pad = Math.max(bounds.w, bounds.h) * 0.04 || 10;
  return { x: bounds.minX - pad, y: -bounds.maxY - pad, w: bounds.w + pad * 2, h: bounds.h + pad * 2 };
}

// viewBox（数据）→ 画布像素 的映射：k = 每 mm 多少像素；ox/oy = meet 居中留黑边的偏移
function frameMapping(viewBox, rect) {
  const k = Math.min(rect.width / viewBox.w, rect.height / viewBox.h) || 1;
  return {
    k,
    ox: (rect.width - viewBox.w * k) / 2,
    oy: (rect.height - viewBox.h * k) / 2,
  };
}

// 数据坐标（已翻转的 x, y）→ 未变换时在画布里的像素位置
function dataToPx(viewBox, rect, x, y) {
  const { k, ox, oy } = frameMapping(viewBox, rect);
  return { x: (x - viewBox.x) * k + ox, y: (y - viewBox.y) * k + oy };
}

export const IDENTITY = { tx: 0, ty: 0, z: 1 };

// 平移：纯像素位移（横竖同一处理）
export function panByPixels(view, dxPx, dyPx) {
  return { tx: view.tx + dxPx, ty: view.ty + dyPx, z: view.z };
}

// 以画布内某点为中心缩放（保持光标下的图点不动）
//   变换屏幕点 = 原点变换后的点 * z + t，所以 p_data = (px - tx)/z
//   新 tx' = px - p_data * z'
// 缩放范围：0.2×（整图还嫌大时缩得更远）~ 80×（用户口径：整图那一帧的 80 倍，
// 大图纸里 100mm 量级的小裁片也能看清轮廓细节）
export function zoomAtPoint(view, px, py, factor, { minZ = 0.2, maxZ = 80 } = {}) {
  const nz = clampZ(view.z * factor, minZ, maxZ);
  const ratio = nz / view.z;
  return {
    tx: px - (px - view.tx) * ratio,
    ty: py - (py - view.ty) * ratio,
    z: nz,
  };
}

// 把一个数据点移到画布中央（保持当前缩放）
export function centerOnDataPoint(view, viewBox, rect, x, y) {
  const q = dataToPx(viewBox, rect, x, y);
  return { tx: rect.width / 2 - q.x * view.z, ty: rect.height / 2 - q.y * view.z, z: view.z };
}

