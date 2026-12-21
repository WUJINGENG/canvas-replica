// whiteBgMatte.ts —— 「纯色底抠图」预处理：给没有 alpha 通道的普通照片（常见于生图模型
// 输出的白底图）生成一份近似透明背景，供轮廓提取链路复用。
//
// 【为什么要有这一步】（2026-12-20，用户反馈大模型生图稳定产出纯白背景）：
//   轮廓卡现有的 generateMask()（contourPipeline.ts）只读图片的 alpha 通道——alpha 全不
//   透明的照片（没有真正扣过图）整张图会被当成一块前景，提不出有效轮廓。用提示词/参数让生图
//   模型直接产出透明背景不可靠（多数模型没有这个能力，含 Agnes AI），但生图模型确实能稳定产出
//   「纯色（通常是白色）背景」的图——这是计算机视觉里最经典、最确定性的场景，不需要外部抠图
//   API 或深度学习模型，传统算法就能稳定解决。
//
// 【算法三步】（业界对「已知纯色背景」场景的标准做法）：
//   ① 泛洪填充（flood fill）从四个角往内扩散，标记「背景连通区域」——而不是对全图按颜色
//      做阈值判断。这是关键：避免物体内部本来就有白色区域（白色纽扣、白色花纹、留白笔记）被
//      误判成背景抠掉。只有跟图像边界「连通」的白色区域才算背景。
//   ② 颜色距离判据：某像素是否计入「背景」，看它与参考背景色（从四角采样得到，不假设正好是
//      (255,255,255)——有压缩噪点/轻微偏色时更稳）的欧式距离是否在容差内。
//   ③ 边缘羽化：不是硬切 0/255，而是在容差边界再给一段「过渡带」内按距离线性插值 alpha，
//      让切出来的边缘不生硬、不留白边/黑边。
//
// 【接入点】contourPipeline.ts 的 buildHandoffJob()：生成 job 前检测图片是否已有真实透明
//   通道（hasAlphaChannel），没有则调用 matteSolidBackground() 产出新的 imageElement 再往
//   下走，对 generateMask() 完全透明（它还是只读 alpha，不用改一行）。
//
// 【边界声明】这是「已知纯色背景」场景的确定性算法，不是通用抠图/语义分割——如果喂进来的是
//   普通环境照片（背景复杂、非纯色），这一步会判断不出有效背景、按兜底原样返回，不会误处理。

/** 一个像素的 RGB（不含 alpha，用于背景色参考与距离计算）。 */
type RGB = { r: number; g: number; b: number };

/** 容差 + 羽化宽度的默认值（0-255 色彩距离口径）。 */
export const DEFAULT_MATTE_TOLERANCE = 18;
export const DEFAULT_MATTE_FEATHER = 24;
// 向后兼容旧的内部命名，避免下面函数体改动过大。
const DEFAULT_TOLERANCE = DEFAULT_MATTE_TOLERANCE;
const DEFAULT_FEATHER = DEFAULT_MATTE_FEATHER;

/** 从图像四角采样，估出「背景参考色」——不假设正好是纯白，容忍压缩噪点/轻微偏色。 */
function sampleBackgroundColor(data: Uint8ClampedArray, w: number, h: number): RGB {
  const corners = [
    [0, 0],
    [w - 1, 0],
    [0, h - 1],
    [w - 1, h - 1],
  ];
  let r = 0;
  let g = 0;
  let b = 0;
  for (const [x, y] of corners) {
    const idx = (y * w + x) * 4;
    r += data[idx];
    g += data[idx + 1];
    b += data[idx + 2];
  }
  return { r: r / corners.length, g: g / corners.length, b: b / corners.length };
}

