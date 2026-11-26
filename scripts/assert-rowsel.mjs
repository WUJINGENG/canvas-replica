/**
 * assert-rowsel.mjs —— 行级参与选择（2026-11-15 用户定稿「选甲」）
 *
 * 【需求】
 *   排版卡要能只挑核对表里的某几行（一个或几个零件）去排，
 *   反写利用率也只针对这几行。
 *
 * 【必须钉死的五条规矩（少一条就是边界 bug）】
 *   ① 过滤只有一处 owner：buckets.participatingOf（GB-16 P3 起二维、一维同一次分桶、同一个判据；
 *      一维是现算的、没有落库结果，所以 producer 反写一维也调它 —— 与卡上显示的同一份）
 *   ② 语义唯一：`selection[桶键]` 不存在 = 全参与；存在 = 严格按名单（空 = 一件不排）
 *   ③ 反写分子按**落库的** result.selectedRids 过滤，**绝不**按界面当前选择
 *      （否则又回到"改了没重排、数据跟着飘"那个刚修掉的病根）
 *   ④ 未覆盖的行不产出建议（宁缺勿假）
 *   ⑤ 勾选器读 pickerGroups（行未裁剪），否则取消一行会让它从列表消失、勾不回来
 */
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { existsSync, readFileSync, unlinkSync } from "node:fs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..");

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

const BK = await bundle("src/app/editor/business/layout/buckets.ts", join(HERE, "_rs1.mjs"));

console.log("\n── 一、纯函数语义（唯一口径）──");
{
    const groups = [
        { key: "环保板材|A|1220*2440*12", parts: [{ rid: "r1" }, { rid: "r2" }, { rid: "r3" }] },
        { key: "环保板材|B|1220*2440*12", parts: [{ rid: "r4" }] },
    ];
    eq("selection 未定义 → 原样返回（全参与，老数据行为不变）", BK.pickRows(groups, undefined), groups, "");
    eq("selection 空对象 → 原样返回", BK.pickRows(groups, {}), groups, "");
    const cut = BK.pickRows(groups, { "环保板材|A|1220*2440*12": ["r1", "r3"] });
    eq("设了名单 → 只留名单里的行", cut[0].parts.map((p) => p.rid), ["r1", "r3"], "");
    eq("没设名单的桶保持原引用（不多裁）", cut[1], groups[1], "");
    const empty = BK.pickRows(groups, { "环保板材|A|1220*2440*12": [] });
    eq("空名单 = 该桶一件都不排", empty[0].parts.length, 0, "存在即严格按名单，空就是空");

    /* 勾选判据 */
    eq("未设置 → 每行都算参与", BK.isRowPicked(undefined, "k", "r1"), true, "");
    eq("名单里 → 参与", BK.isRowPicked({ k: ["r1"] }, "k", "r1"), true, "");
    eq("名单外 → 不参与", BK.isRowPicked({ k: ["r1"] }, "k", "r2"), false, "");
    eq("isBucketFiltered：未设置=false", BK.isBucketFiltered(undefined, "k"), false, "");
    eq("isBucketFiltered：设过（哪怕空）=true", BK.isBucketFiltered({ k: [] }, "k"), true, "");
    eq("pickedRowCount：未设置=总数", BK.pickedRowCount(undefined, "k", 7), 7, "");
    eq("pickedRowCount：设过=名单长", BK.pickedRowCount({ k: ["a", "b"] }, "k", 7), 2, "");
}

console.log("\n── 二、从「全参与」取消一行，必须剩其余行（不是只剩一行）──");
{
    const all = ["r1", "r2", "r3", "r4"];
    const off = BK.toggleRowPicked(undefined, "k", "r2", all);
    eq("取消 r2 → 名单是其余三行", off.k, ["r1", "r3", "r4"], "★直觉正确：不是只留 r2");
    const back = BK.toggleRowPicked(off, "k", "r2", all);
    eq("再点 r2 → 加回名单", back.k, ["r1", "r2", "r3", "r4"], "");
    const again = BK.toggleRowPicked(back, "k", "r2", all);
    eq("第三次点 → 又取消（幂等可来回）", again.k, ["r1", "r3", "r4"], "");

    /* 反选 */
    const inv = BK.invertBucketRows(undefined, "k", all);
    eq("全参与时反选 → 空名单（一件不排）", inv.k, [], "全参与取反=全不参与");
    const inv2 = BK.invertBucketRows({ k: ["r1", "r3"] }, "k", all);
    eq("已选 {r1,r3} 反选 → {r2,r4}", inv2.k, ["r2", "r4"], "");
}

