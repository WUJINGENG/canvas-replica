// pieceId.js — DXF 裁片的**内容身份**（2026-10-19，P1）
//
// 为什么需要它：原来行的 `part` 引用是 `文件名#裁片序号`，而"裁片序号"是解析器按面积/顺序
// 分配的**顺序号**。解析器一升级、图纸一重导出，同一个序号就可能指到**另一片**几何上 ——
// 行内容还在、裁片却对错了（这是"复解析后莫名其妙一堆更新"的底层原因之一）。
//
// 现在给每片算一个**内容身份**：几何（包围盒/面积/轮廓点）摘要 → 短哈希。
//   · 顺序怎么变都不影响同一个片的身份；
//   · 几何真的变了（用户重画/改尺寸）→ id 变（这是**正确**语义：它确实是另一片了）；
//   · 片名/工艺文字只是标签，**不进摘要**（改名不换身份）。
//
// ⚠ 已知限制：轮廓点若带旋转/镜像，摘要会变（我们不追求旋转不变性 —— DXF 里几乎不会出现，
//   追求它反而会引入误判）。另外本模块**同步**计算（不用 crypto.subtle）：非 https / 局域网
//   环境下 crypto.subtle 不存在，而发号必须永远可用。

/** FNV-1a 64 位（十六进制字符串），取前 12 位当短 id —— 同步、无依赖、跨浏览器一致 */
const fnv1a64 = (str) => {
  let h1 = 0x811c9dc5;   // 高 32 位
  let h2 = 0x84222325;   // 低 32 位
  for (let i = 0; i < str.length; i += 1) {
    const c = str.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= (c + i) & 0xff;
    h2 = Math.imul(h2, 0x01000193) >>> 0;
  }
  return (h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0')).slice(0, 12);
};

/** 0.1mm 取整（几何误差远大于它；太小会把浮点噪声当"内容变化"） */
const r = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.round(n * 10) / 10 : 0;
};

/** 取裁片的外轮廓点（不同解析路径字段名可能不同，防御式取，取不到就退回面积/包围盒） */
const pointsOf = (part) => {
  const cands = [part?.points, part?.contour?.points, part?.outline?.points, part?.polygon];
  for (const c of cands) if (Array.isArray(c) && c.length) return c;
  return null;
};

/**
 * 裁片的内容摘要（**与顺序无关**、与片名无关）。
 * 组成：包围盒、面积、外轮廓点数、外轮廓点（按 0.1mm 取整后**排序**拼接）、内孔签名（排序）。
 */
export const geometryDigestOf = (part) => {
  const bbox = part?.bbox || {};
  const parts = [
    `b:${r(bbox.w)}x${r(bbox.h)}`,
    `a:${r(part?.areaMm2)}`,
  ];
  const pts = pointsOf(part);
  if (pts) {
    const norm = pts.map((p) => {
      const x = Array.isArray(p) ? p[0] : p?.x;
      const y = Array.isArray(p) ? p[1] : p?.y;
      return `${r(x)},${r(y)}`;
    });
    norm.sort();                       // ★ 排序 = 与顶点顺序无关（解析器换遍历起点也不影响）
    parts.push(`n:${norm.length}`);
    // 点太多时抽样（每 3 个取 1 个 + 保留首尾），避免摘要过长
    const sampled = norm.length > 600
      ? norm.filter((_, i) => i % 3 === 0 || i === 0 || i === norm.length - 1)
      : norm;
    parts.push(`p:${sampled.join(';')}`);
  } else {
    parts.push('p:none');              // 没有轮廓点 → 只靠包围盒+面积（会弱一些，但确定）
  }
  const holes = Array.isArray(part?.holes) ? part.holes : [];
  if (holes.length) {
    const holeSigs = holes.map((h) => {
      const hb = h?.bbox || {};
      const hp = pointsOf(h);
      return `${r(hb.w)}x${r(hb.h)}n${hp ? hp.length : 0}`;
    });
    holeSigs.sort();
    parts.push(`h:${holeSigs.join(',')}`);
  }
  return parts.join('|');
};

/** 裁片的内容身份（12 位十六进制）。同一份几何 → 永远同一个 id。 */
export const pieceIdOf = (part) => fnv1a64(geometryDigestOf(part));

