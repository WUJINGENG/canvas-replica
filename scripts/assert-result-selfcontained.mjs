/**
 * assert-result-selfcontained.mjs —— 反写利用率只用「后端返回的排版结果」
 * （2026-11-15 架构定稿，用户口径："应该用后端返回来数据计算"）
 *
 * 【要钉死的病根】
 *   producer 原来用**当前界面状态**解释**历史结果**，共三处后门：
 *     ① `plateL: materialLengthMm || result.costproPlateL` —— 界面 binLength 优先
 *     ② `sets: layout?.params?.sets` —— 界面套数
 *     ③ 容器面积缺了就退回全局 `layout.containers` —— 界面轮廓
 *   实测后果（同一份落库结果，只改界面、不重排）：
 *     界面板长 2440 → 反写 69.76%
 *     界面板长 1220 → 反写 34.88%   ← 数字被界面拖着走
 *
 * 【现在的规则（两条，很简）】
 *   落库只有一处：后端最终帧到达时（onResult）
 *   计算只用结果自带：costproPlateL / sets / costproContainers
 *
 * 【本断言怎么测】
 *   构造一份"完整结果"，然后**只改界面参数**（binLength / sets / containers），
 *   跑真实 nestingProducer，断言产出的 util 与 usage **逐位不变**。
 *
 * ★ GB-16 P4（用户 D1）之后多了一道闸：改了参与求解的界面参数没重排 = 结果过期 → **根本不反写**
 *   （原因点名改了哪项）。所以每节测两件事：
 *     a. 结果按旧参数排的、界面改了 → stale，不产出数字（数字不可能被界面拖着走）
 *     b. 计算本身仍只读结果自带：指纹按改后的参数盖（假设输入一致），数值照样逐位不变
 */
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { existsSync, readFileSync, unlinkSync } from "node:fs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..");
const BE = join(ROOT, "..", "CostPro-Backend-V2");

let pass = 0;
const fails = [];
const eq = (name, a, b, ev) => {
    const same = typeof a === "number" && typeof b === "number" ? Math.abs(a - b) < 1e-9 : JSON.stringify(a) === JSON.stringify(b);
    if (same) {
        pass += 1;
        console.log(`  ✅ ${name}${ev ? `  [${ev}]` : ""}`);
    } else {
        fails.push(name);
        console.log(`  ❌ ${name}${ev ? `  [${ev}]` : ""}\n      期望 ${JSON.stringify(b)}\n      实际 ${JSON.stringify(a)}`);
    }
};

async function bundle(entry, out) {
    execFileSync("npx", ["esbuild", join(ROOT, entry), "--bundle", "--platform=node", "--format=esm", "--external:react", "--external:react-dom", "--loader:.css=empty", `--outfile=${out}`], { cwd: ROOT, stdio: "pipe", shell: true });
    const m = await import(pathToFileURL(out).href + "?t=" + Date.now());
    if (existsSync(out)) unlinkSync(out);
    return m;
}

/* ★ GB-16 P4：测试用「刚排完」指纹盖章 */
const ST = await bundle("scripts/lib/stampFingerprint.ts", join(HERE, "_sc5.mjs"));
const P = await bundle("src/app/editor/business/flow/producers.ts", join(HERE, "_sc1.mjs"));
const RR = await bundle("src/app/editor/business/reviewRows.ts", join(HERE, "_sc2.mjs"));
const MR = await bundle("src/app/editor/business/layout/materialRules.ts", join(HERE, "_sc3.mjs"));
/* ★ 用量账本：构造合法 ledger（rowHash 必须由 buildLedger 生成）*/
const UL = await bundle("src/app/editor/business/layout/usageLedger.ts", join(HERE, "_sc4.mjs"));
const COL = RR.COL;
const COLS = RR.REVIEW_HEADERS.slice();

const cells = (qty, u, rm) => {
    const r = new Array(COLS.length).fill("");
    r[COL.category] = "环保板材";
    r[COL.name] = "松木指接板-12MM";
    r[COL.size] = "100*50";
    r[COL.qty] = qty;
    r[COL.utilization] = u;
    r[COL.remark] = rm;
    return r;
};
const reviewNode = {
    id: "review1",
    nodeType: "infinite-canvas.review",
    params: {
        protocolParams: { table: { columns: COLS, rowCards: [{ rid: "r1", c: cells("2", "0.8", "(1220*2440*12)") }] } },
        business: { role: "review", rows: [] },
    },
};
const key = MR.bucketKeyOf("环保板材", "松木指接板-12MM", "1220*2440*12");
const producers = P.SOURCE_PRODUCERS;

