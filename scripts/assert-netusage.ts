/**
 * assert-netusage.ts —— 用量账本（净用量走后端）端到端断言（check:netusage）
 *
 * 走真实路径，不用正则匹配源码：
 *   A 后端 HTTP 入口：真的调用 controller（伪造 req/res），验证 sheetSpec 真到了引擎、输入校验、rid 回显
 *   B 后端口径：净用量接口 与 核算 runCostingCore **逐行对拍**（板材/挖空/海绵/牛皮/布/木方/长度平摊带#）
 *   C 前端账本：ledgerRequestOf 只送勾选行、buildLedger 按 rid、solveFromLedger 的每条拒绝路径
 *   D producer 全链路：从排版节点结果 → layoutUtil，覆盖 取消勾选 / 改利用率 / 改尺寸 / 老结果 / 取账本失败
 *
 * 依赖：后端仓库在 ../CostPro-Backend-V2（与 check:utilcontract 相同），且 dist-engine 已重建。
 */
import { solveFromLedger, buildLedger, ledgerRequestOf, ledgerRowHash, type UsageLedger } from "@/app/editor/business/layout/usageLedger";
import { SOURCE_PRODUCERS } from "@/app/editor/business/flow/producers";
import { stampFingerprints } from "./lib/stampFingerprint";
import { bucketKeyOf, materialDescOf, materialKindOf, parseRemarkParams } from "@/app/editor/business/layout/materialRules";

const { netUsageOfRows } = await import("../../CostPro-Backend-V2/src/services/engineNetUsageService.js");
const { postNetUsage } = await import("../../CostPro-Backend-V2/src/controllers/v2/engineNetUsageController.js");
/* 核算走引擎同一套函数（不 import calculationService：它会连数据库）。
   这里复刻 runCostingCore 的逐行段 —— 只为对拍，若它与 calculationService 不一致，B 段会失败。 */
const { createRequire } = await import("node:module");
const ENGINE = createRequire(import.meta.url)("../../CostPro-Backend-V2/dist-engine/engine.cjs");
function coreRowsOf(c: string[]) {
    const E = ENGINE;
    const f = { cat: String(c[0]), name: String(c[1]), sub: String(c[2]), size: String(c[3]), qty: parseFloat(c[4]) || 0, board: String(c[5]), eq: String(c[6]), remark: String(c[7]), util: parseFloat(c[8]) || 0, price: parseFloat(c[9]) || 0, split: String(c[10]) };
    const cfg = E.findMaterialConfig(f.cat, f.name);
    const splits = E.parseSplitField(f.split);
    const per = splits.length > 0 ? f.qty / splits.length : f.qty;
    let net = 0, act = 0;
    for (const sp of splits) for (const sz of E.parseSize(f.size)) {
        const q = sz.isHollow ? -per : per;
        const fRow = E.createTable2RowFromConfig(cfg, f.cat, f.name, f.sub, sz, q, f.board, f.eq, f.remark, f.util, sp, 0, 0);
        const v = E.calculateValueRow(fRow, sz, q, f.price, 0, f.board, f.eq, 1, "A", undefined);
        net += parseFloat(v[E.COL.NET_USAGE]) || 0;
        act += parseFloat(v[E.COL.ACTUAL_USAGE]) || 0;
    }
    return { net, act };
}

let pass = 0;
let fail = 0;
function ok(name: string, cond: boolean, detail?: unknown) {
    if (cond) pass += 1;
    else {
        fail += 1;
        console.log(`  ✗ ${name}${detail !== undefined ? `  ${JSON.stringify(detail)}` : ""}`);
    }
}
const near = (a: number, b: number, eps = 1e-9) => Math.abs(a - b) <= eps * Math.max(1, Math.abs(b));

/* 12 列：0类别 1名称 2子部件 3尺寸 4数量 5包板 6等份 7备注 8利用率 9单价 10拆分 11工艺 */
const HEAD = ["类别", "名称", "子部件名称", "尺寸", "数量", "包板", "等份", "备注", "利用率", "单价", "拆分", "工艺"];
const row = (cat: string, name: string, size: string, qty: string, remark: string, util: string, board = "G") =>
    [cat, name, "件", size, qty, board, "", remark, util, "10", "", ""];

/* 调 controller：伪造 express 的 req/res */
async function http(body: unknown): Promise<{ status: number; json: any }> {
    let status = 200;
    let json: any = null;
    const res = { status(c: number) { status = c; return res; }, json(j: unknown) { json = j; return res; } };
    let err: unknown = null;
    await postNetUsage({ body } as never, res as never, (e: unknown) => { err = e; });
    if (err) throw err;
    return { status, json };
}

