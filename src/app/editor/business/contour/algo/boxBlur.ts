// boxBlur.ts — 蒙版/提轮廓链路上那段「2px 可分离盒式模糊」的**唯一实现**
//
// 为什么要单独抽出来（用户口径："整个系统比较卡" → P1 把秒级重活变轻）：
//   这段计算原来在 4 个地方各写了一遍（contourPipeline.generateMask、vision.extractContourFromMask、
//   vision.extractAllContoursFromMask、vision.extractContourGroups），每张图要跑 2~3 遍；
//   而它是 3072² 上的整幅运算，写法是 `new Array(size)`（装箱 double）**× 3** + 每像素 5 次内层循环。
//
// 做法：**只换容器，不改数学** —— 输入/中间/输出改用 Float64Array，累加顺序、边界处理
//   （按实际参与的像素个数平均）与原实现逐字保持一致 → 输出**逐位相同**。
// 实测（3072²，Node 22，Windows）：原写法 944ms → 本写法 426ms（**2.2×**），
//   逐位比对 0/9437184 像素不同。
//
// ⚠ 缓冲区是**模块级复用**的（避免每张图重新分配几十 MB、也少一层 GC 压力）：
//   返回的 Float64Array 是共享缓冲的视图，调用方必须**立刻消费**（喂给 d3-contour / 写回 ImageData），
//   不要跨调用持有，也不要在两次调用之间保存引用。
type BlurOpts = {
  /** 源数组的步长（RGBA 是 4；纯 alpha 数组是 1） */
  stride?: number;
  /** 取第几个分量（alpha 是 3；纯数组是 0） */
  offset?: number;
  /** 除数：蒙版按 0~255 原值（1），vision 那几处按 0~1（255）——与原实现一致 */
  divisor?: number;
  radius?: number;
};

let scratchTemp: Float64Array | null = null;
let scratchOut: Float64Array | null = null;
let scratchSize = 0;
const ensureScratch = (size: number) => {
  if (scratchSize < size) {
    scratchTemp = new Float64Array(size);
    scratchOut = new Float64Array(size);
    scratchSize = size;
  }
};

/**
 * 对源的某个分量做可分离盒式模糊（先横向、再纵向），返回模糊后的值（长度 w*h，复用缓冲）。
 * 与原 `new Array(size)` 版本**逐位等价**。
 */
export function boxBlurChannel(
  src: Uint8ClampedArray | Uint8Array | Float64Array | number[],
  width: number,
  height: number,
  opts: BlurOpts = {},
): Float64Array {
  const { stride = 1, offset = 0, divisor = 1, radius = 2 } = opts;
  const size = width * height;
  if (size <= 0) return new Float64Array(0);
  ensureScratch(size);
  const temp = scratchTemp as Float64Array;
  const out = scratchOut as Float64Array;

  // ① 横向：temp[y*w + x] = 平均(源 x-radius..x+radius)（边界只算实际存在的像素）
  for (let y = 0; y < height; y++) {
    const row = y * width;
    const base = row * stride + offset;
    for (let x = 0; x < width; x++) {
      let sum = 0, count = 0;
      for (let k = -radius; k <= radius; k++) {
        const nx = x + k;
        if (nx >= 0 && nx < width) {
          // 除法（不是乘 1/divisor）：与原实现 `data[i*4+3] / 255` 逐位一致
          sum += divisor === 1 ? (src[base + nx * stride] as number) : (src[base + nx * stride] as number) / divisor;
          count++;
        }
      }
      temp[row + x] = sum / count;
    }
  }

  // ② 纵向：out[y*w + x] = 平均(temp y-radius..y+radius)
  for (let x = 0; x < width; x++) {
    for (let y = 0; y < height; y++) {
      let sum = 0, count = 0;
      for (let k = -radius; k <= radius; k++) {
        const ny = y + k;
        if (ny >= 0 && ny < height) {
          sum += temp[ny * width + x];
          count++;
        }
      }
      out[y * width + x] = sum / count;
    }
  }
  return out;
}
