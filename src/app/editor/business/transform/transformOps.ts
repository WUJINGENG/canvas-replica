/**
 * transformOps.ts —— 变换操作的**管理规则**（纯函数）
 *
 * 来源：CostPro-AI/src/costing-test/components/TransformPanel.jsx L67-79（面板侧规则）
 *      + L17-25（chip 文案）+ L499-515（快照名摘要）
 *      + CostingView.handleTransformAdd 的"同条件原位覆盖"语义（注释里点明，见 L69-70、L260）
 *
 * 职责（单一 owner）：
 *   · 一条操作**要不要真的加进列表**（空操作拦截）
 *   · 什么情况**去重**、什么情况**原位覆盖**、什么情况**允许累加**
 *   · chip 上显示什么文案
 *
 * 不做什么：不算账（transformModel）、不存（transformParams）、不渲染（transformNode）
 */
import type { TransformOp } from "./transformModel";
import { round2 } from "./transformSpec";

/* ══════════════════════════════════════════════════════════════════════
   去重 / 覆盖 / 累加 三档语义（源项目口径，逐条对照）

   · adjustSizeBySpec **刻意不去重** —— 点两次 −5 表示累计减 10，是支持的累加语义
     （源注释 L68 原文）
   · deleteSpec / multiplySpec **不走去重拦截** —— 它们要支持"改段长 / 改拆法"，
     同条件重复添加由上层做**原位覆盖**（不移动执行顺序）（源注释 L69-70）
   · filterPart 同部件已存在 → 不重复追加（源 L73-77 的 dup 判定只覆盖它）
   · setPrice / setUtil **不走去重** —— 同条件覆盖由上层负责（源 L260 注释）
   ══════════════════════════════════════════════════════════════════════ */

/** 同条件判定的"身份键"：同键视为同一条操作 */
export function opKey(op: TransformOp): string {
    switch (op.type) {
        case "deleteSpec": return `deleteSpec|${op.spec}`;
        case "multiplySpec": return `multiplySpec|${op.spec}`;
        case "filterPart": return `filterPart|${op.part}`;
        case "adjustSize":
        case "adjustSizeBySpec": return `adjustSize|${op.spec ?? ""}|${op.delta}`;
        case "setPrice": return `setPrice|${op.category}|${op.name ?? ""}`;
        /* 自动（排版给的）与手工的 setUtil 是两类，键必须区分 ——
           否则手工那条会被自动的当成"同键已存在"而互相覆盖 */
        case "setUtil": return `setUtil|${op.category}|${op.name ?? ""}|${op.desc ?? ""}`;
        default: return String((op as { type?: string }).type ?? "");
    }
}

/** 这类操作是否允许**累加**（同键重复添加 = 叠加效果）*/
export function isAccumulative(op: TransformOp): boolean {
    /* 只有加减尺寸是累加语义：−5 两次 = −10（源注释 L68） */
    return op.type === "adjustSize" || op.type === "adjustSizeBySpec";
}

/** 这类操作同键重复添加时是否**原位覆盖**（不移动执行顺序）*/
export function isOverwriting(op: TransformOp): boolean {
    /* 删规格 / ×N / 改价 / 改利用率：同条件再点一次 = 改参数（段长、拆法、价格、百分比）
       → 覆盖旧条目，位置不变（源注释 L69-70、L260） */
    return op.type === "deleteSpec"
        || op.type === "multiplySpec"
        || op.type === "setPrice"
        || op.type === "setUtil";
}

/** 这类操作同键已存在时**直接跳过**（不追加、不覆盖）*/
export function isBlockedWhenPresent(op: TransformOp): boolean {
    /* 只算部件：同一个部件再点一次没有新语义（源 L73-77 的 dup 判定只拦它）*/
    return op.type === "filterPart";
}

/**
 * 一条操作是否**空操作**（不该加进列表）。
 * 空操作会让整表白重算一遍，而且 chip 里会堆一串"点了没反应"的条目。
 *
 * 判定照源项目的 disabled 条件：
 *   · setPrice  → 类别空 或 价格非有限数（源 L256）
 *   · setUtil   → 类别空 或 百分比 ≤ 0（**0% 会把用量算成 0**，源 L278 注释点名要求 > 0）
 *   · 其余      → 目标为空 / 数值为 0
 */
export function isEmptyOp(op: TransformOp): boolean {
    switch (op.type) {
        case "deleteSpec": return !op.spec;
        case "multiplySpec": return !op.spec || !(Number(op.factor) > 1);
        case "filterPart": return !op.part;
        case "adjustSize":
        case "adjustSizeBySpec": return !Number(op.delta);
        case "setPrice": return !op.category || !Number.isFinite(Number(op.price));
        case "setUtil": return !op.category || !(Number(op.util) > 0);
        default: return true;
    }
}

/**
 * 把一条操作并入列表（**唯一入口**，UI 不要自己 push）。
 *
 * 规则：
 *   空操作        → 原列表不动
 *   可累加        → 直接追加（−5 两次 = 两条，执行时叠加）
 *   同键已存在时跳过 → 原列表不动
 *   可原位覆盖    → 替换同键条目（位置不变），其余不动
 *   其余          → 追加
 */
export function mergeTransformOp(list: readonly TransformOp[], op: TransformOp): TransformOp[] {
    const src = list.slice();
    if (isEmptyOp(op)) return src;

    if (isAccumulative(op)) return [...src, op];

    const key = opKey(op);
    const idx = src.findIndex((t) => opKey(t) === key);

    if (idx < 0) return [...src, op];

    if (isBlockedWhenPresent(op)) return src;

    if (isOverwriting(op)) {
        const next = src.slice();
        next[idx] = op; // 原位覆盖：不移动执行顺序
        return next;
    }
    return [...src, op];
}