/** 那份"后端返回的完整结果"——全程一个字不改 */
const results = {
    [key]: {
        category: "环保板材",
        name: "松木指接板-12MM",
        desc: "1220*2440*12",
        mode: "sheets",
        sheets: 1,
        sets: 3, // 后端回显的套数
        stripWidth: 2440,
        costproPlateL: 2440, // 那次排版用的板长
        costproPlates: [{ usedMm: 1175, utilization: 36.06, fillDensity: 75.52, nestLengthMm: 1165 }],
        placements: [],
        /*
         * ★ 2026-11-25 迁到「用量账本」契约（layout/usageLedger.ts）。
         *   改造前反写分子由 producer 内部现算；改造后来自账本、随结果落库。
         *   本节验证的是「改界面参数反写不能变」，与具体数值无关，
         *   给一份固定账本即可 —— 若 producer 还偷偷读界面值，断言照样会红。
         *
         *   必须走真实 ledgerRequestOf + buildLedger：rowHash 由 buildLedger 按行内容生成，
         *   手搓必然对不上、会被判成 changed。
         */
        usageLedger: (() => {
            const bucketRows = [{ rid: "r1", c: cells("2", "0.8", "(1220*2440*12)") }];
            const rids = bucketRows.map((r) => r.rid);
            const sent = UL.ledgerRequestOf(bucketRows, rids);
            return UL.buildLedger(sent, {
                rows: rids.map((rid) => ({
                    rid,
                    ok: true,
                    skipped: false,
                    code: "ok",
                    base: 0.6,
                    netUsage: 0.6,
                    actualUsage: 0.75,
                    unit: "\u5f20",
                    hollow: false,
                    specMissing: false,
                })),
                sheetSpec: { lengthMm: 2440, widthMm: 1220 },
            });
        })(),
    },
};

/**
 * 用给定的界面 params 跑 producer。
 * @param stampedWith 结果的输入指纹按哪组参数盖（= 排版那一刻的参数；默认就是 uiParams，即界面没改过）
 */
const run = (uiParams, stampedWith = uiParams) => {
    const layoutOf = (p) => {
        const layout = { params: p, results };
        if (p.__containers) layout.containers = p.__containers;
        return layout;
    };
    const layoutNode = { id: "layout1", nodeType: "infinite-canvas.nesting", params: { business: { role: "nesting", layout: layoutOf(stampedWith) } } };
    const nodes = [reviewNode, layoutNode];
    const conns = [{ id: "c1", from: "review1", fromPort: "rows", to: "layout1", toPort: "rows" }];
    ST.stampFingerprints(nodes, conns);
    layoutNode.params.business.layout = layoutOf(uiParams);
    return producers.get("nesting")(layoutNode, { nodes, connections: conns, producers });
};
const BASE = { binLength: 2440, binWidth: 1220, sets: 3, margin: 10, spacing: 10 };
const staleOf = (out) => (out.length === 1 && out[0].payload.util == null && out[0].payload.issue?.code === "stale" ? out[0].payload.issue.reason : "");

console.log("\n── 一、改界面板长，反写必须不变 ──");
{
    const base = run({ binLength: 2440, binWidth: 1220, sets: 3, margin: 10, spacing: 10 });
    eq("基准（界面板长=结果板长 2440）产出 1 条", base.length, 1, "");
    const bUtil = base[0].payload.util;
    const bUsage = base[0].payload.usage;
    console.log(`      基准 util=${bUtil.toFixed(6)} usage=${bUsage.toFixed(6)}`);
    for (const L of [1220, 2000, 3000, 9999]) {
        /* 本桶备注写了板规格 (1220*2440*12) → 有效板长取备注，界面板长不参与 → 结果仍有效（GB-16 P3 bucketParamsOf）*/
        const out = run({ ...BASE, binLength: L }, BASE);
        eq(`界面板长改成 ${L} → util 不变`, out[0]?.payload.util, bUtil, "修前这里会差好几倍");
        eq(`界面板长改成 ${L} → usage 不变`, out[0]?.payload.usage, bUsage, "");
    }
    /* 真正参与求解的参数改了没重排 → 过期，不反写（GB-16 P4 D1）*/
    eq("界面间隙 10 → 3、没重排 → 过期，不反写，原因点名间隙", /间隙 10 → 3/.test(staleOf(run({ ...BASE, spacing: 3 }, BASE))), true, "GB-16 P4 D1");
}

