// parts.js — 把 DXF 变成「面板一行一个裁片」的数据（纯函数，无 DOM，可在 Node 里跑）
//
// 数据来源是 vendor/dxf2svg.js 的 convertParts()：
//   闭合轮廓（每个裁片的外形/内孔都是一个轮廓，坐标已归一到 mm）+ 文字（已按"点在轮廓内/最近轮廓"归属）
//
// 实测结论（用真实 DXF 验证过）：
//   · 面布.dxf → 80 轮廓 / 79 文字全部正确归属，片名形如「座包面布一对」「座垫面布一件」
//   · 9厘.dxf、仿皮.dxf、无纺布.dxf、HC261皮版.dxf → 0 条文字（这类文件靠文件名预填，见 utils/nameCategory.js）
//   · 文字里含 MM 的是材料标记（Deepnest 的 part.material 语义），其余才是片名
//   · 少量 DXF 的文字是尺寸标注/编号（真皮.dxf 出现过「42.5x40.0」「11」），要过滤掉，不能当片名

import { convertParts } from './dxf-parser.js';
import { formatSizeCm, areaM2 } from './units.js';
// 几何**内容身份**（原项目 pieceId.js，原样搬入）：给每片按几何算 12 位短哈希，
// 顺序怎么变都不影响同一片的身份 —— 下游节点靠它认"是不是同一片"。
import { assignPieceIds } from './piece-id.js';

/**
 * 解析器版本（P3，2026-10-19）。
 * 作用：写在页的 vector 记录里，用来判断"这份裁片快照是用哪版解析器算的"。
 * 规则：**只要解析口径变了（面积算法/轮廓合并/过滤阈值/命名规则）就必须 +1** ——
 *   否则复解析得到不同结果时，无法区分"图纸变了"还是"解析器变了"。
 * 这不是装饰：它是 P4"按内容身份合并"时判断是否需要提醒用户的依据。
 */
export const PARSER_VERSION = 'dxf-1';
import { detectFromFileName } from './name-category.js';
import { buildContainment } from './geometry.js';

// 纯编号（如 "11"）与纯尺寸标注（如 "42.5x40.0"）—— 不是片名，过滤掉
const RE_ONLY_NUMBER = /^\d+(\.\d+)?$/;
const RE_DIM_ANNOTATION = /^\d+(\.\d+)?\s*[x×*]\s*\d+(\.\d+)?$/i;
// ★ 2026-10-13：ET 裁片信息卡的**字段名** —— 不是片名，过滤掉。
//   实测（1653裁皮.dxf / 面布.dxf / SG004仿皮.dxf）：每个裁片旁边画一张信息卡，
//   散成好几条 MTEXT：「Style」「Piece」「Size:」「Sample」「Area:」「Annotation:」「Material:」……
//   这些是**标签**（值在另一条 / 另一列），落进"片名"列只会变成一行噪音。
//   口径：整条就是"单词(+冒号)"、或者以冒号结尾 → 判为标签，不当片名。
const RE_FIELD_LABEL = /^[A-Za-z][A-Za-z0-9 .]*:?$/;
// 面积/数量的值（"0.2817 sq.m"、"7"）—— 同上，不是片名
const RE_AREA_VALUE = /^\d+(\.\d+)?\s*(sq\.?\s*m|m2|m²)$/i;
// 纯数量词（"1对" / "5件"）和括号里的尺寸（"(320CM)"）—— 不是片名
const RE_QTY_ONLY = /^\d+\s*[对件块套张条根个]$/;
const RE_PAREN_ONLY = /^\(.*\)$/;
// 材质清单（"真皮+无纺布+2400克喷棉"）—— 是材质不是片名
const RE_MATERIAL_LIST = /^[^，,]*[+＋][^，,]*$/;
// 本项目自己生成的占位名（"轮廓 1" / "未命名裁片"）—— 不是从图纸读到的片名
const RE_PLACEHOLDER = /^(轮廓|未命名裁片)\s*\d*$/;

