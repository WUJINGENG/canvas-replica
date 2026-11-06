// subPartRules.js — 核对面板字段自动补全（根据"子部件名称"补 包板 / 等份 / 拆分）
// 列结构（12 列标准，与 AUTO_FILL_HEADERS 一致）：
//   0 类别 1 名称 2 子部件名称 3 尺寸 4 数量 5 包板 6 等份 7 备注 8 利用率 9 单价 10 拆分 11 工艺
// 规则（2026-09-23 改口径：**只补空、不清空**。老版是无条件覆盖，会把识别自己产出的
//   「拆分」（如 1对=2件 / 左1+右1 / 右双+左双=1对）抹掉 —— 用户实测整批拆分列全空）：
// 1) 关键字含"扶手 / 手 / 扶" → 包板空则填 G；拆分空则填"左手,右手"
// 2) 含"面 / 前 / 后 / 底 / 上 / 下" → 等份空则填 1（包板、拆分不动）
// 3) 其他所有类别 → 包板空则填 G（等份、拆分不动）

// 按表头关键词定位列索引（找不到返回 -1）
const findCol = (headers, aliases) => {
  if (!Array.isArray(headers)) return -1;
  return headers.findIndex((h) => {
    const hs = String(h || '');
    return aliases.some((a) => hs.includes(a));
  });
};

// 列索引：优先按表头定位，找不到回退标准 12 列索引（核对面板 headers 恒为 AUTO_FILL_HEADERS）
const pick = (headers, aliases, fallback) => {
  const idx = findCol(headers, aliases);
  return idx >= 0 ? idx : fallback;
};

// 主函数：row 为 12 列数组，headers 为表头数组（按名定位列，找不到回退标准索引）
export const applySubPartRules = (row, headers) => {
  if (!Array.isArray(row) || row.length === 0) return row;

  const SUB = pick(headers, ['子部件', 'Sub-part', 'Sub-part Name'], 2);
  const NAME = pick(headers, ['名称', 'Name'], 1);
  const BOARD = pick(headers, ['包板', 'Board'], 5);
  const EQUAL = pick(headers, ['等份', '等分', 'Portions', 'Equal'], 6);
  const SPLIT = pick(headers, ['拆分', 'Split'], 10);
  const PROC = pick(headers, ['工艺', 'Process'], 11);   // ★ 拆分映射的**只读**来源（不改写、不清空）

  // 判断关键字：优先子部件列；子部件为空时用名称列兜底（保证 AI 漏填子部件也能补）
  const sub = String(row[SUB] || '').trim();
  const name = String(row[NAME] || '').trim();
  const kw = sub || name;

  const out = [...row];

  const fillIfEmpty = (idx, value) => {
    if (idx >= 0 && idx < out.length && !String(out[idx] ?? '').trim()) out[idx] = value;
  };

  // ★★ 2026-10-02 拆分：**唯一来源就在这一段**（用户口径："扶手就用原来规则；除扶手以外的拆分
  //   就用映射规则；不管模型在工艺里面提取到什么信息都不管"）。
  //   ① 扶手（子部件名 / 名称含 手·扶）→ 原规则「左手,右手」，**只补空**（原样保留，不改口径）
  //   ② 其它 → **映射规则**扫【工艺列】的方向词；**只在该列为空时才填**（口径 B：绝不覆盖历史值）
  //   ⚠ 工艺列**只读** —— 段末不做任何回写。
  const isArmrest = /[手扶]/.test(kw);
  if (SPLIT >= 0) {
    if (isArmrest) {
      if (!String(out[SPLIT] ?? '').trim()) out[SPLIT] = '左手,右手';
    } else {
      // ★ 2026-10-02 口径修正（用户："不能覆盖历史值，只填空值"）：
      //   **已有值一个字都不动** —— 只在该列为空时才用映射结果填。
      //   （上一版是"映射到就覆盖"，会盖掉历史/手工值；同时也不再对已有值做分隔符归一 ——
      //     那同样是在改写历史数据。`normalizeSplitValue` 作为纯函数保留备用：将来若要"存量归一"，
      //     那应是一次性脚本的显式动作，而不是每次套规则时顺手改数据。）
      const mapped = splitWordsFromProcess(out[PROC]);
      if (mapped.length && !String(out[SPLIT] ?? '').trim()) out[SPLIT] = mapped.join(',');
    }
  }

  // 没有子部件/名称 → 包板/等份规则跳过（但上面的拆分映射已经做过）
  if (!kw) return out;

  // 1) 扶手 / 手 / 扶 → 包板空则 G（拆分已在上面按原规则处理）
  if (isArmrest) {
    fillIfEmpty(BOARD, 'G');
    return out;
  }

  // 2) 面 / 前 / 后 / 底 / 上 / 下（板材类）→ 等份空则 1（包板 / 拆分一律不动）
  if (/面|前|后|底|上|下/.test(kw)) {
    fillIfEmpty(EQUAL, '1');
    return out;
  }

  // 3) 其他所有类别 → 包板空则 G（等份 / 拆分一律不动）
  fillIfEmpty(BOARD, 'G');
  return out;
};

