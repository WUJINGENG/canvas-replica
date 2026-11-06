// geometry.js — 裁片几何工具（自写，替代 Deepnest 里 213 KB 的 clipper.js）
//
// 为什么自写：查过 Deepnest 的用法——getParts() 里 clipper **只用来做「点在多边形内」判定**
// （deepnest.js:694-701 的 ClipperLib.Clipper.PointInPolygon），所有重量级用法（union/offset/simplify）
// 都在排版引擎里，而排版我们不迁。所以一个射线法函数就够了。

// 点是否在多边形内
//
// 用「绕数(winding number / nonzero 规则)」而不是奇偶交叉计数：
// ET 导出的轮廓经常同一圈被重复遍历两遍（实测 夹板-1.dxf：polygonArea 正好是 bbox 面积的 2 倍），
// 奇偶法会把这种轮廓的内部判成外部（射线穿过偶数次），进而把整块料误判成"空"。
// 绕数法对这种重复绕行不敏感，也与 CAD 的 nonzero 填充规则一致。
export function pointInPolygon(point, poly) {
  if (!Array.isArray(poly) || poly.length < 3) return false;
  const x = point[0];
  const y = point[1];
  let wn = 0;
  for (let i = 0; i < poly.length; i += 1) {
    const j = (i + 1) % poly.length;
    const xi = poly[i][0];
    const yi = poly[i][1];
    const xj = poly[j][0];
    const yj = poly[j][1];
    // 顶点/边命中：按"在内"处理（网格取样点恰好落在边界上的情况）
    if (xi === x && yi === y) return true;
    if (yi <= y) {
      if (yj > y) {
        // 向上穿越：点在该边左侧则绕数 +1
        const isLeft = (xj - xi) * (y - yi) - (x - xi) * (yj - yi);
        if (isLeft > 0) wn += 1;
      }
    } else if (yj <= y) {
      // 向下穿越：点在该边右侧则绕数 -1
      const isLeft = (xj - xi) * (y - yi) - (x - xi) * (yj - yi);
      if (isLeft < 0) wn -= 1;
    }
  }
  return wn !== 0;
}

// 点集包围盒（mm）
export function bboxOfPoints(pts) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of pts) {
    if (p[0] < minX) minX = p[0];
    if (p[0] > maxX) maxX = p[0];
    if (p[1] < minY) minY = p[1];
    if (p[1] > maxY) maxY = p[1];
  }
  return {
    minX, minY, maxX, maxY,
    w: maxX - minX, h: maxY - minY,
    cx: (minX + maxX) / 2, cy: (minY + maxY) / 2,
  };
}

const bboxContains = (outer, inner) =>
  inner.minX >= outer.minX - 0.01 && inner.maxX <= outer.maxX + 0.01
  && inner.minY >= outer.minY - 0.01 && inner.maxY <= outer.maxY + 0.01;

/**
 * 轮廓包含树：区分「外轮廓」与「内孔」
 *
 * 为什么必须做：真实用料表里的「41*46.5空25*24」——那个 25*24 就是裁片上的镂空，
 * 而 DXF 里内孔是一个独立闭合轮廓。不建树的话，内孔会变成一个独立裁片（多算一片）。
 *
 * 判定：候选父轮廓 = 包围盒能装下它、且它的某个顶点真的落在父轮廓内部；
 *       多个候选时取面积最小的那个（最贴近的直接父级）。
 *
 * @param {Array<{points:number[][], bbox:object}>} contours
 * @returns {{ roots:number[], parentOf:number[], childrenOf:Object<number,number[]> }}
 */
export function buildContainment(contours) {
  const n = contours.length;
  const parentOf = new Array(n).fill(-1);
  const areas = contours.map((c) => c.bbox.w * c.bbox.h);

  for (let i = 0; i < n; i++) {
    const inner = contours[i];
    let best = -1;
    for (let j = 0; j < n; j++) {
      if (i === j) continue;
      const outer = contours[j];
      if (areas[j] <= areas[i]) continue;                 // 父必须更大
      if (!bboxContains(outer.bbox, inner.bbox)) continue; // 包围盒先过滤（绝大多数被挡掉）
      // 用内孔的一个顶点做真实包含判定
      if (!pointInPolygon(inner.points[0], outer.points)) continue;
      if (best < 0 || areas[j] < areas[best]) best = j;
    }
    parentOf[i] = best;
  }

  const childrenOf = {};
  for (let i = 0; i < n; i++) {
    if (parentOf[i] >= 0) (childrenOf[parentOf[i]] = childrenOf[parentOf[i]] || []).push(i);
  }
  return { parentOf, childrenOf };
}