/** 判"这条文字不可能是片名"（标签 / 数字 / 尺寸 / 数量 / 材质清单 / 占位名） */
function isNotPieceName(s) {
  return RE_FIELD_LABEL.test(s) || RE_ONLY_NUMBER.test(s) || RE_DIM_ANNOTATION.test(s)
    || RE_AREA_VALUE.test(s) || RE_QTY_ONLY.test(s) || RE_PAREN_ONLY.test(s)
    || RE_MATERIAL_LIST.test(s) || RE_PLACEHOLDER.test(s);
}

/**
 * 清洗一条 ET 裁片文字 → 纯片名。
 *
 * 【为什么要清洗】实测 ET 的长片名里混着**前缀、数量和材质/工艺**，例如：
 *   `P PHC261 P坐包面前：3件 P无纺布 P P车1层1000#无丝棉`
 *     ↑型号前缀        ↑要的   ↑数量  ↑材质与工艺（不要）
 *   `HC261 P屏侧 P1CM`、`并包下中真皮37*40.5`
 * 逐条砍掉：MTEXT 格式码 → 型号+P 前缀 → 冒号之后 → "N件/对"及其后。
 * ⚠ 只砍**明确**的模式；砍不动的原样返回（宁可留一点脏，也不能把片名砍残）。
 */
function cleanPieceName(raw) {
  let t = String(raw || '')
    .replace(/\\[A-Za-z][^;]*;/g, ' ')     // MTEXT 格式码 \fxxx|b0|i0|c134|p2;
    .replace(/\s+/g, ' ')
    .trim();
  t = t.replace(/^[A-Za-z0-9\-.]+ +[Pp] */, '');   // 型号前缀：PHC261 P / KS-1292 P
  t = t.replace(/[:：].*$/, '');                    // 冒号后是数量/材质/工艺
  const segs = t.split(' ');
  const q = segs.findIndex((x) => /^\d+\s*[对件块套张条根个]$/.test(x));
  if (q > 0) t = segs.slice(0, q).join(' ');         // "3件"及其后全砍
  return t.replace(/^\s*[Pp]\s+/, '').replace(/[:：]\s*$/, '').trim();
}

/**
 * 从一个裁片分到的所有文字里，挑出**片名**与**位置标注**。
 *
 * ===== 口径（2026-10-13 用户确认，依据真实文件实测定下）=====
 * ET 的裁片信息卡是**一条一条带字段名的文字**，实测（1653裁皮.dxf）长这样：
 *
 *     Style Name: 1653裁皮          ← 款式（不用）
 *     Piece Name: @下屏包中真皮       ← ★ 子部件名称（要的就是这个）
 *     Annotation: 左单位*1块反面      ← ★ 工艺列（位置/朝向标注）
 *     Size: 基码                     ← 码数（不用）
 *     Sample Size → Quantity: 1 → Area: 0.2817 sq.m   ← 都不用
 *
 * 【为什么不再用"猜哪条像片名"】
 *   上一版是"卡片里唯一一条非标签文字 = 片名"，但**字段名其实一直都在**：
 *   `Piece Name:` / `Annotation:` 就是权威来源。按字段名取，既准确又不用猜，
 *   而且能**同时**拿到两样（片名 + 位置标注）—— 猜的做法只能拿一条。
 *   ⚠ 这依赖 parsePairs 的"按行解析"（2026-10-13 修）：值里的空格必须保留，
 *     否则 `Piece Name: @下屏包中真皮` 会被切成 `"Piece"` 就把整条丢了。
 *
 * 【取不到字段名时】退回上一版的"非噪声候选"启发式（老文件/别家软件导出的 DXF 可能没有字段名），
 *   保证不会因为改口径而让原本能出片名的文件变成空。
 *
 * @param {Array<{text:string,height:number,y:number}>} texts 该裁片分到的文字
 * @returns {{ name: string, annotation: string, materials: string[] }}
 *          name = 子部件名称；annotation = 位置标注（→ 工艺列）；materials = 材料标记（含 MM 的）
 */