console.log("\n── 二、改界面套数，反写必须不变（套数取结果自带）──");
{
    const base = run({ binLength: 2440, binWidth: 1220, sets: 3, margin: 10, spacing: 10 });
    for (const s of [1, 2, 5, 8]) {
        eq(`界面套数改成 ${s}、没重排 → 过期，不反写`, /数量 3 → /.test(staleOf(run({ ...BASE, sets: s }, BASE))), true, "GB-16 P4 D1");
        const out = run({ binLength: 2440, binWidth: 1220, sets: s, margin: 10, spacing: 10 });
        eq(`界面套数改成 ${s} → util 不变（仍按结果的 sets=3）`, out[0]?.payload.util, base[0].payload.util, "修前会偏 N 倍");
    }
}

console.log("\n── 三、改界面容器，反写必须不变（不回退全局轮廓）──");
{
    const base = run({ binLength: 2440, binWidth: 1220, sets: 3, margin: 10, spacing: 10, __containers: [{ points: [[0, 0], [1000, 0], [1000, 800], [0, 800]] }] });
    const other = run({ binLength: 2440, binWidth: 1220, sets: 3, margin: 10, spacing: 10, __containers: [{ points: [[0, 0], [3000, 0], [3000, 2000], [0, 2000]] }] });
    eq("界面容器换成完全不同的轮廓 → util 不变", other[0]?.payload.util, base[0]?.payload.util, "修前会退回全局轮廓算");
}

/**
 * 剥离注释后的源码 —— 断言必须在"真代码"上判定。
 *
 * ⚠ 教训（本轮实测踩到）：直接在源码上跑正则，会被**我自己写的说明注释**命中
 *   —— 注释里引用了旧代码（例如"原来写 `persistOutcome(nodeId, bestOf(...))`"），
 *   于是"已删掉"的断言反而报"还存在"。注释是给人的，不该进机器的判据。
 */
function codeOnly(src) {
    return src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "").replace(/^\s*\*.*$/gm, "");
}

console.log("\n── 四、producer 里界面值后门已彻底关掉（源码级，已剥离注释）──");
{
    const src = codeOnly(readFileSync(join(ROOT, "src/app/editor/business/flow/producers.ts"), "utf8"));
    eq("不再读 params.binLength", /Number\(layout\?\.params\?\.binLength\)/.test(src), false, "①");
    eq("不再读 params.sets", /Number\(layout\?\.params\?\.sets\)/.test(src), false, "②");
    eq("不再退回全局 layout.containers", /return globalContainerAreasM2;/.test(src), false, "③");
    eq("板长只读结果 costproPlateL", /plateL: Number\(result\.costproPlateL\) \|\| 0,/.test(src), true, "");
    eq("套数只读结果 sets", /sets: Math\.max\(1, Math\.trunc\(Number\(result\.sets\) \|\| 0\) \|\| 1\),/.test(src), true, "");
}

console.log("\n── 五、套数的完整链路（请求带上 → 后端回显 → 落库存 → producer 读）──");
{
    const feParams = readFileSync(join(ROOT, "src/app/editor/business/layout/params.ts"), "utf8");
    const beSparrow = readFileSync(join(BE, "src/services/sparrowNativeService.js"), "utf8");
    const beNestfab = readFileSync(join(BE, "src/services/nestfabStreamService.js"), "utf8");
    /* GB-16 P5：落库字段白名单在 layout/service.ts layoutResultOf */
    const stage = readFileSync(join(ROOT, "src/app/editor/business/layout/service.ts"), "utf8");
    const place = readFileSync(join(ROOT, "src/app/editor/business/layout/place.ts"), "utf8");

    eq("前端请求带 sets", /sets: Math\.max\(1, Math\.round\(params\.sets\) \|\| 1\),/.test(feParams), true, "params.ts buildNestingRequest");
    eq("sparrow 条带分支回显 sets", (beSparrow.match(/sets: Math\.max\(1, Math\.trunc\(Number\(p\.sets\) \|\| 0\) \|\| 1\),/g) ?? []).length, 2, "条带 + 板材两处");
    eq("nestfab 回显 sets", /sets: Math\.max\(1, Math\.trunc\(Number\(p\.sets\) \|\| 0\) \|\| 1\),/.test(beNestfab), true, "");
    eq("归一化把 sets 透传进 outcome", /sets: Math\.max\(1, Math\.trunc\(Number\(resultRaw\.sets\) \|\| 0\) \|\| 1\),/.test(place), true, "place.ts normalizeOutcome");
    eq("落库把 sets 写进 results", /sets: outcome\.sets,/.test(stage), true, "service.ts layoutResultOf");
}

