export interface Point { x: number; y: number; }


// 默认平滑次数统一为 2（与 ImageProcessor 的 DEFAULT_SMOOTHING_ITERATIONS 同口径）：
// 原来这里默认 20、下层默认 3 —— 任何"忘了传参"的调用点都会跑成 20 次平滑（轮廓被磨圆），
// 与界面显示的 2 严重不符。默认值必须和页面口径一致，漏传也不会跑飞。
export function smoothContourGlobal(contour: Point[], smoothingIterations: number = 2): Point[] {
  return smoothContourPreserveCorners(contour, smoothingIterations);
}

function smoothContourPreserveCorners(contour: Point[], smoothingIterations: number = 2): Point[] {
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

      if (angleDeg > 30) {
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