console.log("\n── 三、一维桶走同一判据（participatingOf）──");
{
    const wood = [
        { key: "木方|落叶松|2000*37*37", parts: [{ rid: "w1" }, { rid: "w2" }, { rid: "w3" }] },
        { key: "木方|松木|2000*30*30", parts: [{ rid: "w4" }] },
    ];
    const all = BK.participatingOf(wood, undefined);
    eq("未设置 → 全参与", all.picked.flatMap((g) => g.parts.map((p) => p.rid)), ["w1", "w2", "w3", "w4"], "");
    const cut = BK.participatingOf(wood, { rowSelection: { "木方|落叶松|2000*37*37": ["w1", "w3"] } });
    eq("名单含 w1/w3 → 只留这两行", cut.picked[0].parts.map((p) => p.rid), ["w1", "w3"], "与 pickRows 同一套语义");
    eq("勾选器（visible）行不裁", cut.visible[0].parts.length, 3, "");
    const ex = BK.participatingOf(wood, { excludedBuckets: ["木方|松木|2000*30*30"] });
    eq("排除桶 → 不参与、进 excluded", [ex.picked.length, ex.excluded.map((g) => g.key)], [1, ["木方|松木|2000*30*30"]], "");
}

console.log("\n── 四、端到端：反写只按落库 selectedRids，不看界面选择 ──");
{
    const P = await bundle("src/app/editor/business/flow/producers.ts", join(HERE, "_rs2.mjs"));
    const RR = await bundle("src/app/editor/business/reviewRows.ts", join(HERE, "_rs3.mjs"));
    const MR = await bundle("src/app/editor/business/layout/materialRules.ts", join(HERE, "_rs4.mjs"));
    /* ★ 用量账本：构造合法 ledger（rowHash 必须由 buildLedger 生成）*/
    const UL = await bundle("src/app/editor/business/layout/usageLedger.ts", join(HERE, "_rs5.mjs"));
    const ST = await bundle("scripts/lib/stampFingerprint.ts", join(HERE, "_rs6.mjs"));
    const COL = RR.COL;
    const COLS = RR.REVIEW_HEADERS.slice();
    const cells = (name, size, qty, u, rm) => {
        const r = new Array(COLS.length).fill("");
        r[COL.category] = "环保板材"; r[COL.name] = name; r[COL.size] = size; r[COL.qty] = qty;
        r[COL.utilization] = u; r[COL.remark] = rm;
        return r;
    };
    const key = MR.bucketKeyOf("环保板材", "松木指接板-12MM", "1220*2440*12");
    const producers = P.SOURCE_PRODUCERS;

    /* 核对表三行（r1/r2/r3），但这次排版只排了 r1、r2 */
    const reviewNode = {
        id: "review1",
        nodeType: "infinite-canvas.review",
        params: {
            protocolParams: { table: { columns: COLS, rowCards: [
                { rid: "r1", c: cells("松木指接板-12MM", "100*50", "2", "0.8", "(1220*2440*12)") },
                { rid: "r2", c: cells("松木指接板-12MM", "100*50", "3", "0.8", "(1220*2440*12)") },
                { rid: "r3", c: cells("松木指接板-12MM", "100*50", "9", "0.8", "(1220*2440*12)") },
            ] } },
            business: { role: "review", rows: [] },
        },
    };
    /*
     * ★ 2026-11-25 迁到「用量账本」契约（layout/usageLedger.ts）。
     *
     * 老写法给 result 挂 netUsage（按下标、已除过当时的 U）；新契约是 usageLedger：
     *   { v:2, sheetSpec, rows: { [rid]: LedgerRow & { rowHash } } }，反推走 solveFromLedger。
     *
     * 这里用真实的 ledgerRequestOf + buildLedger 构造账本 —— 因为 buildLedger 会用
     * ledgerRowHash(该行 c) 生成 rowHash，手搓 hash 必然对不上，会被判成 changed。
     *
     * AI[i] = 该行不含 U 的量（r1 2 件 / r2 3 件 / r3 9 件）；U 全 0.8
     *   → actualUsage_i = AI[i] ÷ 0.8（引擎通式），base_i = AI[i]。
     */
    const AI = { r1: 2, r2: 3, r3: 9 };
    const UU = 0.8;
    const rowByRid = {
        r1: { rid: "r1", c: cells("松木指接板-12MM", "100*50", "2", "0.8", "(1220*2440*12)") },
        r2: { rid: "r2", c: cells("松木指接板-12MM", "100*50", "3", "0.8", "(1220*2440*12)") },
        r3: { rid: "r3", c: cells("松木指接板-12MM", "100*50", "9", "0.8", "(1220*2440*12)") },
    };
    /* 按 rid 列表造账本：只把这几行当「已送出」，与排样参与行完全同源 */
    const mkLedger = (rids) => {
        const list = Array.isArray(rids) && rids.length ? rids : ["r1", "r2", "r3"];
        const sent = UL.ledgerRequestOf(list.map((r) => rowByRid[r]), list);
        /* 后端返回形状：LedgerRow[] —— base 不含 U，netUsage = base × U */
        const resp = {
            rows: list.map((r) => ({
                rid: r,
                ok: true,
                skipped: false,
                code: "ok",
                base: AI[r],
                netUsage: AI[r] * UU,
                actualUsage: AI[r],
                unit: "张",
                hollow: false,
                specMissing: false,
            })),
            sheetSpec: { lengthMm: 2440, widthMm: 1220 },
        };
        return UL.buildLedger(sent, resp);
    };
    const mkResult = (selectedRids) => ({
        category: "环保板材",
        name: "松木指接板-12MM",
        desc: "1220*2440*12",
        mode: "sheets",
        sheets: 1,
        sets: 1,
        stripWidth: 2440,
        costproPlateL: 2440,
        costproPlates: [{ usedMm: 600, utilization: 40, fillDensity: 70, nestLengthMm: 590 }],
        placements: [],
        /* ★ 用量账本：按 selectedRids 同一批行构造（与「哪个行参与排样」同源）*/
        usageLedger: mkLedger(selectedRids),
        ...(selectedRids ? { selectedRids } : {}),
    });
    /* ★ GB-16 P4：结果要带输入指纹才算数（没有 = 改造前的结果 = 过期）；stamp=false 模拟老结果 */
    const run = (result, uiSelection, { stamp = true, mutate } = {}) => {
        const layoutNode = {
            id: "layout1",
            nodeType: "infinite-canvas.nesting",
            params: { business: { role: "nesting", layout: {
                /* 界面选择故意与落库覆盖行不一致：反写必须只看落库的 */
                params: { binLength: 2440, binWidth: 1220, sets: 1, margin: 10, spacing: 10 },
                rowSelection: uiSelection,
                results: { [key]: result },
            } } },
        };
        const nodes = [reviewNode, layoutNode];
        const conns = [{ id: "c1", from: "review1", fromPort: "rows", to: "layout1", toPort: "rows" }];
        if (stamp) ST.stampFingerprints(nodes, conns);
        mutate?.(result);
        return producers.get("nesting")(layoutNode, { nodes, connections: conns, producers });
    };

    const only12 = run(mkResult(["r1", "r2"]), { [key]: ["r1", "r2", "r3"] });
    const allThree = run(mkResult(["r1", "r2", "r3"]), undefined);
    eq("只覆盖 r1/r2 → 产出 1 条建议", only12.length, 1, "");
    eq("覆盖 r1/r2 的 util ≠ 全三行的 util（分子真的被裁了）", only12[0]?.payload.util !== allThree[0]?.payload.util, true, `部分=${only12[0]?.payload.util} 全量=${allThree[0]?.payload.util}`);
    /* 只覆盖 r1/r2：净用量 = r1+r2 的实际用量；全量含 r3（9 件）→ 全量净用量更大 */
    eq("部分覆盖的 util 小于全量（少了 r3 的净用量）", only12[0]?.payload.util < allThree[0]?.payload.util, true, "★排了 2 行却按 3 行反写才是错的");
    eq("界面选择（三行）不影响结果 —— 只认落库覆盖行", run(mkResult(["r1", "r2"]), { [key]: ["r1"] })[0]?.payload.util, only12[0]?.payload.util, "改勾选没重排，数字不许飘");
    eq("全三行覆盖 → 1 条建议", allThree.length, 1, "");
    const legacy = run(mkResult(undefined), undefined, { stamp: false });
    eq("老结果（无输入指纹）→ 不产出利用率，报 stale 原因", legacy.map((s) => [s.payload.util, s.payload.issue?.code]), [[undefined, "stale"]], "GB-16 P4 D1");
    const gone = run(mkResult(["r1", "r2"]), undefined, { mutate: (r) => (r.inputFingerprint.parts = { ...r.inputFingerprint.parts, gone: "x" }) });
    eq("送排的零件不在了 → 不产出利用率（宁缺勿假）", gone.filter((s) => s.payload.util != null).length, 0, "");
    eq("送排的零件不在了 → 明确报 stale 原因并提示重排", gone.map((s) => s.payload.issue?.code === "stale" && /已不在本桶/.test(s.payload.issue.reason) && /重排/.test(s.payload.issue.reason)), [true], "");
}