/* ═══════ A 后端 HTTP 入口 ═══════ */
{
    const rows = [{ rid: "r1", c: row("环保板材", "9MM", "100*50", "2", "（1220*2400）", "0.8") }];
    const without = await http({ rows });
    const withSpec = await http({ rows, sheetSpec: { lengthMm: 2440, widthMm: 1220 } });
    ok("A1 200 + success", without.status === 200 && without.json?.success === true, without);
    const a0 = without.json.data.rows[0].actualUsage;
    const a1 = withSpec.json.data.rows[0].actualUsage;
    ok("A2 sheetSpec 经 HTTP 真正生效：比值 = 2400/2440", near(a1 / a0, 2400 / 2440), { a0, a1 });
    ok("A3 回显生效的 sheetSpec", withSpec.json.data.sheetSpec?.lengthMm === 2440 && without.json.data.sheetSpec === null);
    ok("A4 按 rid 回显", withSpec.json.data.rows[0].rid === "r1");
    ok("A5 base = actualUsage × U", near(withSpec.json.data.rows[0].base, a1 * 0.8));
    ok("A6 base 与 U 无关（同一行改利用率，base 不变）", (() => {
        const r2 = netUsageOfRows([{ rid: "r1", c: row("环保板材", "9MM", "100*50", "2", "（1220*2400）", "0.5") }], { sheetSpec: { lengthMm: 2440, widthMm: 1220 } });
        return near(r2.rows[0].base, withSpec.json.data.rows[0].base);
    })());
    ok("A7 rows 不是数组 → 400", (await http({ rows: "x" })).status === 400);
    ok("A8 行不是 {rid,c} → 400", (await http({ rows: [["a"]] })).status === 400);
    ok("A9 sheetSpec 非法 → 400", (await http({ rows, sheetSpec: { lengthMm: 0, widthMm: 1220 } })).status === 400);
    ok("A10 超过行数上限 → 400", (await http({ rows: Array.from({ length: 2001 }, (_, i) => ({ rid: "r" + i, c: [] })) })).status === 400);
    const dup = netUsageOfRows([{ rid: "x", c: rows[0].c }, { rid: "x", c: rows[0].c }]);
    ok("A11 rid 重复 → 第二条 ok:false badRid（不静默合并）", dup.rows[1].ok === false && dup.rows[1].code === "badRid");
    const blank = netUsageOfRows([{ rid: "b", c: row("", "", "", "0", "", "") }]);
    ok("A12 空行 → skipped（不是失败）", blank.rows[0].skipped === true && blank.rows[0].code === "skipped");
    const noU = netUsageOfRows([{ rid: "u", c: row("环保板材", "9MM", "100*50", "2", "（1220*2440）", "") }]);
    ok("A13 利用率空 → ok:false noUtil（不再 ok:true + 0）", noU.rows[0].ok === false && noU.rows[0].code === "noUtil");
}

/* ═══════ B 后端口径：净用量接口 vs 核算逐行对拍 ═══════ */
{
    const cases: [string, string[]][] = [
        ["板材", row("环保板材", "9MM", "100*50", "2", "（1220*2440）", "0.85")],
        ["板材挖空", row("环保板材", "9MM", "94*63空71*42", "4", "（1220*2440）", "0.95")],
        ["海绵", row("海绵", "25D", "100*50*2", "1", "（1500）", "0.9")],
        ["头层牛皮", row("头层牛皮", "黑色", "100*80", "1", "（95）", "0.8")],
        ["布类", row("布类", "灰布", "100*100", "1", "（1.42）", "0.85")],
        ["木方", row("木方", "松木", "180*2*4", "3", "（2000）", "0.95")],
        ["长度平摊(螺丝 #)", row("螺丝", "M6", "237.5#250", "8", "", "0.95", "300")],
    ];
    console.log("\n[B] 净用量接口 vs 核算（逐行）");
    for (const [label, c] of cases) {
        const mine = netUsageOfRows([{ rid: "x", c }]).rows[0];
        const { net, act } = coreRowsOf(c);
        const same = mine.ok && near(mine.netUsage, net, 1e-9) && near(mine.actualUsage, act, 1e-9);
        ok(`B ${label} 一致`, same, { mine: [mine.netUsage, mine.actualUsage, mine.code], core: [net, act] });
        console.log(`  ${label.padEnd(14)} 接口 ${mine.netUsage.toFixed(6)}/${mine.actualUsage.toFixed(6)}  核算 ${net.toFixed(6)}/${act.toFixed(6)}  ${same ? "✅" : "❌"}`);
    }
}

