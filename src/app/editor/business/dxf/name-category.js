// nameCategory.js — 按「文件名 / 父文件夹名」推断材料类别（图片识别 + DXF 部件共用一套规则）
//
// 为什么这么做（图片侧）：用户把图命名成「海绵 (1).jpg」或按文件夹分好（D:\成本图\海绵\1.jpg），
//   文件名/文件夹名本身就带类别语义 → 直接拿来当类别，比让大模型猜可靠得多，而且零交互。
// 为什么这么做（DXF 侧，原实现见 git 历史）：DXF 里通常没有文字实体（实测全是 0 条 TEXT），
//   类别与名称本来就只能靠文件名预填。
//
// ⚠ 类别是核算规则的硬键（configLoader 按 category 精确匹配）：
//   · 认得出就用，认不出返回空串（交给用户在面板里选）—— 绝不瞎猜；
//   · 模型自己判的类别也要过一遍 normalizeCategory 归一到闭集，认不出的由调用方标出来。


// 【新架构裁剪】原文件还有 IMAGE_CATEGORY_OPTIONS / CATEGORY_ALIASES / normalizeCategory /
// normalizeMaterialName / settleRowCategories —— 那些是「图片识别」和「后续用料表节点」用的
// 类别归一化与名称规范化逻辑。DXF 输入节点只需要 detectFromFileName（文件名→类别/名称），
// 所以整组删掉（约 100 行）。需要时从原项目 utils/nameCategory.js 恢复。

// 关键词 → 类别
// ⚠ 顺序敏感（先命中的赢），三条硬约束：
//   · 「木方族」放最前，避免被板材规则抢走；
//   · 「仿皮族」必须排在「牛皮族」之前，否则「仿牛皮」会因为含"牛皮"被判成头层牛皮；
//     ⚠ 注意「仿牛皮」里**没有**连续的"仿皮"两个字，所以这一族必须含单字 `仿`（实测踩过）；
//   · 「辅布族」必须排在「布类」之前，否则「无纺布」会被判成布类。
const CATEGORY_RULES = [
  [/木方|方木|木条|木料|落叶松/, '木方'],
  [/夹板|板材|密度板|多层板|纤维板|封板|厘|\d+(?:\.\d+)?\s*(?:mm|毫米|cm|厘米)/i, '环保板材'],
  [/海绵|海棉|泡棉|乳胶|记忆棉|棉毡|丝绵/, '海绵'],
  [/仿|人造革|超纤|西皮|生态皮|pu|pvc/i, '人造革'],
  [/真皮|头层|牛皮/, '头层牛皮'],
  [/无纺布|毛里布|网布|酷布|拉布|辅布|里布|衬布|羽绒布|喷胶棉|魔术布|粘扣|白布|内袋/, '辅布'],
  [/面布|绒布|棉麻|布/, '布类'],
];

// 取路径最后一段：完整路径或纯文件名都能吃（D:\成本图\海绵\1.jpg → 1.jpg）
const fileNameOf = (pathOrName) => String(pathOrName || '').split(/[\\/]/).pop() || '';

// 去扩展名（图片 / 裁片 / 常见图形格式）
const baseNameOf = (fileName) =>
  String(fileName || '')
    .replace(/\.(dxf|svg|plt|hpgl|nc|tap|gcode|ncg|jpg|jpeg|png|webp|bmp|gif|heic|heif|tif|tiff)$/i, '')
    .trim();

// 任意文本 → 类别（认不出返回空串，绝不瞎猜）
function categoryFromText(text) {
  const s = String(text || '');
  if (!s) return '';
  for (const [re, category] of CATEGORY_RULES) {
    if (re.test(s)) return category;
  }
  return '';
}

// 文件名 → 类别（只看文件名那一段）
function categoryFromFileName(fileName) {
  return categoryFromText(baseNameOf(fileNameOf(fileName)));
}

// 文件名 → 名称（**只给 DXF / 裁片用**：那里没有文字实体，名称只能靠文件名）
//   9厘.dxf → 9MM     12厘夹板.dxf → 12MM     夹板-1.dxf → 夹板     无纺布 2.dxf → 无纺布
// ⚠ 图片识别不要用它：图片里有名称可读，拿文件名当名称只会得到「海绵 (1)」这种垃圾。
function nameFromFileName(fileName) {
  const base = baseNameOf(fileNameOf(fileName));
  if (!base) return '';
  // 数字 + 厘 → NNMM（用户命名习惯：9厘 = 9 毫米板，与用料表里 名称=9MM/15MM 的写法一致）
  const m = base.match(/(\d+(?:\.\d+)?)\s*厘/);
  if (m) return `${m[1]}MM`;
  // 去掉尾部序号 / 副本标记：夹板-1 → 夹板、无纺布 2 → 无纺布、海绵 (1) → 海绵
  return (
    base
      .replace(/[-_\s（(]*\d+[)）]?$/, '')
      .replace(/[（(]\s*(副本|复件|copy)\s*[)）]/gi, '')
      .trim() || base
  );
}

// 【新架构裁剪】normalizeCategory / normalizeMaterialName / settleRowCategories（约 115 行）已删。
// 它们解决的是「模型识别出来的自由写法 → 核算硬键闭集」+「材料名称规范化（9厘→9MM 等）」，
// 属于**图片识别结果**和**后续用料表节点**的职责；DXF 输入节点只按文件名预填，用不到。
// 需要时从原项目 utils/nameCategory.js 恢复，口径注释也在那边。

// 一次性预填（DXF 老接口，保持签名不变）
export function detectFromFileName(fileName) {
  return {
    category: categoryFromFileName(fileName),
    name: nameFromFileName(fileName),
  };
}
