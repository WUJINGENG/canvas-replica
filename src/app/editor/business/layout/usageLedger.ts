/**
 * layout/usageLedger.ts —— 二维排版「用量账本」：排版那一刻的分子快照 + 反推利用率（纯函数）
 *
 * ══════════ 数学 ══════════
 *   引擎实际用量算子全部是  actualUsage = base ÷ U   （base = 净用量 ÷ 系数，不含利用率）
 *   采用后核算的 Σ实际用量 要等于 排版用量：
 *       Σ base_i ÷ U′ = 排版用量   ⇒   U′ = Σ base_i ÷ 排版用量
 *   ★ 只用 base。表里利用率后来改成多少都不影响反推（旧实现用 actualUsage×当前U，改 U 就飘）。
 *
 * ══════════ 账本的三条不变量（反推前逐条校验，违反就报原因、不出数）══════════
 *   ① **按 rid 对应**：账本条目带行身份，不靠下标（旧实现按下标，行勾选/顺序一变就错位）
 *   ② **覆盖 = 送排的行**：账本只为本次送去排样的行而建（selectedRids），分子分母同一批行
 *   ③ **行内容没变**：每条记下排版时**后端算用量实际读的列**的 hash；反推时现在的行 hash 不同 → 提示重排
 *      （尺寸/数量/备注变了 base 就不再成立；利用率、子部件名称、单价、工艺不进 hash —— 见 LEDGER_IGNORED_V3）
 *
 * ══════════ 谁用 ══════════
 *   EditorStage.startNesting  —— 排版前按 ledgerRequestOf 取账本，随结果落库（BusinessLayoutResult.usageLedger）
 *   flow/producers.nestingProducer —— 反推时调 solveFromLedger
 */
import { COL } from "../reviewRows";
import { hash32 } from "./params";

/** 后端账本一条（与后端 engineNetUsageService.ledgerRowOf 一一对应）*/
export type LedgerRow = {
    rid: string;
    ok: boolean;
    /** 本行不参与（类别/名称空或数量 0）—— 不是失败，分子不计 */
    skipped: boolean;
    /** ok | skipped | noUtil | noSpec | noConfig | badSize | badRid | error */
    code: string;
    /** 净用量 ÷ 系数（不含利用率；采购单位）*/
    base: number;
    netUsage: number;
    actualUsage: number;
    unit: string;
    hollow: boolean;
    specMissing: boolean;
    reason?: string;
};

/** 随排版结果落库的账本（BusinessLayoutResult.usageLedger）*/
export type UsageLedger = {
    /**
     * 版本：2 = 行 hash 含除利用率外的 11 列（2026-11-27 前落库，只读兼容、照旧比）；
     *       3 = 行 hash 只含后端算用量读的列（LEDGER_IGNORED_V3 之外）。
     */
    v: 2 | 3;
    /** 实际生效的板规格（后端回显）；null = 按备注 */
    sheetSpec: { lengthMm: number; widthMm: number } | null;
    /** rid → 条目 */
    rows: Record<string, LedgerRow & { rowHash: string }>;
    /** 取账本失败时的原因（网络 / 未登录 / 后端拒绝）—— 有它就没有 rows */
    error?: string;
};

/**
 * ★ 2026-11-27 v3 不进行 hash 的列（改了不影响 base，不该让用量失效 / 要求重排）。依据（后端源码逐处核对）：
 *   · 利用率：base = 实际用量 × 利用率，本来就不含它
 *   · 子部件名称：engineNetUsageService.js:137-141 只传进 createTable2RowFromConfig → classifyPart，
 *       只决定「部位 / 子部件」两个**文字列**；用量算子（engine.cjs NET/USAGE 算子表）只读数值列，不读它
 *   · 单价：engine.cjs applyMaterialRowCore 里单价只进 PRICE_OPERATORS（金额），用量算子不读 up
 *   · 工艺：engineNetUsageService.readMaterialSheetRow 根本不读第 12 列
 */
const LEDGER_IGNORED_V3: ReadonlySet<number> = new Set([COL.utilization, COL.subPart, COL.unitPrice, COL.process]);

/** 一行的内容指纹（v = 账本版本；新账本一律 3，老账本按它当时的口径比）*/
export function ledgerRowHash(cells: readonly string[], v: UsageLedger["v"] = 3): string {
    const parts: string[] = [];
    for (let i = 0; i < cells.length; i += 1) {
        if (v === 3 ? LEDGER_IGNORED_V3.has(i) : i === COL.utilization) continue;
        parts.push(String(cells[i] ?? ""));
    }
    return hash32(parts.join("\u0001"));
}

/** 本桶一行（带身份）*/
export type BucketRow = { rid: string; c: readonly string[] };

/**
 * 取账本的请求体：**只取送排的行**，按 rid 去重（同一 rid 只送一次）。
 * @param rows        本桶全部行（LayoutGroup.rows）
 * @param selectedRids 本次实际送排的 rid（buildNestingRequest 的 ridByIndex 去重）
 */
export function ledgerRequestOf(rows: readonly BucketRow[], selectedRids: readonly string[]): BucketRow[] {
    const want = new Set(selectedRids);
    const seen = new Set<string>();
    const out: BucketRow[] = [];
    for (const r of rows) {
        if (!want.has(r.rid) || seen.has(r.rid)) continue;
        seen.add(r.rid);
        out.push({ rid: r.rid, c: r.c.slice() });
    }
    return out;
}