function pickNameAndMaterials(texts) {
  const list = Array.isArray(texts) ? texts : [];
  const materials = [];
  let pieceName = '';
  let annotation = '';
  const candidates = [];

  for (const t of list) {
    const raw = String(t?.text || '').trim();
    if (!raw) continue;
    // ① 优先按**字段名**取（权威来源）
    let m;
    if ((m = raw.match(/^Piece\s*Name\s*[:：]\s*(.+)$/i))) {
      pieceName = cleanFieldValue(m[1]);
      continue;
    }
    if ((m = raw.match(/^Annotation\s*[:：]\s*(.+)$/i))) {
      annotation = cleanFieldValue(m[1]);
      continue;
    }
    // ② 其它字段（Style/Size/Sample/Quantity/Area…）不参与片名，只留材料标记
    if (/^(Style|Size|Sample|Quantity|Area)\b/i.test(raw)) continue;
    // ③ 无字段名的老数据 → 收集候选，走下面的启发式
    const cleaned = cleanPieceName(raw);
    if (!cleaned) continue;
    if (/\d\s*MM/i.test(cleaned)) { materials.push(cleaned); continue; }   // "10MM海绵" = 材料标记
    if (isNotPieceName(cleaned)) continue;
    candidates.push({ s: cleaned, h: Number(t?.height) || 0 });
  }

  // 启发式兜底：没有 Piece Name 字段时，取字高最大/最长的候选（上一版口径）
  if (!pieceName && candidates.length) {
    const maxH = Math.max(...candidates.map((c) => c.h));
    pieceName = candidates.filter((c) => c.h === maxH).sort((a, b) => b.s.length - a.s.length)[0].s;
  }
  return { name: pieceName, annotation, materials };
}

/** 清洗字段值：去掉 MTEXT 格式码、ET 的 `@`/`l` 前缀（表示"图上有引线/编号"）、多余空白 */
function cleanFieldValue(v) {
  return String(v || '')
    .replace(/\\[A-Za-z][^;]*;/g, ' ')   // MTEXT 格式码
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[@lL]\s*/, '')            // ET 前缀：@扶手包面真皮 → 扶手包面真皮
    .trim();
}

// 说明：早期还有一个 `classifyTexts`（把该卡片的所有文字用 " / " 拼成片名）。
// 2026-10-13 被 pickNameAndMaterials 取代并删除 —— 它会把「Style / Piece / Size: / 值」这类
// 标签全部拼进片名（实测 `SG303真皮 / 头枕面:`），正是用户看到的脏数据来源。

// 轮廓按面积从大到小排序（面板默认顺序：先看大件）
const byAreaDesc = (a, b) => b.areaMm2 - a.areaMm2;

/**
 * DXF → 裁片列表
 * @param {Uint8Array|ArrayBuffer|string} input  DXF 字节或文本
 * @param {{ fileName?: string, minAreaMm2?: number }} options
 *        文件名（用于预填类别/名称）；minAreaMm2 = 最小裁片面积（mm²），滤掉连接产生的碎渣轮廓
 * @returns {{ fileName, insunits, unitScaleToMM, preset, parts, orphanTextCount, droppedCount, stats }}
 */
export function parseDxfToParts(input, { fileName = '', minAreaMm2 = 400 } = {}) {
  const geo = convertParts(input);
  const assembled = assembleParts({
    contours: geo.contours,
    texts: geo.texts,           // [{ text, x, y, height, contourIndex }]
    minAreaMm2,
  });
  return {
    fileName,
    source: 'dxf',
    insunits: geo.insunits,
    unitScaleToMM: geo.unitScaleToMM,
    preset: detectFromFileName(fileName),
    ...assembled,
  };
}

/**
 * 组装裁片（DXF 与 SVG 两条输入路径共用）
 *
 * 三件事：
 *   ① 轮廓包含树 → 只把外轮廓当裁片，内孔并入该片作为尺寸串里的「空」（见 geometry.js）
 *   ② 文字按轮廓归组 → 含 MM 的当材料标记，其余当片名，纯编号/尺寸标注忽略
 *   ③ 碎渣过滤（minAreaMm2）+ 按面积降序
 *
 * @param {{ contours: Array, texts: Array, minAreaMm2?: number }} input
 *        contours: [{ index, points, bbox }]（mm）；texts: [{ text, contourIndex, ... }]
 */