/**
 * 生成行里的 `part` 引用 = `文件名#pieceId`。
 * 同一文件里**几何完全相同**的重复片：第 2 份起加 `#出现序号`（`文件名#abc123#2`），避免互相顶掉。
 * @param {string} fileName 文件名（不含目录）
 * @param {string} pieceId  pieceIdOf 的结果
 * @param {number} occurrence 该 pieceId 在本文件内的第几次出现（从 1 开始）
 */
export const pieceRefOf = (fileName, pieceId, occurrence = 1) => {
  const f = String(fileName || '').trim();
  const id = String(pieceId || '').trim();
  if (!id) return f;
  return occurrence > 1 ? `${f}#${id}#${occurrence}` : `${f}#${id}`;
};

/**
 * 解析行里的 `part` 引用（**兼容旧格式**）。
 * @returns {{ fileName: string, id: string, occurrence: number, legacyNumeric: boolean }}
 *   legacyNumeric=true 表示这是旧数据里的"裁片序号"（纯数字），只能按序号回退匹配。
 */
export const parsePartRef = (ref) => {
  const s = String(ref || '').trim();
  if (!s) return { fileName: '', id: '', occurrence: 1, legacyNumeric: false };
  const segs = s.split('#');
  if (segs.length === 1) return { fileName: segs[0], id: '', occurrence: 1, legacyNumeric: false };
  const fileName = segs[0];
  // 形如 文件名#id#2 → 末段是出现序号
  let occurrence = 1;
  let idPart = segs[1];
  if (segs.length >= 3) {
    const last = segs[segs.length - 1];
    if (/^\d+$/.test(last)) {
      occurrence = Math.max(1, Number(last));
      idPart = segs.slice(1, -1).join('#');
    } else {
      idPart = segs.slice(1).join('#');
    }
  }
  return {
    fileName,
    id: idPart,
    occurrence,
    legacyNumeric: /^\d+$/.test(idPart),
  };
};

/** 给一组 parts 算 pieceId 与出现序号（同一文件内重复几何时序号递增） */
export const assignPieceIds = (parts = []) => {
  const seen = new Map();
  return (Array.isArray(parts) ? parts : []).map((p) => {
    const pieceId = pieceIdOf(p);
    const n = (seen.get(pieceId) || 0) + 1;
    seen.set(pieceId, n);
    return { ...p, pieceId, pieceOccurrence: n };
  });
};

/**
 * 源文件内容摘要（P3）：用来判断"这份图纸是不是当初那份"。
 *
 * 为什么同步实现：`crypto.subtle` 只在 https/localhost 下存在，局域网 IP 打开时不存在；
 * 而"记下源文件指纹"必须永远可用（否则页上会缺一个判据，后续无法解释差异）。
 * FNV-1a 不是密码学哈希，但对"同一份文件/被替换的文件"这种判断完全够用（非对抗场景）。
 *
 * @param {ArrayBuffer|Uint8Array|string} input
 * @returns {string} 16 位十六进制
 */
export const sourceDigestOf = (input) => {
  let bytes = null;
  if (typeof input === 'string') {
    // 文本形态（DXF 是文本；SVG/PLT/NC 同理）→ 直接走字符码，避免大数组转换
    let h1 = 0x811c9dc5; let h2 = 0x84222325;
    for (let i = 0; i < input.length; i += 1) {
      const c = input.charCodeAt(i);
      h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
      h2 = Math.imul(h2 ^ ((c + i) & 0xffff), 0x01000193) >>> 0;
    }
    return (h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0'));
  }
  if (input instanceof Uint8Array) bytes = input;
  else if (input instanceof ArrayBuffer) bytes = new Uint8Array(input);
  else if (input && input.buffer instanceof ArrayBuffer) bytes = new Uint8Array(input.buffer);
  if (!bytes) return '';
  let h1 = 0x811c9dc5; let h2 = 0x84222325;
  for (let i = 0; i < bytes.length; i += 1) {
    h1 = Math.imul(h1 ^ bytes[i], 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ ((bytes[i] + i) & 0xffff), 0x01000193) >>> 0;
  }
  return (h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0'));
};