/** 后端返回 + 请求行 → 落库的账本（附上每行 hash）*/
export function buildLedger(
    sent: readonly BucketRow[],
    resp: { rows: readonly LedgerRow[]; sheetSpec: UsageLedger["sheetSpec"] },
): UsageLedger {
    const hashByRid = new Map(sent.map((r) => [r.rid, ledgerRowHash(r.c)]));
    const rows: UsageLedger["rows"] = {};
    for (const e of resp.rows) {
        if (!e.rid || !hashByRid.has(e.rid) || rows[e.rid]) continue;
        rows[e.rid] = { ...e, rowHash: hashByRid.get(e.rid)! };
    }
    return { v: 3, sheetSpec: resp.sheetSpec ?? null, rows };
}

/**
 * 排版后改过的行（行内容 hash 与账本里排版那一刻的不同；利用率列不算）—— 唯一判据。
 *   反推利用率（solveFromLedger）与结果新鲜度（layout/freshness.resultFreshnessOf）都用它。
 * @returns current 里的位置（1-based）；账本缺 / 取失败 / 不在账本里的行不算「改过」（各有自己的原因）
 */
export function changedRowsOf(ledger: UsageLedger | undefined | null, current: readonly BucketRow[]): number[] {
    if (!ledger?.rows) return [];
    const out: number[] = [];
    current.forEach((r, i) => {
        const e = ledger.rows[r.rid];
        if (e && e.rowHash !== ledgerRowHash(r.c, ledger.v)) out.push(i + 1);
    });
    return out;
}

export type LedgerSolve =
    | { ok: true; util: number; baseSum: number; rowCount: number; specMissingRows: number }
    | { ok: false; code: "noLedger" | "ledgerError" | "notCovered" | "changed" | "rowFailed" | "needsUtilInput" | "empty" | "usage"; reason: string; rows?: number[] };

/**
 * 反推利用率（唯一实现）。
 *
 * @param ledger  结果里存的账本（可能缺 / 老版本 / 取失败）
 * @param current 现在表里、这份结果覆盖的行（producer 已按 selectedRids 过滤；带 rid）
 * @param usage   排版用量（采购单位；layoutUsageOf 算成功的值）
 *
 * 行号：报错里的「第 n 行」= current 里的顺序（1-based），与变换卡按桶列行的顺序一致。
 */
export function solveFromLedger(
    ledger: UsageLedger | undefined | null,
    current: readonly BucketRow[],
    usage: number,
): LedgerSolve {
    if (!ledger || (ledger.v !== 2 && ledger.v !== 3) || !ledger.rows) {
        return { ok: false, code: "noLedger", reason: "这份排版结果没有用量账本（改造前排的），请重新点「排版」" };
    }
    if (ledger.error) {
        return { ok: false, code: "ledgerError", reason: `排版时没取到用量：${ledger.error}。请检查登录/后端后重新点「排版」` };
    }
    if (!(usage > 0)) {
        return { ok: false, code: "usage", reason: "排版用量为 0（拿不到张数/长度/面积），算不出利用率" };
    }

    const notCovered: number[] = [];
    const changed: number[] = [];
    const noUtil: number[] = [];
    const failed: { n: number; reason: string }[] = [];
    let baseSum = 0;
    let rowCount = 0;
    let specMissingRows = 0;

    const changedAt = new Set(changedRowsOf(ledger, current));
    current.forEach((r, i) => {
        const n = i + 1;
        const e = ledger.rows[r.rid];
        if (!e) { notCovered.push(n); return; }
        if (changedAt.has(n)) { changed.push(n); return; }
        if (e.skipped) return;
        if (!e.ok) {
            if (e.code === "noUtil") noUtil.push(n);
            else failed.push({ n, reason: e.reason ?? "算不出用量" });
            return;
        }
        /* ★ 现在的利用率也必须有：采用会把 U′ 写回这些行，空着的行没有"当前估算"可言 */
        const u = Number(r.c[COL.utilization]);
        if (!(Number.isFinite(u) && u > 0)) { noUtil.push(n); return; }
        baseSum += Number(e.base) || 0;
        rowCount += 1;
        if (e.specMissing) specMissingRows += 1;
    });

    const where = (ns: number[]) => (ns.length <= 6 ? `第 ${ns.join("、")} 行` : `第 ${ns.slice(0, 6).join("、")} 行等 ${ns.length} 行`);
    if (notCovered.length) {
        return { ok: false, code: "notCovered", reason: `${where(notCovered)}不在这次排版的用量账本里，请重新点「排版」`, rows: notCovered };
    }
    if (changed.length) {
        return { ok: false, code: "changed", reason: `${where(changed)}在排版后改过（尺寸/数量/备注等），用量已失效，请重新点「排版」`, rows: changed };
    }
    if (noUtil.length) {
        return { ok: false, code: "needsUtilInput", reason: `${where(noUtil)}没填「利用率」：反写要先有原利用率作依据，请先补齐`, rows: noUtil };
    }
    if (failed.length) {
        const f = failed[0];
        return { ok: false, code: "rowFailed", reason: `第 ${f.n} 行算不出用量：${f.reason}`, rows: failed.map((x) => x.n) };
    }
    if (!(rowCount > 0) || !(baseSum > 0)) {
        return { ok: false, code: "empty", reason: "这批行没有可计入的用量（都为空行或数量为 0）" };
    }
    /* 不设上限：排版比估算更省时 >100% 是正常结果（上游 materialUsage.js:193-196 口径）*/
    return { ok: true, util: baseSum / usage, baseSum, rowCount, specMissingRows };
}