console.log("\n── 六、落库入口与「停止 = 采纳截至当前最佳解」（定稿）──");
{
    /* GB-16 P5：编排在 layout/service.ts；EditorStage 只接服务 */
    const stage = codeOnly(readFileSync(join(ROOT, "src/app/editor/business/layout/service.ts"), "utf8"));
    const editorStage = codeOnly(readFileSync(join(ROOT, "src/app/editor/EditorStage.tsx"), "utf8"));
    /*
     * 定稿语义：落库有**两个**时机，但它们传的是**同一类完整数据** ——
     *   ① onResult：后端最终帧
     *   ② 停止：bests（中间帧）—— 已补齐到与最终帧逐字段等价
     *     （实测 usedMm / utilization / fillDensity / nestLengthMm / sets 五项全一致）
     * 所以不再需要"防覆盖标记"或"软停止等最终帧"那套复杂度。
     */
    eq("落库入口唯一 = commit（写节点只此一处）", (stage.match(/deps\.patchNodes\(/g) ?? []).length, 1, "service.ts commit");
    eq("落库时机 = 在线最终帧 + 停止采纳最佳解 + 刷新后取回", (stage.match(/\bcommit\(/g) ?? []).length, 3, "onResult / cancel keepBest / poll done");
    eq("停止落的是截至当前的最佳可行解", /a\.best && a\.meta\s*\?\s*commit\(a\.nodeId, a\.bucketKey, a\.meta, a\.best(?:, a\.skipped)?\)/.test(stage), true, "用户口径（ec00310 起多传轮廓无法送排的跳过名单）");
    eq("停止后通知后端 + 断流 + 结束显示", /if \(a\.runId\) deps\.transport\.stop\(a\.runId\);\s*\n\s*a\.run\?\.abort\(\);[\s\S]{0,300}?finishActive\(key, state\);/.test(stage), true, "");
    eq("EditorStage 不再自己落库", /persistOutcome|withLayoutResult|layoutResultOf/.test(editorStage), false, "编排只在服务");
    eq("软停止那套已撤（无 requestStopRun）", /requestStopRun/.test(stage), false, "为绕开残缺数据而发明的复杂度");
    eq("防覆盖标记已撤（无 hasRunCommitted）", /hasRunCommitted|markRunCommitted|runCommittedRef/.test(stage), false, "数据等价后不需要");
    eq("「最佳效果」不再落库（只切视图）", /toggleFrozen\([^)]*\): void \{[^}]*\{[^}]*frozen: !cur\.frozen \}\);\s*\n\s*\}/.test(stage) && !/toggleFrozen[\s\S]{0,300}?commit\(/.test(stage), true, "它是视图切换");
}

console.log("\n── 七、已排长度由引擎给（前端量算只是退路）──");
{
    const place = readFileSync(join(ROOT, "src/app/editor/business/layout/place.ts"), "utf8");
    eq(
        "usedMm 优先取官方 nestLengthMm",
        /const official = num\(bin\.nestLengthMm\);\s*\n\s*if \(official != null && official > 0\)/.test(place),
        true,
        "实测：前端自算在中间帧下会歪（1020 vs 420）",
    );
    eq("后端事件帧也带 sets（否则中间帧落库 sets 恒 1）", (() => {
        const be = readFileSync(join(BE, "src/services/sparrowNativeService.js"), "utf8");
        return (be.match(/sets: Math\.max\(1, Math\.trunc\(Number\(p\.sets\) \|\| 0\) \|\| 1\)/g) ?? []).length;
    })(), 4, "两处 return + 两处事件");
    eq("resultLikeOfEvent 透传 sets", /sets: record\.sets,/.test(place), true, "缺了会算偏 N 倍");
}

console.log(`\n[结果自足性] 通过 ${pass} 条${fails.length ? `，❌ 失败 ${fails.length} 条` : "，全部通过 ✅"}`);
if (fails.length) process.exit(1);
