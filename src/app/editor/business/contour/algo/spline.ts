export interface Point { x: number; y: number; }


// 默认平滑次数统一为 2（与 ImageProcessor 的 DEFAULT_SMOOTHING_ITERATIONS 同口径）：
// 原来这里默认 20、下层默认 3 —— 任何"忘了传参"的调用点都会跑成 20 次平滑（轮廓被磨圆），
// 与界面显示的 2 严重不符。默认值必须和页面口径一致，漏传也不会跑飞。
//
// 【2026-11-08 偏离说明（用户选 B）】新增末位参数 cornerDeg，默认 **30** ——
//   源项目把"转角大于多少度就算角点、角点不参与平滑"写死成 30。
//   实测等值线沿像素边界走时，提取出的轮廓**每个点**转角都 > 30°（178/178 = 100%），
//   于是全部被当角点跳过 → smoothingIterations 对提取结果完全不起作用。
//   把阈值接出来才能真的调平滑：调高（如 160°）→ 只有几乎折返的点才算角点 → 平滑生效。
//   默认 30 与源项目逐值等价（由 assert-contour-params.mjs 证明）。
export function smoothContourGlobal(
  contour: Point[],
  smoothingIterations: number = 2,
  cornerDeg: number = DEFAULT_CORNER_DEG,
): Point[] {
  return smoothContourPreserveCorners(contour, smoothingIterations, cornerDeg);
}

/** 角点判定阈值（源项目硬编码原文值） */
export const DEFAULT_CORNER_DEG = 30;

function smoothContourPreserveCorners(
  contour: Point[],
  smoothingIterations: number = 2,
  cornerDeg: number = DEFAULT_CORNER_DEG,
): Point[] {
  if (contour.length < 3) return contour;

  let newContour = contour.map(p => ({x: p.x, y: p.y}));

  for (let iter = 0; iter < smoothingIterations; iter++) {
    const isCorner = new Array(newContour.length).fill(false);
    for (let i = 0; i < newContour.length; i++) {
      const prev = newContour[(i - 1 + newContour.length) % newContour.length];
      const curr = newContour[i];
      const next = newContour[(i + 1) % newContour.length];

      const v1x = curr.x - prev.x;
      const v1y = curr.y - prev.y;
      const v2x = next.x - curr.x;
      const v2y = next.y - curr.y;

      const len1 = Math.hypot(v1x, v1y);
      const len2 = Math.hypot(v2x, v2y);

      if (len1 < 0.001 || len2 < 0.001) {
        isCorner[i] = true;
        continue;
      }

      const dot = v1x * v2x + v1y * v2y;
      const cosAngle = dot / (len1 * len2);
      const angle = Math.acos(Math.max(-1, Math.min(1, cosAngle)));
      const angleDeg = angle * 180 / Math.PI;

      // 转角超过 cornerDeg → 判为"角点"，不参与平滑（阈值可接出来调，见文件头）
      if (angleDeg > cornerDeg) {
        isCorner[i] = true;
      }
    }

    const temp = newContour.map(p => ({x: p.x, y: p.y}));
    for (let i = 0; i < newContour.length; i++) {
      if (isCorner[i]) continue;

      let sumX = newContour[i].x;
      let sumY = newContour[i].y;
      let count = 1;

      for (const offset of [-2, -1, 1, 2]) {
        const idx = (i + offset + newContour.length) % newContour.length;
        if (!isCorner[idx]) {
          sumX += newContour[idx].x;
          sumY += newContour[idx].y;
          count++;
        }
      }

      temp[i].x = sumX / count;
      temp[i].y = sumY / count;
    }
    newContour = temp;
  }

  return newContour;
}


