// units.js — 单位与尺寸串（裁片测量面板 ↔ 用料表 的公共口径）
//
// 三个事实决定了这里的写法（都已用真实数据核实）：
//   1. DXF 几何是 mm（$INSUNITS=1 时才要 ×25.4，vendor/dxf2svg.js 的 unitScaleToMM 已归一）
//   2. 用料表「尺寸」列的单位是 cm —— calculatorB.js:69 用 (长*宽*数量)/10000 得 ㎡；
//      真实用料表里也是 82.5*28、41*46.5空25*24 这样的写法
//   3. 尺寸串支持「空」段（空余区域），parser.js:28 parseSize 会解析，processor.js:73 按负数量扣减
//
// 所以：面板显示 cm、写入用料表也是 cm，格式与既有数据完全一致。

// mm → cm
const mmToCm = (mm) => (Number(mm) || 0) / 10;

// 数值格式化（cm 尺寸专用，只在本文件内用，故意不导出）：最多 1 位小数，整数不带 .0
// 例：82.5 → "82.5"；28.0 → "28"；111.84 → "111.8"
// 注：utils/format.js 里另有一个同名 fmtNum（≤3 位、不四舍五入、返回 number 类型）。
//     两个"张伟"容易叫错人，所以这里改名 fmtCm 且不对外挂牌 —— 它外面本来就没有调用方。
const fmtCm = (n) => {
  const v = Math.round((Number(n) || 0) * 10) / 10;
  return String(v);
};

// 尺寸串（cm）：外形 "82.5*28"，带空余时 "41*46.5空25*24"
// 分隔符用 * —— 与真实用料表 / Deepnest 导出 / material-rules 公式里的 * 保持一致
export function formatSizeCm(size, waste) {
  const main = `${fmtCm(mmToCm(size.wMm))}*${fmtCm(mmToCm(size.hMm))}`;
  if (!waste || !waste.wMm || !waste.hMm) return main;
  return `${main}空${fmtCm(mmToCm(waste.wMm))}*${fmtCm(mmToCm(waste.hMm))}`;
}

// 面积（㎡）：用料表净用量口径（cm²/10000）
export const areaM2 = (wMm, hMm) => (mmToCm(wMm) * mmToCm(hMm)) / 10000;

