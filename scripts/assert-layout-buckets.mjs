/**
 * assert-layout-buckets.mjs —— 排版端口合并与分桶排除断言（13 条）
 *
 * 覆盖两件事（2026-11-14 用户定稿）：
 *   ① 端口语义合并：rows（核对表）+ sheet（用料表）是**同一套 12 列行**，
 *      读侧合并取并集并按来源身份去重 —— 连哪个口都该出数据（老画布 toPort:"sheet" 兼容）
 *   ② 分桶排除：用户可把桶"删掉"（不参与排版/反推），判定只在 layoutModelOf 一处
 */
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";
import { existsSync, unlinkSync } from "node:fs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..");

async function bundle(rel, out) {
    execFileSync("npx", ["esbuild", join(ROOT, rel), "--bundle", "--platform=node", "--format=esm", `--outfile=${out}`], {
        cwd: ROOT,
        stdio: "pipe",
        shell: true,
    });
    const mod = await import(pathToFileURL(out).href);
    if (existsSync(out) && !process.env.KEEP_PEN) unlinkSync(out);
    return mod;
}

const B = await bundle("src/app/editor/business/layout/buckets.ts", join(HERE, "_buckets.mjs"));
const S = await bundle("src/app/editor/business/flow/source.ts", join(HERE, "_source.mjs"));
const R = await bundle("src/app/editor/business/layout/materialRules.ts", join(HERE, "_rules.mjs"));

const results = [];
let group = "";
const setGroup = (g) => {
    group = g;
};
const eq = (a, b, label, src = "") =>
    results.push({ group, label, pass: JSON.stringify(a) === JSON.stringify(b), actual: a, expected: b, src });
const ok = (cond, label, src = "") => results.push({ group, label, pass: !!cond, src });

/* ══════════════ 一、分桶排除（7 条）══════════════ */
setGroup("一、分桶排除");
{
    const groups = [{ key: "a" }, { key: "b" }, { key: "c" }];
    eq(B.filterBuckets(groups, undefined).length, 3, "没排除任何桶 → 原样全给", "types.BusinessLayout.excludedBuckets");
    eq(
        B.filterBuckets(groups, ["b"]).map((g) => g.key),
        ["a", "c"],
        "★排除一个桶 → 从参与排样集合里移除",
        "用户 2026-11-14",
    );
    ok(B.filterBuckets(groups, []) === groups, "空名单不制造新数组（省一次拷贝）", "");
    eq(B.toggleExcluded(undefined, "x"), ["x"], "从无到有：加入排除名单", "");
    eq(B.toggleExcluded(["x", "y"], "x"), ["y"], "★再点一次 → 移出（可恢复）", "toggle 语义");
    eq(B.toggleExcluded(["y"], "z"), ["y", "z"], "新排除项追加在末尾（顺序稳定）", "");
    eq([B.isExcluded(["q"], "q"), B.isExcluded(["q"], "w"), B.isExcluded(undefined, "q")], [true, false, false],
        "isExcluded 判据正确（未传名单即未排除）", "");
}

/* ══════════════ 二、端口合并取数（5 条）══════════════ */
setGroup("二、端口合并（rows + sheet）");
{
    /* 造三条来源：一张表连 rows、一张表连 sheet、一条几何连 parts */
    const rowsSrc = { fromNodeId: "sheet-1", fromPort: "", sourceKind: "rows", identity: "r1", toPort: "rows" };
    const sheetSrc = { fromNodeId: "review-1", fromPort: "", sourceKind: "rows", identity: "r2", toPort: "sheet" };
    const partSrc = { fromNodeId: "dxf-1", fromPort: "", sourceKind: "parts", identity: "p1", toPort: "parts" };
    const all = [rowsSrc, sheetSrc, partSrc];

    const merged = S.sourcesOfPorts(all, S.LAYOUT_ROW_PORTS);
    eq(merged.length, 2, "★rows + sheet 两个口的行都取到（连线落在哪个口都有数据）", "source.ts:sourcesOfPorts");
    eq(merged.map((s) => s.identity), ["r1", "r2"], "两条行来源都保留，parts 口不被混入", "D2：按口取，不串味");

    /* 同一张表的同一行同时连到两个口 → 只能算一次（否则件数翻倍）*/
    const dup = [
        { ...rowsSrc, toPort: "rows" },
        { ...rowsSrc, toPort: "sheet" },
    ];
    eq(S.sourcesOfPorts(dup, S.LAYOUT_ROW_PORTS).length, 1, "★同一来源同时连两口 → 按身份去重（不重复计件）", "去重键不含 toPort");
    eq(S.sourcesOfPorts(all, ["parts"]).length, 1, "只取 parts 口时行数据不混入", "按口隔离仍成立");
    ok(
        S.LAYOUT_ROW_PORTS.includes("rows") && S.LAYOUT_ROW_PORTS.includes("sheet"),
        "★口清单常量含新口与旧口（旧口是为老画布兼容，见注释）",
        "source.ts:LAYOUT_ROW_PORTS",
    );
}