/** 合并结果的类别（给界面一句反馈用，免得"点了没反应"）*/
export type MergeKind = "added" | "replaced" | "skipped" | "empty";

/**
 * 同 mergeTransformOp，额外告诉调用方发生了什么（**规则只在 mergeTransformOp 一处**，这里不重写）。
 *   index = 覆盖 / 跳过时命中的那条下标（0 基）；追加时 = 新条目下标；空操作 = -1
 */
export function mergeTransformOpWithOutcome(
    list: readonly TransformOp[],
    op: TransformOp,
): { list: TransformOp[]; kind: MergeKind; index: number } {
    const next = mergeTransformOp(list, op);
    if (isEmptyOp(op)) return { list: next, kind: "empty", index: -1 };
    if (next.length > list.length) return { list: next, kind: "added", index: next.length - 1 };
    const key = opKey(op);
    const index = list.findIndex((t) => opKey(t) === key);
    /* 覆盖成一模一样的内容 = 实际没变 → 当"跳过"报，调用方也就不必写节点 */
    const same = index >= 0 && JSON.stringify(list[index]) === JSON.stringify(op);
    return { list: next, kind: isBlockedWhenPresent(op) || same ? "skipped" : "replaced", index };
}

/** 合并结果 → 一句话（空串 = 普通追加，不用提示）*/
export function mergeNotice(kind: MergeKind, index: number, op: TransformOp): string {
    if (kind === "replaced") return `已改写第 ${index + 1} 条「${transformLabel(op)}」（同条件只保留一条，执行位置不变）`;
    if (kind === "skipped") return `第 ${index + 1} 条已经是「${transformLabel(op)}」，没有重复添加`;
    if (kind === "empty") return "参数不完整，没有添加";
    return "";
}

/** 移除第 i 条（chip 上的 ✕）*/
export function removeTransformOp(list: readonly TransformOp[], index: number): TransformOp[] {
    if (index < 0 || index >= list.length) return list.slice();
    return list.filter((_, i) => i !== index);
}

/**
 * chip 文案（源文件 L17-25 `transformLabel` 逐字照抄，只把英文换成中文同义）。
 * 源项目 chip 上是 `Delete "左单"` 这种中英混排 —— 我们界面全中文，所以换成中文标签。
 */
export function transformLabel(t: TransformOp): string {
    switch (t.type) {
        case "deleteSpec": return `删「${t.spec}」`;
        case "multiplySpec": return `「${t.spec}」×${t.factor}`;
        case "filterPart": return `只算「${t.part}」`;
        case "adjustSize":
        case "adjustSizeBySpec":
            return `尺寸 ${t.delta > 0 ? "+" : ""}${t.delta}${t.spec ? `（${t.spec}）` : ""}`;
        case "setPrice": return `价 ${t.category}${t.name ? "/" + t.name : ""} = ${t.price}`;
        case "setUtil":
            /* 三段身份都显示（用户 2026-11-12：必须按 类别+名称+描述，胶囊要说清是哪桶）*/
            return `利用率 ${t.category}${t.name ? " / " + t.name : ""}${t.desc ? " / " + t.desc : ""} = ${Math.round((Number(t.util) || 0) * 100)}%`;
        default: return String((t as { type?: string }).type ?? "");
    }
}

/**
 * 快照名摘要（源文件 L499-515，本项目暂未用快照，但规则先收在这里，
 * 免得将来做快照时又写第二份）。
 *   `删右单` / `左单×2` / `仅手架` / `左单-10` / `价夹板=2.5` / `利用率海绵=85%`
 */
export function transformSummary(t: TransformOp): string {
    switch (t.type) {
        case "deleteSpec": return `删${t.spec}`;
        case "multiplySpec": return `${t.spec}×${t.factor}`;
        case "filterPart": return `仅${t.part}`;
        case "adjustSize":
        case "adjustSizeBySpec": {
            const s = t.spec ? `(${t.spec})` : "";
            return `尺寸${s}${t.delta > 0 ? "+" : ""}${t.delta}`;
        }
        case "setPrice": return `价${t.name || t.category}=${t.price}`;
        case "setUtil":
            return `利用率${t.category}${t.name ? "/" + t.name : ""}${t.desc ? "/" + t.desc : ""}=${Math.round((Number(t.util) || 0) * 100)}%`;
        default: return "";
    }
}

/** 变换列表摘要（给快照名/标题栏用）*/
export function transformListSummary(list: readonly TransformOp[]): string {
    return list.map(transformSummary).filter(Boolean).join("+");
}

/**
 * 校验操作参数并把数值规整（UI 输入是字符串，落库前统一成数字）。
 * 返回 null = 参数不合法（UI 应禁用按钮，不该走到这里）。
 */
export function normalizeOp(op: TransformOp): TransformOp | null {
    if (isEmptyOp(op)) return null;
    switch (op.type) {
        case "deleteSpec":
        case "filterPart":
            return op;
        case "multiplySpec": {
            const f = Math.min(Math.max(Math.floor(Number(op.factor) || 2), 2), 9); // 源项目 2-9
            return { ...op, factor: f };
        }
        case "adjustSize":
        case "adjustSizeBySpec":
            return { ...op, delta: round2(Number(op.delta)) };
        case "setPrice":
            return { ...op, price: round2(Number(op.price)) };
        case "setUtil":
            return { ...op, util: Number(op.util) }; // 小数（0.85）
        default:
            return null;
    }
}
