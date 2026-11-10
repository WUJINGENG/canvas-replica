/**
 * transformSpec.ts —— 规格的切分 / 排序 / 展开 / 删除（**纯函数，逐字移植**）
 *
 * 来源：CostPro-AI/src/labor-test/costingTransform.js L53-156、L455-469
 *
 * 为什么单独成文件：
 *   源项目把"规格规则"同时用在 **主表拆分字段** 与 **预览页 productSpec** 两处，
 *   早期两边各写一套（一个精确、一个模糊）→ 出现"核算表改了、预览页没变"。
 *   后来收敛成同一套函数（源文件 L68-71 原话）。我们照这个边界：**规格规则只在这里**，
 *   变换算法与 UI 都调它。
 *
 * 下标一律走 COL（reviewRows.ts 的唯一列定义），不写字面量。
 */
import { COL } from "../reviewRows";

/* ══════ 小工具（源文件 L22-30）══════ */

/** 去首尾空白（源文件 trim）*/
export const trim = (s: unknown): string => String(s == null ? "" : s).trim();

/** 两位小数（源文件 round2）*/
export const round2 = (n: number): number => Math.round(n * 100) / 100;

/**
 * 基准长标记写入端：`新长#原长`（源文件 L30 joinLenBase）。
 * base > 0 才写标记 —— 未变换的行不写，引擎据此知道"没有基准长"（比例恒为 1）。
 */
export const joinLenBase = (len: number, base: number): string =>
    Number(base) > 0 ? `${len}#${base}` : String(len);

/**
 * 规格分隔符（源文件 L56 原文）：源表拆分字段与 productSpec 共用。
 * 四种写法在源数据里都出现过：`左单，右双` / `左单+右双` / `左单、右双`。
 */
export const SPEC_SPLIT_RE = /\s*[+、,，]\s*/;

/* ══════ 切分 ══════ */

/**
 * 拆分字段 → 规格数组（源文件 L61-66）。
 *
 * ⚠ **不去重**：`中单，中单` 表示两个中单组件。去重会让组件数 2→1，
 *   而「每组件需求量 = 数量 ÷ 组件数」→ 需求量直接翻倍。
 */
export function splitSpecs(splitField: unknown): string[] {
    return String(splitField == null ? "" : splitField)
        .split(SPEC_SPLIT_RE)
        .map((s) => s.replace(/\s+/g, "")) // 去内部空格：`左 单` → `左单`
        .filter(Boolean);
}

/* ══════ 排序（左 → 中 → 右）══════ */

/** 规格位次：含左→0 / 含中→1 / 含右→2 / 其他→-1（源文件 L77）*/
const specRank = (s: string): number => (/左/.test(s) ? 0 : /中/.test(s) ? 1 : /右/.test(s) ? 2 : -1);
/** 供"中居中"布局用：中已被排除，其余按 左0 / 右2 / 无关键字3 */
const rankNoMid = (s: string): number => (/左/.test(s) ? 0 : /右/.test(s) ? 2 : 3);

/**
 * 无关键字项原位重排（源文件 L81-91）：**只交换含左/右项**之间的顺序，其余项下标不动。
 * 稳定排序保证同方向项保持原相对顺序。
 */
function sortLeftRight(list: readonly string[]): string[] {
    const slots: number[] = [];
    const keyed: string[] = [];
    list.forEach((s, i) => {
        if (rankNoMid(s) <= 2) { slots.push(i); keyed.push(s); }
    });
    if (keyed.length < 2) return list.slice();
    const sorted = keyed.slice().sort((a, b) => rankNoMid(a) - rankNoMid(b));
    const out = list.slice();
    slots.forEach((pos, i) => { out[pos] = sorted[i]; });
    return out;
}

/**
 * 左→中→右排序（源文件 L93-105）。
 *   · 列表里有「中」→ 中块强制落到正中下标 `floor(others/2)`；其余项保持原相对顺序
 *   · 没有「中」   → 只交换含左/右项，无关键字项（大座/贵妃位/床头…）原位不动
 */
export function sortSpecs(list: readonly string[] | null | undefined): string[] {
    const src = Array.isArray(list) ? list : [];
    if (src.length < 2) return src.slice();
    const mids = src.filter((s) => specRank(s) === 1);
    if (mids.length) {
        const others = sortLeftRight(src.filter((s) => specRank(s) !== 1));
        const p = Math.floor(others.length / 2);
        return [...others.slice(0, p), ...mids, ...others.slice(p)];
    }
    return sortLeftRight(src);
}

/* ══════ ×N 展开 ══════ */

/** expandSpecList 的返回（源文件 L107-114 的契约）*/
export type ExpandResult = {
    list: string[];
    /** 列表里没有这个规格 → **必须提示，不能静默** */
    matched: boolean;
    /** 展开前后没变化（factor=1）→ 不该再改数量/尺寸 */
    changed: boolean;
};