// ============================================================================
// 拆分：从【工艺列】映射（2026-10-02，用户口径）
//
// 用户原话："拆分就是由计算来的，比如左单：1件、右单：2件，那拆分就是左单，右单。
//   这种信息就归于拆分，不归于工艺了…… 扶手就用原来规则，不管模型在工艺里面提取到什么信息都不管，
//   除扶手以外的拆分就用映射规则。"
//
// 口径（已与用户确认）：
//   · 只**读**工艺列，绝不改写/清空它（信息不丢，可回溯）；
//   · 只取**方向词**（左单/右双…），**件数/对数一律丢弃**（数量由「数量」列管）；
//   · 词表含：左/中/右 + 单/双/三/电、无扶(手)(单/双/三)、床头、床边、全套；
//   · 输出**半角逗号**连接、排序 左→中→右→无扶→床头/床边/全套、去重；
//   · 已有值只是**归一分隔符**（全角逗号/顿号/加号 → 半角），不猜内容。
// 词表来源不是猜的：由 1065 行真实数据（用料表 + 识别结果）统计得到 —— 真实出现过的写法见提交说明。
// ============================================================================

/** 词表：真实数据里出现过的拆分写法（顺序 = 匹配顺序） */
const SPLIT_PATTERNS = [
  /(?:左|中|右)(?:单|双|三|电)/g,   // 左单 / 右双 / 中单 / 左电（电动位）
  /无扶(?:手)?(?:单|双|三)?/g,      // 无扶单 / 无扶手 / 无扶
  /床头|床边|全套/g,                // 整组类
];
/** 输出排序权重：左 → 中 → 右 → 无扶 → 床头/床边/全套 */
const splitRank = (w) => {
  const c = String(w || '')[0];
  if (c === '左') return 0;
  if (c === '中') return 1;
  if (c === '右') return 2;
  if (c === '无') return 3;
  return 4;
};

/**
 * 工艺文本 → 拆分词数组（纯函数，可 Node 直跑断言）。
 * 只抽方向词，丢掉件数/对数/规格/工艺词。
 */
export const splitWordsFromProcess = (text) => {
  const s = String(text || '');
  if (!s) return [];
  const seen = new Set();
  const out = [];
  for (const re of SPLIT_PATTERNS) {
    for (const m of s.matchAll(re)) {
      const w = String(m[0] || '').trim();
      if (!w || seen.has(w)) continue;
      seen.add(w);
      out.push(w);
    }
  }
  out.sort((a, b) => splitRank(a) - splitRank(b));
  return out;
};

/** 已有拆分值 → 分隔符归一（全角逗号/顿号/加号 → 半角逗号），内容不猜、不改词 */
export const normalizeSplitValue = (v) => String(v || '')
  .replace(/[，、+]/g, ',')
  .split(',')
  .map((x) => x.trim())
  .filter(Boolean)
  .join(',');
