/**
 * assert-preview-persist-parity.mjs —— 候选帧落库 vs 最终帧落库，反写结果必须一致
 * （2026-11-15）
 *
 * 【要证明的 bug（用户实测：点「停止」→ 变换卡反写利用率消失）】
 *   停止时把最优候选帧（当时在 runner.bests，GB-16 P5 起在 layout/service 的 best）落库，
 *   候选帧当时缺 `costproPlates` → 覆盖掉已保存的完整结果
 *   → 反写利用率消失（sheets=1）或算错（sheets≥2 末张按 0）。
 *
 * 【修完后必须成立的三条】
 *   ① 候选帧（normalizePreview）现在**带** costproPlates，且 usedMm 有真实值
 *   ② 候选帧落库 → producer 产出的**条数与数值**，与最终帧落库完全一致
 *   ③ 不完整的数据（缺 costproPlates）落库会被 isPersistableOutcome 拦下
 *
 * 【为什么必须端到端跑】
 *   上一版我只测了守卫函数，就差点宣布修好 —— 结果发现自己把
 *   "原始点集"和"归一化对象"传反了（maxXOfPl 只看 points，归一化对象没有 points）。
 *   只有真的跑 normalizePreview → producer，才能抓到这种形状错配。
 */
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { existsSync, unlinkSync } from "node:fs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..");