/**
 * ×N 展开（源文件 L115-138）。
 *
 * 配对规则（源注释 L111-114 原文）：
 *   · 含「左/右」且 factor=2 → **生成左右对**（右双 → 左双；左单 → 右单），**左在前**
 *     ⚠ 旧实现只在"列表里已有的项"里找配对 → 源表没有左双时永远造不出 `左双`
 *   · 其余（不含左右 / factor>2）→ 重复 factor 次
 *   · overrideSpecs（弹层手输）→ **项数说了算**，优先于 factor 的自动预填
 */
export function expandSpecList(
    list: readonly string[] | null | undefined,
    spec: string,
    factor: number,
    overrideSpecs?: readonly string[] | null,
): ExpandResult {
    const src = Array.isArray(list) ? list.slice() : [];
    const idx = src.indexOf(spec); // 归一化精确匹配：主表与预览页同一口径
    if (idx < 0) return { list: src, matched: false, changed: false };

    const before = src.join("\u0001");
    const f = Number.isFinite(Number(factor)) && Number(factor) > 1 ? Math.floor(Number(factor)) : 1;

    let insertion: string[];
    if (Array.isArray(overrideSpecs) && overrideSpecs.length) {
        insertion = overrideSpecs.slice();
    } else if (f <= 1) {
        insertion = [spec];
    } else if (/左|右/.test(spec)) {
        const partner = /左/.test(spec) ? spec.replace("左", "右") : spec.replace("右", "左");
        insertion = f === 2
            ? (/左/.test(spec) ? [spec, partner] : [partner, spec]) // 左在前
            : Array(f).fill(spec);
    } else {
        insertion = Array(f).fill(spec); // 中单/大座 等：重复 factor 次
    }

    const rest = src.filter((_, i) => i !== idx);
    const merged = [...rest.slice(0, idx), ...insertion, ...rest.slice(idx)];
    const next = sortSpecs(merged);
    return { list: next, matched: true, changed: next.join("\u0001") !== before };
}

/* ══════ 删规格 ══════ */

/** removeSpecFrom 的返回（源文件 L141-145）*/
export type RemoveResult = { list: string[]; matched: boolean };

/**
 * 删规格（源文件 L141-145）：去掉该规格（**重复项全删** = 这类组件整批不要），并保持左中右顺序。
 * matched=false → 规格不存在，规格/尺寸都不动（UI 层负责提示）。
 */
export function removeSpecFrom(list: readonly string[] | null | undefined, spec: string): RemoveResult {
    const src = Array.isArray(list) ? list : [];
    const next = src.filter((s) => s !== spec);
    return { list: sortSpecs(next), matched: next.length !== src.length };
}

/* ══════ 段长预填 ══════ */

/**
 * 段长预填值（源文件 L150-156）：当前总长 ÷ 当前规格数（均分）。
 * 源数据里没有"每段多长"，所以这只能是**建议值**，由用户确认或改。
 * 取不到尺寸中的数字 → 返回空串（UI 提示手填）。
 */
export function estimateSegmentLength(productSize: unknown, specCount: number): number | "" {
    const m = String(productSize || "").match(/(\d+(?:\.\d+)?)/);
    if (!m) return "";
    const total = parseFloat(m[1]);
    const n = Number(specCount) > 0 ? Number(specCount) : 1;
    return round2(total / n);
}

/* ══════ 规格标识（米数）══════ */

/**
 * 规格标识命名（源文件 L455-469）：产品尺寸首位自动换算米数，座型保留。
 *   `316*104*87` + `左单+右单` → `3.16米(左单+右单)`
 *   ⚠ 不要求数字在开头（`W316*D104`、`长3160mm` 也要能算）
 */
export function buildSpecLabel(productSize: unknown, productSpec: unknown): string {
    const sizeText = String(productSize || "").trim();
    const specText = String(productSpec || "").trim();
    let meters = "";
    const mm = sizeText.match(/([0-9]+(?:[.][0-9]+)?)/);
    if (mm) {
        const n = parseFloat(mm[0]);
        const val = n >= 100 ? n / 100 : n; // 316cm → 3.16米；已是米数（3.2）原样
        meters = `${Math.round(val * 100) / 100}米`;
    }
    if (!meters) return specText;
    return specText && specText !== "全套" ? `${meters}(${specText})` : meters;
}

/* ══════ 评审区规格 ↔ 源表拆分字段（同一套切分）══════ */

/** 评审区 productSpec → 数组（源文件 L399-401；与拆分字段同一套规则）*/
export const parseReviewSpecs = (productSpec: unknown): string[] => splitSpecs(productSpec);

/* ══════ 供 UI 用的列下标别名（避免 UI 里写魔法数字）══════ */
export const SPEC_COL = {
    /** 拆分字段（规格列表所在列）*/
    split: COL.split,
    /** 尺寸 */
    size: COL.size,
    /** 数量 */
    qty: COL.qty,
    /** 包板 */
    board: COL.board,
    /** 等份 */
    portions: COL.portions,
    /** 利用率 */
    utilization: COL.utilization,
    /** 单价 */
    unitPrice: COL.unitPrice,
    /** 类别 */
    category: COL.category,
    /** 名称 */
    name: COL.name,
    /** 子部件名称 */
    subPart: COL.subPart,
} as const;