/* ══════════════ 三、两者组合（1 条）══════════════ */
setGroup("三、组合");
{
    /* 排除名单按**桶键**存，与来源身份无关：换了一张表但键相同 → 仍然排除（用户意图是"这类料不排"）*/
    const groups = [{ key: "环保板材|9MM|2400*1220" }, { key: "海绵|25D|2000*1500" }];
    const kept = B.filterBuckets(groups, ["环保板材|9MM|2400*1220"]);
    eq(kept.map((g) => g.key), ["海绵|25D|2000*1500"], "★桶键稳定（类别|名称|描述）→ 换来源也保持排除状态", "materialRules.bucketKeyOf");
}

/* ══════════════ 四、一维/二维路由的判据（3 条）══════════════ */
setGroup("四、类别路由判据（二维排掉木方）");
{
    /*
     * 端口合并后，一维/二维不再靠端口区分，改由**类别**路由：
     *   · layoutModelOf（二维分桶）里 isNestable2D(kind) 为假 → 跳过并计入 skippedRows
     *   · 一维/二维/未识别的路由只在 layout/bucketing 做一次（GB-16 P3）
     * 所以这条判据是路由的唯一依据，必须钉住（判错 = 木方进二维变假桶，或缺几何）。
     */
    eq(R.materialKindOf("木方"), "wood", "★木方判为 wood（二维跳过它，走一维）", "materialRules.ts:95");
    ok(R.materialKindOf("环保板材") !== "wood", "环保板材不是 wood（正常进二维）", "");
    ok(R.materialKindOf("海绵") !== "wood", "海绵不是 wood（正常进二维）", "");
}

/* ══════════════ 四之二、二维白名单（8 条）══════════════ */
setGroup("四之二、二维排样白名单 isNestable2D");
{
    /*
     * 用户 2026-11-14："有些数据根本不用排样、或者根本排不了样，要怎么控制。"
     * 自动层的答案 = 白名单：二维只吃"面上的料"，其余默认不排。
     */
    eq(
        ["board", "sponge", "leather", "fabric"].map((k) => R.isNestable2D(k)),
        [true, true, true, true],
        "★四种面料的料种都能进二维（板材/海绵/牛皮/革布）",
        "materialRules.isNestable2D",
    );
    eq(
        ["wood", "generic"].map((k) => R.isNestable2D(k)),
        [false, false],
        "★木方与五金/杂项不进二维",
        "wood 走一维；generic 压根不排",
    );
    /* GB-16 P3：排样方式由注册表给（nestMethodOf），isNestableAny 已删 */
    eq(R.nestMethodOf("wood"), "1d", "木方走一维（注册表 method = 1d）", "materialRules.nestMethodOf");
    eq(R.nestMethodOf("generic"), "none", "★五金/杂项不需要任何排样（method = none）", "materialRules.nestMethodOf");
    eq(R.materialKindOf("某新料"), "unknown", "★D10 不认识的类别 = unknown（单独成桶标红，不再算五金）", "materialRules.materialKindOf");
    eq(
        ["打孔枪钉", "螺丝", "拉手", "脚", "五金件"].map((c) => R.isNestable2D(R.materialKindOf(c))),
        [false, false, false, false, false],
        "★真实五金类别（枪钉/螺丝/拉手/脚）一律判为不排样",
        "用户截图里的行",
    );
    eq(
        ["环保板材", "海绵", "头层牛皮", "人造革", "封板", "辅布"].map((c) => R.isNestable2D(R.materialKindOf(c))),
        [true, true, true, true, true, true],
        "★真实面料类别一律能进二维（含封板/辅布等同义写法）",
        "materialKindOf 正则 :91-94",
    );
    eq(
        R.isNestable2D("unknown-kind"),
        false,
        "白名单原则：不认识的料种返回 false（默认不排，误排代价更大）",
        "materialRules.isNestable2D",
    );
}

/* ══════════════ 五、边界（2 条）══════════════ */
setGroup("五、边界");
{
    eq(S.sourcesOfPorts([], S.LAYOUT_ROW_PORTS), [], "空来源 → 空结果（不抛）", "");
    eq(
        S.sourcesOfPorts([{ fromNodeId: "x", fromPort: "", sourceKind: "rows", identity: "i", toPort: "unknown" }], S.LAYOUT_ROW_PORTS),
        [],
        "未知端口（如已摘掉的 sheet 之外的乱值）→ 不误取",
        "",
    );
}

/* ══════════════ 输出 ══════════════ */
const failed = results.filter((r) => !r.pass);
let last = "";
for (const r of results) {
    if (r.group !== last) {
        console.log(`\n── ${r.group} ──`);
        last = r.group;
    }
    const d = r.pass ? "" : `\n      期望：${JSON.stringify(r.expected)}\n      实际：${JSON.stringify(r.actual)}`;
    console.log(`  ${r.pass ? "✅" : "❌"} ${r.label}${r.src ? `  [${r.src}]` : ""}${d}`);
}
console.log(
    `\n[排版·端口与分桶] ${results.length} 条断言，通过 ${results.length - failed.length} 条${failed.length ? `，❌ ${failed.length} 条` : "，全部通过 ✅"}`,
);
if (failed.length) process.exit(1);