/** 两个 RGB 的欧式距离（0 ~ ~441）。 */
function colorDistance(a: RGB, idx: number, data: Uint8ClampedArray): number {
  const dr = data[idx] - a.r;
  const dg = data[idx + 1] - a.g;
  const db = data[idx + 2] - a.b;
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

/**
 * 检测图片是否已经带有「有效」透明通道（已经抠好图）。
 * 口径：采样网格点，只要有足够比例的像素 alpha 明显小于 255，就认为已经是抠好图，
 * 不需要再跑这一层——避免对已经处理过的图重复处理、以及误伤真正半透明的素材。
 */
export function hasAlphaChannel(data: Uint8ClampedArray, w: number, h: number): boolean {
  const stepX = Math.max(1, Math.floor(w / 64));
  const stepY = Math.max(1, Math.floor(h / 64));
  let sampled = 0;
  let transparentish = 0;
  for (let y = 0; y < h; y += stepY) {
    for (let x = 0; x < w; x += stepX) {
      const idx = (y * w + x) * 4;
      sampled += 1;
      if (data[idx + 3] < 250) transparentish += 1;
    }
  }
  if (sampled === 0) return false;
  // 超过 1% 的采样点有明显透明度，就认为这图本来就带 alpha，不是纯色底照片。
  return transparentish / sampled > 0.01;
}

/**
 * 纯色底抠图主函数：flood fill 定位背景连通区域 + 颜色距离判据 + 边缘羽化。
 * 输入输出都是 ImageData.data（RGBA，Uint8ClampedArray），就地改写 alpha 通道，
 * 不改 RGB（RGB 保留原值，图像内容不被破坏，只是给非背景区域以外的像素标记透明度）。
 *
 * @returns 是否成功识别出背景并完成抠图（false = 没检测到可信的纯色背景，调用方应
 *          原样使用这张图，不要强行应用结果——避免对复杂背景照片做出破坏性的误判）。
 */
export function matteSolidBackground(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  opts: { tolerance?: number; feather?: number } = {},
): boolean {
  const tolerance = opts.tolerance ?? DEFAULT_TOLERANCE;
  const feather = opts.feather ?? DEFAULT_FEATHER;
  const bg = sampleBackgroundColor(data, w, h);

  // 先做一次快速预检：四角本身要足够接近彼此（真的是「纯色」背景），否则不要误判。
  // （四角分别跟 bg 平均色比较，任一角偏离过大就说明背景不纯，直接放弃。）
  const corners = [
    [0, 0],
    [w - 1, 0],
    [0, h - 1],
    [w - 1, h - 1],
  ];
  for (const [x, y] of corners) {
    const idx = (y * w + x) * 4;
    if (colorDistance(bg, idx, data) > tolerance * 2) return false;
  }

  const size = w * h;
  // visited: 0=未访问 1=已判定是背景连通区域
  const visited = new Uint8Array(size);
  // distField: 每个「背景候选」像素到背景色的距离，用于后续羽化（未访问的位置保持 -1）
  const distField = new Float32Array(size).fill(-1);

  // BFS flood fill，种子是四条边上所有「颜色足够接近背景参考色」的像素——
  // 不止四个角，因为角点附近可能恰好有噪点，整条边做种子更稳。
  const queue: number[] = [];
  const pushSeed = (x: number, y: number) => {
    const p = y * w + x;
    if (visited[p]) return;
    const idx = p * 4;
    const d = colorDistance(bg, idx, data);
    if (d <= tolerance + feather) {
      visited[p] = 1;
      distField[p] = d;
      queue.push(p);
    }
  };
  for (let x = 0; x < w; x++) {
    pushSeed(x, 0);
    pushSeed(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    pushSeed(0, y);
    pushSeed(w - 1, y);
  }
  if (queue.length === 0) return false; // 边界上没有像素接近背景色——不是纯色底场景

  let head = 0;
  while (head < queue.length) {
    const p = queue[head];
    head += 1;
    const x = p % w;
    const y = (p / w) | 0;
    const neighbors =
      x > 0 && x < w - 1 && y > 0 && y < h - 1
        ? [p - 1, p + 1, p - w, p + w]
        : [
            x > 0 ? p - 1 : -1,
            x < w - 1 ? p + 1 : -1,
            y > 0 ? p - w : -1,
            y < h - 1 ? p + w : -1,
          ].filter((n) => n >= 0);
    for (const n of neighbors) {
      if (visited[n]) continue;
      const idx = n * 4;
      const d = colorDistance(bg, idx, data);
      if (d <= tolerance + feather) {
        visited[n] = 1;
        distField[n] = d;
        queue.push(n);
      }
    }
  }

  // 背景连通区域占比太小（远小于典型「主体居中、背景占满四周」的构图），
  // 大概率是误判（比如本身就是复杂背景的照片，边界恰好有一圈相近色），放弃处理。
  const bgRatio = queue.length / size;
  if (bgRatio < 0.05) return false;

  // 按 distField 应用 alpha：
  //   d <= tolerance        → 判定纯背景，alpha = 0（完全透明）
  //   tolerance < d <= tolerance+feather → 羽化过渡带，alpha 线性插值
  //   未被 flood fill 覆盖（非连通背景色，含物体内部的白色细节）→ 保持原 alpha（通常是前景）
  for (let p = 0; p < size; p++) {
    if (!visited[p]) continue;
    const d = distField[p];
    const idx = p * 4;
    if (d <= tolerance) {
      data[idx + 3] = 0;
    } else {
      const t = (d - tolerance) / feather; // 0..1
      data[idx + 3] = Math.round(255 * Math.min(1, Math.max(0, t)));
    }
  }
  return true;
}
