/**
 * diagnose-multibucket-util.mjs —— 多桶是否能同时产出反写建议（2026-11-15）
 *
 * 用户反馈：「变换卡只能接受第一次排版反写利用率过去（二维）」
 * 本脚本用**生产代码**跑一遍完整链路，回答：给两个桶都排过版，能产出几条 layoutUtil？
 *
 * 【为什么第一版诊断无效（记下来别再犯）】
 *   我以为核对表的行存在 `business.rows`（像 DXF 那样），于是造了 `{ c: [...] }`。
 *   实际 `rowsProducer` 读的是 `tableConfigOf(node).rowCards`
 *   → 而 `tableConfigOf` 取 **`params.table.rowCards`**（且要求同时有 `params.table.columns`）
 *   → 我的假数据没进这条路，rows 为 0 → groups 为 0 → 产出 0 条，
 *     于是错判成"产品只产一条"。**造测试数据必须照生产读取路径来**。
 */
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { existsSync, unlinkSync } from "node:fs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..");

async function bundle(entry, out) {
    execFileSync("npx", ["esbuild", join(ROOT, entry), "--bundle", "--platform=node", "--format=esm", "--external:react", "--external:react-dom", "--loader:.css=empty", `--outfile=${out}`], { cwd: ROOT, stdio: "pipe", shell: true });
    const m = await import(pathToFileURL(out).href + "?t=" + Date.now());
    if (existsSync(out)) unlinkSync(out);
    return m;
}

const P = await bundle("src/app/editor/business/flow/producers.ts", "_p.mjs");
const RR = await bundle("src/app/editor/business/reviewRows.ts", "_rr.mjs");
const MR = await bundle("src/app/editor/business/layout/materialRules.ts", "_mr.mjs");
const COL = RR.COL;
const COLS = RR.REVIEW_HEADERS.slice(); // 12 列表头（顺序 = COL 顺序）

const mkCells = (cat, name, size, qty, utilStr, remark) => {
    const r = new Array(COLS.length).fill("");
    r[COL.category] = cat;
    r[COL.name] = name;
    r[COL.size] = size;
    r[COL.qty] = qty;
    r[COL.utilization] = utilStr;
    r[COL.remark] = remark;
    return r;
};

/* 核对表节点：按**生产读取路径** params.table.{columns,rowCards} 造 */
const reviewNode = {
    id: "review1",
    nodeType: "infinite-canvas.review",
    params: {
        /* ★ 生产读取路径：tableConfigOf → protocolParamsOf(node) = node.params.protocolParams
           → 再取 .table（tableModel.ts:176 / :210）。第一版我写在 params.table 下，
             读出来恒为空 —— 这就是诊断一直产出 0 的原因。 */
        protocolParams: {
            table: {
                columns: COLS,
                rowCards: [
                { rid: "r1", c: mkCells("环保板材", "松木指接板-12MM", "100*50", "2", "0.8", "(1220*2440*12)") },
                    { rid: "r2", c: mkCells("环保板材", "松木指接板-15MM", "100*50", "2", "0.9", "(2440*1220*15)") },
                ],
            },
        },
        business: { role: "review", rows: [] },
    },
};

/* 两个桶的排版结果（键用生产 bucketKeyOf 算，保证与 producer 匹配）*/
const keyA = MR.bucketKeyOf("环保板材", "松木指接板-12MM", "1220*2440*12");
const keyB = MR.bucketKeyOf("环保板材", "松木指接板-15MM", "2440*1220*15");
const mkResult = (category, name, desc, sheets, usedMm) => ({
    category,
    name,
    desc,
    mode: "sheets",
    sheets,
    stripWidth: 2440,
    costproPlateL: 2440,
    costproPlates: [{ usedMm, utilization: 30, fillDensity: 70, nestLengthMm: usedMm }],
    placements: [],
});

const layoutNode = {
    id: "layout1",
    nodeType: "infinite-canvas.nesting",
    params: {
        business: {
            role: "nesting",
            layout: {
                params: { binLength: 2440, binWidth: 1220, sets: 1, margin: 10, spacing: 0 },
                results: {
                    [keyA]: mkResult("环保板材", "松木指接板-12MM", "1220*2440*12", 2, 1200),
                    [keyB]: mkResult("环保板材", "松木指接板-15MM", "2440*1220*15", 3, 1500),
                },
            },
        },
    },
};

const nodes = [reviewNode, layoutNode];
const connections = [{ id: "c1", from: "review1", fromPort: "rows", to: "layout1", toPort: "rows" }];
const producers = P.SOURCE_PRODUCERS;

/* ① 先确认行能被读出来 */
const rowSrc = producers.get("review")(reviewNode, { nodes, connections, producers });
console.log(`\n① 核对表产出 rows：${rowSrc.length} 条`);
for (const s of rowSrc) console.log(`   rid=${s.identity}  c[0..2]=${(s.payload.c || []).slice(0, 3).join(" / ")}`);

/* ② 再跑排版 producer，看产出几条 layoutUtil */
const out = producers.get("nesting")(layoutNode, { nodes, connections, producers });
console.log(`\n② 两个桶都排过版 → nestingProducer 产出 ${out.length} 条 layoutUtil：`);
for (const s of out) {
    const p = s.payload;
    console.log(`   · ${p.category} / ${p.name ?? "-"} / ${p.desc ?? "-"}  util=${Number(p.util).toFixed(4)} usage=${Number(p.usage).toFixed(3)}`);
}

/* ③ 结论 */
if (!rowSrc.length) {
    console.log("\n⚠ 行没读出来，本诊断无效（造数据结构不对）");
} else if (out.length === 2) {
    console.log("\n✅ 两个桶**都**产出了 → 数据层没问题，'只接受第一次'在别处（去重/渲染/连线）");
} else if (out.length === 1) {
    console.log("\n❌ 只产出 1 条 → 复现用户问题，问题在 producer 内部");
} else {
    console.log(`\n❌ 产出 ${out.length} 条`);
}