export function assembleParts({ contours, texts = [], minAreaMm2 = 400 }) {
  const textsByContour = new Map();
  let orphanTextCount = 0;
  for (const t of texts) {
    if (t.contourIndex >= 0) {
      if (!textsByContour.has(t.contourIndex)) textsByContour.set(t.contourIndex, []);
      // ⚠ 存**整条对象**（不是 t.text）：挑片名的规则要用 `height`（片名用大字写）
      textsByContour.get(t.contourIndex).push(t);
    } else {
      orphanTextCount += 1;
    }
  }

  // 轮廓包含树：区分「外轮廓」与「内孔」
  // 真实用料表里的「41*46.5空25*24」那个 25*24 就是裁片上的镂空，而 DXF/SVG 里内孔是独立闭合轮廓。
  // 不建树的话内孔会变成一个独立裁片（多算一片），所以：内孔挂到外轮廓上作为「空」。
  const { parentOf, childrenOf } = buildContainment(contours);
  // 岛（孔中岛）要提升为独立裁片：父级本身也是孔时，它其实是一块料
  const rootIndexes = contours
    .map((_, i) => i)
    .filter((i) => parentOf[i] < 0 || parentOf[parentOf[i]] >= 0);

  const parts = rootIndexes.map((i) => {
    const c = contours[i];
    const holes = (childrenOf[i] || []).map((h) => contours[h]);
    // 「空」取最大的内孔（与用料表的写法一致：一个主体尺寸 + 一个空尺寸）
    const biggestHole = holes
      .slice()
      .sort((a, b) => b.bbox.w * b.bbox.h - a.bbox.w * a.bbox.h)[0] || null;

    // 片名与材料标记：从这张卡片分到的文字里挑（规则见 pickNameAndMaterials）
    const { name: pieceName, annotation, materials } = pickNameAndMaterials(textsByContour.get(c.index));
    const wMm = c.bbox.w;
    const hMm = c.bbox.h;
    const waste = biggestHole
      ? { wMm: biggestHole.bbox.w, hMm: biggestHole.bbox.h, bbox: biggestHole.bbox, holeCount: holes.length }
      : null;

    return {
      id: c.index,                 // 轮廓序号：稳定 key（预览图/高亮/删除都用它）
      pieceName,                   // 子部件名称 ← `Piece Name:` 的值（见 pickNameAndMaterials）
      // 位置/朝向标注 ← `Annotation:` 的值（如"左单位*1块反面"）→ 面板「工艺」列。
      // 用户口径 2026-10-13：这种位置标注要落到工艺里，不要挤在子部件名称那一列。
      spec: annotation || materials.join(' / '),
      wMm,
      hMm,
      sizeCm: formatSizeCm({ wMm, hMm }, waste), // 外形，有镂空时带「空W*H」
      areaM2: areaM2(wMm, hMm),
      qty: 1,                      // 与 Deepnest 一致：默认每片 1，合并同名同尺寸时累加
      waste,                       // 最大内孔（mm）；null = 没有镂空
      holes,                       // 全部内孔轮廓（预览图要画出来）
      points: c.points,            // 外轮廓点（mm）
      bbox: c.bbox,
      areaMm2: wMm * hMm,
    };
  });

  // 滤掉碎渣轮廓：实测真皮.dxf 里会混进 1.3×1.5cm 这种连线段残留（原版只过滤 ≥10mm×10mm，不够）
  const kept = parts.filter((p) => p.areaMm2 >= minAreaMm2);
  const droppedCount = parts.length - kept.length;

  // ★ 2026-10-19（P1）：给每片挂**内容身份**（pieceId / pieceOccurrence）。
  //   为什么放在最后：身份只取决于几何本身，与解析顺序/面积排序无关 —— 先排序再发号，
  //   两次解析（哪怕遍历起点不同）得到的是同一组 id。
  //   `id`（轮廓序号 c.index）保留不动：预览图/高亮/删除还用它，属于"这一轮的内部坐标"。
  const sortedParts = assignPieceIds(kept.sort(byAreaDesc));
  return {
    parts: sortedParts,
    parserVersion: PARSER_VERSION,   // P3：谁算的这份结果（复解析对比用）
    orphanTextCount,
    droppedCount,
    stats: {
      contourCount: kept.length,
      namedCount: kept.filter((p) => p.pieceName).length,
      specCount: kept.filter((p) => p.spec).length,
      holeCount: kept.filter((p) => p.waste).length,
      rawContourCount: contours.length,
    },
  };
}