/* ═══════ C 前端账本 ═══════ */
{
    const bucket = [
        { rid: "a", c: row("环保板材", "9MM", "100*50", "2", "（1220*2440）", "0.8") },
        { rid: "b", c: row("环保板材", "9MM", "60*40", "1", "（1220*2440）", "0.8") },
        { rid: "c", c: row("环保板材", "9MM", "30*30", "3", "（1220*2440）", "0.8") },
    ];
    const sent = ledgerRequestOf(bucket, ["a", "c", "a"]);
    ok("C1 只送勾选行、按 rid 去重", JSON.stringify(sent.map((r) => r.rid)) === '["a","c"]');
    const spec = { lengthMm: 2440, widthMm: 1220 };
    const ledger = buildLedger(sent, netUsageOfRows(sent, { sheetSpec: spec }));
    ok("C2 账本按 rid 存、带 hash", Object.keys(ledger.rows).join() === "a,c" && ledger.rows.a.rowHash === ledgerRowHash(sent[0].c));

    const covered = bucket.filter((r) => r.rid !== "b");
    const usage = 0.5;
    const s1 = solveFromLedger(ledger, covered, usage);
    const baseSum = ledger.rows.a.base + ledger.rows.c.base;
    ok("C3 U′ = Σbase ÷ 排版用量", s1.ok && near(s1.util, baseSum / usage), s1);

    /* 闭合：采用 U′ 后核算的 Σ实际用量 = 排版用量（同一块板）*/
    if (s1.ok) {
        const adopted = covered.map((r) => ({ rid: r.rid, c: r.c.map((v, i) => (i === 8 ? String(s1.util) : v)) }));
        const back = netUsageOfRows(adopted, { sheetSpec: spec }).rows.reduce((t: number, r: { actualUsage: number }) => t + r.actualUsage, 0);
        ok("C4 闭合：代回 U′ 后 Σ实际用量 = 排版用量", near(back, usage, 1e-9), { back, usage });
    }

    const reorder = solveFromLedger(ledger, [covered[1], covered[0]], usage);
    ok("C5 行顺序变了结果不变（按 rid）", reorder.ok && s1.ok && near(reorder.util, s1.util));

    const changedU = covered.map((r) => ({ rid: r.rid, c: r.c.map((v, i) => (i === 8 ? "0.5" : v)) }));
    const s2 = solveFromLedger(ledger, changedU, usage);
    ok("C6 排版后只改利用率 → 结果不变（base 不含 U）", s2.ok && s1.ok && near(s2.util, s1.util));

    /* ★ 2026-11-27 账本 v3：行 hash 只含后端算用量读的列（engineNetUsageService 读 0–10 列；子部件名称只进分类文字、单价只进价格算子、工艺不读）*/
    ok("C6a 新账本 v3", ledger.v === 3);
    const renamedSub = covered.map((r) => ({ rid: r.rid, c: r.c.map((v, i) => (i === 2 ? `${v}改名` : v)) }));
    const s2a = solveFromLedger(ledger, renamedSub, usage);
    ok("C6b 排版后只改子部件名称 → 结果不变（v3 不含显示名）", s2a.ok && s1.ok && near(s2a.util, s1.util), s2a);
    const v2Ledger: UsageLedger = { ...ledger, v: 2, rows: Object.fromEntries(Object.entries(ledger.rows).map(([rid, e]) => [rid, { ...e, rowHash: ledgerRowHash(covered.find((r) => r.rid === rid)!.c, 2) }])) };
    const s2b = solveFromLedger(v2Ledger, covered, usage);
    ok("C6c v2 老账本照旧规则比：没改 → 可用", s2b.ok && s1.ok && near(s2b.util, s1.util), s2b);
    const s2c = solveFromLedger(v2Ledger, renamedSub, usage);
    ok("C6d v2 老账本照旧规则：改子部件名称 → changed（老结果不重解释）", !s2c.ok && s2c.code === "changed", s2c);

    const changedSize = [{ rid: "a", c: covered[0].c.map((v, i) => (i === 3 ? "110*50" : v)) }, covered[1]];
    const s3 = solveFromLedger(ledger, changedSize, usage);
    ok("C7 排版后改尺寸 → changed + 行号", !s3.ok && s3.code === "changed" && /第 1 行/.test(s3.reason), s3);

    const s4 = solveFromLedger(ledger, bucket, usage);
    ok("C8 有行不在账本 → notCovered", !s4.ok && s4.code === "notCovered", s4);

    ok("C9 没账本 → noLedger", (() => { const r = solveFromLedger(undefined, covered, usage); return !r.ok && r.code === "noLedger"; })());
    ok("C10 老版本账本 → noLedger", (() => { const r = solveFromLedger({ v: 1 } as never, covered, usage); return !r.ok && r.code === "noLedger"; })());
    const errLedger: UsageLedger = { v: 2, sheetSpec: null, rows: {}, error: "未登录" };
    ok("C11 取账本失败 → 显示真实原因", (() => { const r = solveFromLedger(errLedger, covered, usage); return !r.ok && r.code === "ledgerError" && /未登录/.test(r.reason); })());
    const noUtilNow = [{ rid: "a", c: covered[0].c.map((v, i) => (i === 8 ? "" : v)) }, covered[1]];
    ok("C12 现在利用率被清空 → needsUtilInput", (() => { const r = solveFromLedger(ledger, noUtilNow, usage); return !r.ok && r.code === "needsUtilInput"; })());
    ok("C13 排版用量 0 → usage", (() => { const r = solveFromLedger(ledger, covered, 0); return !r.ok && r.code === "usage"; })());
    const withBlank = [...sent, { rid: "z", c: row("", "", "", "0", "", "") }];
    const ledger2 = buildLedger(withBlank, netUsageOfRows(withBlank, { sheetSpec: spec }));
    ok("C14 空行 skipped 不拖垮整桶", (() => { const r = solveFromLedger(ledger2, [...covered, withBlank[2]], usage); return r.ok && s1.ok && near(r.util, s1.util); })());
    const big = solveFromLedger(ledger, covered, baseSum / 3);
    ok("C15 不设上限（>100% 照出）", big.ok && big.util > 1);
}