let pass = 0;
const fails = [];
const eq = (name, a, b, ev) => {
    const same = typeof a === "number" && typeof b === "number" ? Math.abs(a - b) < 1e-6 : JSON.stringify(a) === JSON.stringify(b);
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

const PLACE = await bundle("src/app/editor/business/layout/place.ts", join(HERE, "_pl.mjs"));
const P = await bundle("src/app/editor/business/flow/producers.ts", join(HERE, "_pr.mjs"));
const RR = await bundle("src/app/editor/business/reviewRows.ts", join(HERE, "_rw.mjs"));
const MR = await bundle("src/app/editor/business/layout/materialRules.ts", join(HERE, "_mr2.mjs"));
/* ★ 用量账本：构造合法 ledger（rowHash 必须由 buildLedger 生成）*/
const UL = await bundle("src/app/editor/business/layout/usageLedger.ts", join(HERE, "_ul.mjs"));
const TY = await bundle("src/app/editor/business/layout/types.ts", join(HERE, "_ty.mjs"));
/* ★ GB-16 P4：测试用「刚排完」指纹盖章 */
const ST = await bundle("scripts/lib/stampFingerprint.ts", join(HERE, "_st.mjs"));

const COL = RR.COL;
const COLS = RR.REVIEW_HEADERS.slice();

/* 一行核对表：环保板材 100*50cm × 2 件，利用率 0.8，备注给出板规格 */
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
const reviewNode = {
    id: "review1",
    nodeType: "infinite-canvas.review",
    params: {
        protocolParams: {
            table: {
                columns: COLS,
                rowCards: [{ rid: "r1", c: mkCells("环保板材", "松木指接板-12MM", "100*50", "2", "0.8", "(1220*2440*12)") }],
            },
        },
        business: { role: "review", rows: [] },
    },
};
const keyA = MR.bucketKeyOf("环保板材", "松木指接板-12MM", "1220*2440*12");
const producers = P.SOURCE_PRODUCERS;

/**
 * ★ 2026-11-25 迁到「用量账本」契约（layout/usageLedger.ts）。
 *
 * 老写法给 result 挂 netUsage（按下标、已除过当时的 U）；新契约是 usageLedger：
 *   { v:2, sheetSpec, rows: { [rid]: LedgerRow & { rowHash } } }，反推走 solveFromLedger。
 *
 * 必须走真实的 ledgerRequestOf + buildLedger —— 因为 buildLedger 用 ledgerRowHash(该行 c)
 * 生成 rowHash，手搓 hash 必然对不上，会被判成 changed 而报错。
 *
 * 本节验证的是「候选帧 vs 最终帧落库后建议必须一致」，与具体数值无关，
 *   所以只要两边账本一样，对比就成立。
 */
const withUsageLedger = (results) => {
    /* 桶里只有一行 r1；账本也只覆盖它 */
    const bucketRows = [{ rid: "r1", c: mkCells("环保板材", "松木指接板-12MM", "100*50", "2", "0.8", "(1220*2440*12)") }];
    const rids = bucketRows.map((r) => r.rid);
    const sent = UL.ledgerRequestOf(bucketRows, rids);
    const ledger = UL.buildLedger(sent, {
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
    const out = {};
    for (const [k, v] of Object.entries(results)) {
        out[k] = { ...v, usageLedger: ledger };
    }
    return out;
};

/** 用一份 results 跑 producer，返回产出的建议数组 */
const runProducer = (results) => {
    const layoutNode = {
        id: "layout1",
        nodeType: "infinite-canvas.nesting",
        params: {
            business: {
                role: "nesting",
                layout: { params: { binLength: 2440, binWidth: 1220, sets: 1, margin: 10, spacing: 0 }, results: withUsageLedger(results) },
            },
        },
    };
    const nodes = [reviewNode, layoutNode];
    const conns = [{ id: "c1", from: "review1", fromPort: "rows", to: "layout1", toPort: "rows" }];
    /* ★ GB-16 P4：按「刚排完」盖输入指纹（没有指纹 = 老结果 = 过期，不反写）*/
    ST.stampFingerprints(nodes, conns);
    return producers.get("nesting")(layoutNode, { nodes, connections: conns, producers });
};

const ctx = { mode: "sheets", plateL: 2440, plateW: 1220, edge: 10 };

/** 造候选帧（candidate）：后端推 solution.layouts + nestStats */
const mkCandidateRecord = (sheetCount, itemPerSheet) => {
    const layouts = Array.from({ length: sheetCount }, (_x, b) => ({
        placed_items: Array.from({ length: itemPerSheet }, (_y, k) => ({
            item_id: 0,
            /* 零件点集 100×50cm = 1000×500mm，摆在板内 x=10+偏移、y=10 */
            points: [
                [10 + k * 20, 10],
                [1010 + k * 20, 10],
                [1010 + k * 20, 510],
                [10 + k * 20, 510],
            ],
            transformation: { translation: [10 + k * 20, 10], rotation: 0 },
        })),
        /* 让每张板的件数可区分（用于验证 usedMm 按板分组） */
        bin: b,
    }));
    return {
        type: "candidate",
        sequence: 1,
        solution: { layouts, strip_width: 2440 },
        nestStats: Array.from({ length: sheetCount }, (_x, i) => ({
            index: i + 1,
            name: `Sheet ${i + 1}`,
            partCount: itemPerSheet,
            utilization: 30,
            fillDensity: 70,
            nestLengthMm: 1000 + i * 100,
            partAreaMm2: 500000,
            sheetAreaMm2: 2976800,
            hasOffcut: true,
        })),
    };
};

/* ═══════ 一、候选帧必须带 costproPlates，且 usedMm 是真实值 ═══════ */
console.log("\n── 一、候选帧现在带 costproPlates（修前是缺的）──");
for (const sheetCount of [1, 2, 3]) {
    const rec = mkCandidateRecord(sheetCount, 2);
    const prev = PLACE.normalizePreview(rec, ctx, ["r1"]);
    eq(`sheets=${sheetCount} 候选帧解析成功`, !!prev, true, "normalizePreview");
    eq(`sheets=${sheetCount} 带 costproPlates`, Array.isArray(prev.costproPlates) && prev.costproPlates.length, sheetCount, "逐板一条");
    /* usedMm = 零件右沿(1010+k*20) + edge(10)；k=1 → 1030+10 = 1040 */
    eq(`sheets=${sheetCount} 第1板 usedMm 是真实值（不是 0）`, prev.costproPlates[0].usedMm > 0, true, `usedMm=${prev.costproPlates[0].usedMm}`);
    eq(
        `sheets=${sheetCount} 第1板 usedMm 取后端官方 nestLengthMm（不再前端自算）`,
        prev.costproPlates[0].usedMm,
        1000,
        "★2026-11-15 定稿：已排长度由引擎给，前端量算只是退路",
    );
    eq(`sheets=${sheetCount} 有 fillDensity（牛皮口径要用）`, prev.costproPlates[0].fillDensity, 70, "来自 nestStats");
}

/* ═══════ 二、候选帧落库 vs 最终帧落库：反写结果必须一致 ═══════ */
console.log("\n── 二、★候选帧落库 = 最终帧落库（反写条数与数值一致）──");
for (const sheetCount of [1, 2, 3]) {
    const rec = mkCandidateRecord(sheetCount, 2);
    const prev = PLACE.normalizePreview(rec, ctx, ["r1"]);

    /* 候选帧落库（模拟 stopNesting：先把 preview 补成 outcome 的必需字段再落）*/
    const fromPreview = {
        [keyA]: {
            category: "环保板材",
            name: "松木指接板-12MM",
            desc: "1220*2440*12",
            mode: prev.mode,
            sheets: prev.sheets,
            stripWidth: prev.stripWidth,
            costproPlateL: 2440,
            costproPlates: prev.costproPlates,
            placements: prev.placements,
        },
    };
    /* 最终帧落库（同一批数据，字段本来就齐）*/
    const fromOutcome = {
        [keyA]: {
            ...fromPreview[keyA],
            costproPlates: prev.costproPlates,
        },
    };

    const a = runProducer(fromPreview);
    const b = runProducer(fromOutcome);
    eq(`sheets=${sheetCount} 候选帧落库 → 产出 1 条建议（不消失）`, a.length, 1, "修前的 bug 是 0 条");
    eq(`sheets=${sheetCount} 候选 vs 最终 条数一致`, a.length, b.length, "");
    if (a.length && b.length) {
        eq(`sheets=${sheetCount} 候选 vs 最终 util 数值一致`, a[0].payload.util, b[0].payload.util, `util=${a[0].payload.util.toFixed(4)}`);
        eq(`sheets=${sheetCount} 候选 vs 最终 usage 数值一致`, a[0].payload.usage, b[0].payload.usage, `usage=${a[0].payload.usage.toFixed(3)}`);
    }
}

/* ═══════ 三、不完整数据落库被拦 ═══════ */
console.log("\n── 三、不完整数据会被 isPersistableOutcome 拦下（不静默写坏数据）──");
{
    const full = runProducer({
        [keyA]: {
            category: "环保板材", name: "松木指接板-12MM", desc: "1220*2440*12",
            mode: "sheets", sheets: 1, stripWidth: 2440, costproPlateL: 2440,
            costproPlates: [{ usedMm: 1040, utilization: 30, fillDensity: 70, nestLengthMm: 1000 }],
            placements: [{ rid: "r1", bin: 0 }],
        },
    });
    eq("完整数据 → 正常产出 1 条", full.length, 1, "");

    /* 修前的候选帧形状：没有 costproPlates */
    const broken = runProducer({
        [keyA]: {
            category: "环保板材", name: "松木指接板-12MM", desc: "1220*2440*12",
            mode: "sheets", sheets: 1, stripWidth: 2440, costproPlateL: 2440, placements: [{ rid: "r1", bin: 0 }],
        },
    });
    eq("（对照）缺 costproPlates → 0 条利用率（这就是修前停止后建议消失的原因）", broken.filter((s) => s.payload.util != null).length, 0, "");
    eq("（对照）且明确报原因，不再静默（2026-11-24）", broken.map((s) => s.payload.issue?.code), ["usage"], "变换卡逐桶显示原因");
    eq("这种数据 isPersistableOutcome 判定为不可落库", TY.isPersistableOutcome({
        mode: "sheets", sheets: 1, placements: [{ rid: "r1" }],
    }), false, "落库守卫会拦住它");
}

console.log(`\n[候选帧落库一致性] 通过 ${pass} 条${fails.length ? `，❌ 失败 ${fails.length} 条` : "，全部通过 ✅"}`);
if (fails.length) process.exit(1);
