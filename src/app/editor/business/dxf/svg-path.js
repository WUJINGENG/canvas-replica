// svgPath.js — 轮廓 → SVG 真实路径（纯函数，无 DOM/React 依赖，可直接被 Node 测试）
//
// 为什么用 `<path d="M…L…Z">` 而不是 `<polygon points="x,y …">`：
//   · path 是矢量路径对象，描边接缝（linejoin/linecap）有明确定义；polygon 在"点非常密"的
//     轮廓（DXF 原始点，单个裁片常有几百到上千点）上会在接缝处叠粗、发毛。
//   · 路径字符串省掉每个点的逗号，体积也小一点。
//
// 坐标系统：DXF 的 y 轴向上，SVG 的 y 轴向下 → 这里统一取反（-y）。

const num = (n) => Math.round(n * 100) / 100;

/**
 * 轮廓点数组 → 闭合路径字符串（`M x y L x y … Z`），y 轴已翻转
 * @param {Array<[number, number]>} points
 * @param {(x:number,y:number)=>[number,number]} [tf] 额外坐标变换（缩略图缩放/平移用）
 */
export function toPathAttr(points, tf) {
  if (!points || points.length < 2) return '';
  const at = tf || ((x, y) => [x, -y]);
  const [x0, y0] = at(points[0][0], points[0][1]);
  let d = `M${num(x0)} ${num(y0)}`;
  for (let i = 1; i < points.length; i++) {
    const [x, y] = at(points[i][0], points[i][1]);
    d += `L${num(x)} ${num(y)}`;
  }
  return `${d}Z`;
}

/**
 * 缩略图路径：把裁片（含内孔）等比缩放进 box×box 的方框，四周留 pad，居中。
 * 文字已取消，所以不再预留底部"片名文字带"，轮廓可以铺满整格。
 * @returns {{ outline: string, holes: string[] } | null}
 */
export function thumbGeometry(part, { box = 96, pad = 5 } = {}) {
  const b = part?.bbox;
  if (!b || !(b.w > 0) || !(b.h > 0)) return null;
  const k = Math.min((box - pad * 2) / b.w, (box - pad * 2) / b.h);
  const ox = box / 2 - ((b.minX + b.maxX) / 2) * k;
  const oy = box / 2 + ((b.minY + b.maxY) / 2) * k;   // 居中（y 翻转由 toPathAttr 做）
  const tf = (x, y) => [x * k + ox, -(y * k) + oy];
  return {
    outline: toPathAttr(part.points, tf),
    holes: (part.holes || []).map((h) => toPathAttr(h.points, tf)),
  };
}