/* ═══════ D producer 全链路（排版节点结果 → layoutUtil）═══════ */
{
    const rowsAll = [
        { rid: "a", c: row("环保板材", "9MM", "100*50", "2", "（1220*2440）", "0.8") },
        { rid: "b", c: row("环保板材", "9MM", "60*40", "1", "（1220*2440）", "0.8") },
    ];
    const review = (rows: typeof rowsAll) => ({
        id: "R", nodeType: "infinite-canvas.review",
        params: { business: { role: "review" }, protocolParams: { table: { kind: "table", columns: HEAD, rowCards: rows.map((r) => ({ rid: r.rid, c: r.c })) } } },
    });
    const spec = { lengthMm: 2440, widthMm: 1220 };
    const mkResult = (selected: string[], ledger: UsageLedger | undefined) => ({
        category: "环保板材", name: "9MM", desc: "1220*2440*9", mode: "sheets", sheets: 1, sets: 1,
        stripWidth: 1220, costproPlateL: 2440, costproPlateW: 1220,
        costproPlates: [{ index: 1, usedMm: 1220, sheetAreaMm2: 2440 * 1220, isLast: true, items: 3 }],
        placements: [], at: 1, selectedRids: selected, ...(ledger ? { usageLedger: ledger } : {}),
    });
    /* 桶键必须按行**实际的**物料描述算（备注里的板规格会进描述）—— 与 layoutModelOf 分桶同一实现，不写死 */
    const bucketOf = (c: readonly string[]) => {
        const desc = materialDescOf(materialKindOf(c[0]), c as string[], parseRemarkParams(String(c[7] ?? ""), c[0]));
        return { desc, key: bucketKeyOf(c[0], c[1], desc) };
    };
    const nest = (result: unknown, c: readonly string[]) => ({
        id: "N", nodeType: "infinite-canvas.nesting",
        params: { business: { role: "nesting", layout: { params: {}, results: { [bucketOf(c).key]: { ...(result as object), desc: bucketOf(c).desc } } } } },
    });
    const conns = [{ id: "c", from: "R", to: "N", fromPort: "rows", toPort: "rows", kind: "flow" }];
    /* ★ GB-16 P4：结果的输入指纹按「排版那一刻」的行盖（nestedRows，默认 = 现在的行）*/
    const run = (rows: typeof rowsAll, result: unknown, nestedRows: typeof rowsAll = rows) => {
        const n = nest(result, rows[0].c);
        stampFingerprints([review(nestedRows), n] as never, conns as never);
        const nodes = [review(rows), n];
        return SOURCE_PRODUCERS.get("nesting")!(n as never, { nodes, connections: conns, producers: SOURCE_PRODUCERS } as never)
            .filter((s) => s.sourceKind === "layoutUtil")
            .map((s) => s.payload as { util?: number; issue?: { code: string; reason: string } })[0];
    };

    /* 取消勾选 b：只送 a */
    const sentA = ledgerRequestOf(rowsAll, ["a"]);
    const ledgerA = buildLedger(sentA, netUsageOfRows(sentA, { sheetSpec: spec }));
    const p1 = run(rowsAll, mkResult(["a"], ledgerA));
    ok("D1 取消勾选一行 → 照样算出（旧实现这里必报行数不一致）", typeof p1?.util === "number" && p1.util > 0, p1);
    ok("D2 分子只含勾选行", p1?.util !== undefined && near(p1.util, ledgerA.rows.a.base / 0.5), p1);

    const p2 = run(rowsAll.map((r) => ({ ...r, c: r.c.map((v, i) => (i === 8 ? "0.6" : v)) })), mkResult(["a"], ledgerA), rowsAll);
    ok("D3 排版后改利用率 → 不算过期、建议不变", p2?.util !== undefined && p1?.util !== undefined && near(p2.util, p1.util), p2);

    const p3 = run([{ ...rowsAll[0], c: rowsAll[0].c.map((v, i) => (i === 4 ? "5" : v)) }, rowsAll[1]], mkResult(["a"], ledgerA), rowsAll);
    /* ★ 2026-11-27 v2：版面过期只比送排零件的形状 / 件数 / 尺寸（这里的行没几何、不在签名里）；
     *   用量列（尺寸 / 数量 / 备注…）变了由账本行 hash 拦：不给建议、要求重排 —— 拦的效果不变，只是归账本说 */
    ok("D4 排版后改数量 → 不给建议、要求重排（账本判第 1 行改过）", p3?.util === undefined && p3?.issue?.code === "notComputable" && /第 1 行/.test(p3.issue.reason) && /重新点「排版」/.test(p3.issue.reason), p3);

    const p4 = run(rowsAll, mkResult(["a"], undefined));
    ok("D5 老结果（无账本）→ issue 要求重排", /重新点「排版」/.test(p4?.issue?.reason ?? ""), p4);

    const p5 = run(rowsAll, mkResult(["a"], { v: 2, sheetSpec: null, rows: {}, error: "后端 502" }));
    ok("D6 取账本失败 → issue 带真实原因", /后端 502/.test(p5?.issue?.reason ?? ""), p5);

    /* 板规格一致性提示 */
    const pm = p1 as { specMismatch?: unknown } | undefined;
    ok("D7 备注 1220*2440 = 排版板 2440×1220（不分长宽顺序）→ 无提示", !pm?.specMismatch, pm);
    const rows2400 = rowsAll.map((r) => ({ ...r, c: r.c.map((v, i) => (i === 7 ? "(2400*1220）" : v)) }));
    const sent2400 = ledgerRequestOf(rows2400, ["a"]);
    const l2400 = buildLedger(sent2400, netUsageOfRows(sent2400, { sheetSpec: spec }));
    const p7 = run(rows2400, mkResult(["a"], l2400)) as { specMismatch?: { rows: number[]; bomRatio: number } } | undefined;
    ok("D8 备注 2400*1220 ≠ 排版 2440×1220 → specMismatch 点名第 1 行", JSON.stringify(p7?.specMismatch?.rows) === "[1]", p7);
    ok("D9 bomRatio = 2440/2400", near(Number(p7?.specMismatch?.bomRatio), 2440 / 2400), p7?.specMismatch);
    const { readLayoutUtil } = await import("@/app/editor/business/transform/transformLayoutUtil");
    const warn = readLayoutUtil([{ fromNodeId: "N", fromPort: "usage", sourceKind: "layoutUtil", identity: "k", payload: p7 } as never]).suggestions[0]?.specWarning ?? "";
    ok("D10 变换卡文案：第 1 行 / 2400×1220 / 1.67% / 偏多", /第 1 行/.test(warn) && /2400×1220/.test(warn) && /1\.67%/.test(warn) && /偏多/.test(warn), warn);
}

console.log(`\n[用量账本] 通过 ${pass} 条${fail ? `，❌ 失败 ${fail} 条` : "，全部通过 ✅"}`);
if (fail) process.exit(1);