console.log("\n── 五、源码级：过滤 owner 唯一 + 计算不读 pickerGroups ──");
{
    /* GB-16 P4：排版模型本体在 layout/model.ts */
    const q = readFileSync(join(ROOT, "src/app/editor/business/layout/model.ts"), "utf8");
    const w = readFileSync(join(ROOT, "src/app/editor/business/layout/useWood1D.ts"), "utf8");
    /* GB-16 P5：排版编排（组请求 / 落库）从 EditorStage 迁到 layout/service.ts */
    const st = readFileSync(join(ROOT, "src/app/editor/business/layout/service.ts"), "utf8");
    const pr = readFileSync(join(ROOT, "src/app/editor/business/flow/producers.ts"), "utf8");
    const ln = readFileSync(join(ROOT, "src/app/editor/business/nodes/layoutNode.tsx"), "utf8");

    eq("排样模型不自己裁行（只调 participatingOf）", /pickRows\(/.test(q) === false && (q.match(/participatingOf\(/g) ?? []).length, 2, "layout/model.ts：二维 + 一维各一次");
    eq("一维 hook 不再自己读上游 / 自己判参与", /sourcesAtPortsOf|isRowPicked|rowSelection/.test(w), false, "useWood1D.ts 只吃 model.woodGroups");
    eq("一维计算吃的是 planRows（woodPlanRowsOf 裁过）", /woodPlanRowsOf\(groups\)/.test(w) && /buildOneDPlan\(planRows/.test(w) && /buildWoodGroups\(planRows\)/.test(w), true, "");
    eq("一维面板判「有没有木方」看桶（含被排除的，全取消也不隐藏）", /model\.woodPickerGroups\.length \+ model\.woodExcludedGroups\.length > 0/.test(ln), true, "layoutNode.tsx");
    eq("producer 与卡同一个模型（一维也只吃 model.woodGroups）", /layoutModelFromSources\(/.test(pr) && /const woodPicked = model\.woodGroups;/.test(pr) && !/bucketRowsOf|participatingOf/.test(pr), true, "producers.ts");
    /*
     * ★ 2026-11-25：上游把「声明 + 内联」重构成了「先声明变量，再简写传对象」。
     *   新写法还多一个好处：同一个 selectedRids 也用来构造账本（ledgerRequestOf），
     *   所以「记账本的行」和「记 selectedRids 的行」天然同源。
     *   断言相应改成同时验这三件事，而不是死盯某一种写法。
     */
    eq(
        "落库记 selectedRids，来源是实际送排的行",
        /const selectedRids = \[\.\.\.new Set\(built\.ridByIndex\)\]/.test(st) &&
            /sentRids: selectedRids/.test(st) &&
            /^\s*selectedRids,$/m.test(st) &&
            /ledgerRequestOf\([^)]*selectedRids\)/.test(st),
        true,
        "不是界面值；且与账本同源",
    );
    eq("results 写入 selectedRids", /selectedRids: meta\.selectedRids,/.test(st), true, "");
    eq("反写按 result.selectedRids 过滤", /const sent = new Set\(\(result\.selectedRids \?\? \[\]\)\.map\(String\)\)/.test(pr) && /group\.rows\.filter\(\(r\) => sent\.has\(r\.rid\)\)/.test(pr), true, "producers.ts");
    eq("反写不回读界面 rowSelection", /rowSelection/.test(pr), false, "有就是第二处判定");
    eq("勾选器读 pickerGroups", /model\.pickerGroups\.find/.test(ln), true, "layoutNode.tsx");
    eq("改选择连带清该桶 results", /if \(nextResults\[key\]\) delete nextResults\[key\];/.test(ln), true, "同排除的规矩");
    eq("卡片不自己判参与（走 isRowPicked）", /isRowPicked\(rowSel, pickerGroup\.key, part\.rid\)/.test(ln), true, "");
    /* ★ 2026-11-15 用户要求：勾选交互与零部件列表做一起（不再单独开一块）*/
    eq("勾选框就在零部件行内（.layout-part-row 的首个子元素）", /layout-part-check/.test(ln), true, "layoutNode.tsx");
    eq("零部件列表读未裁行的桶（否则取消勾选会让行消失）", /pickerGroup\.parts\.map/.test(ln) && /pickerGroups\.find/.test(ln), true, "pickerGroup");
    eq("不再有独立的行选择折叠块", /参与排样的零件/.test(ln), false, "已并入「零部件」");
    const css = readFileSync(join(ROOT, "src/styles/canvas-app.css"), "utf8");
    eq("勾选框样式用项目令牌 accent-color", /\.layout-part-row > \.layout-part-check \{[\s\S]{0,240}accent-color: var\(--accent\)/.test(css), true, "对齐既有 checkbox 写法");
    eq("未勾选行有 is-off 视觉（勾选框本身不变淡）", /\.layout-part-row\.is-off > \.layout-part-check \{\s*opacity: 1;/.test(css), true, "否则看不出还能勾回来");
}

console.log(`\n[行级参与选择] 通过 ${pass} 条${fails.length ? `，❌ 失败 ${fails.length} 条` : "，全部通过 ✅"}`);
if (fails.length) process.exit(1);
