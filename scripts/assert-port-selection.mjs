/**
 * assert-port-selection.mjs —— 挑端口唯一实现的断言（2026-11-14）
 *
 * 【测的是什么】business/connectionSnap.ts 的 `pickLinkPorts`
 *   判据 = 类型兼容（portCompatibility）AND 目标口 accepts 含上游角色。
 *
 * 【为什么必须单独测】
 *   本轮查出"同一件事三处三样"：吸附候选看契约、拖线只看类型、
 *   右键新建下游干脆抓 inputs[0]。后果是 DXF 的几何被塞进「排样数据」口 →
 *   排版缺几何。现在三处统一走 pickLinkPorts —— **它是唯一判据，
 *   它错了三处一起错**，所以必须有断言钉住。
 *
 * 【关键做法：用真实规格表，不造假数据】
 *   直接 import BUSINESS_NODE_SPECS（nodes/index.tsx）与 BUSINESS_ROLE_OF_TYPE，
 *   端口清单来自画布真正的那份声明。这样"规格改了但断言没跟上"会被立刻抓到；
 *   若我自己手写假端口，测的只是我的假想。
 */
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";
import { existsSync, unlinkSync } from "node:fs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..");

async function bundle(rel, out) {
    execFileSync("npx", ["esbuild", join(ROOT, rel), "--bundle", "--platform=node", "--format=esm", "--external:react", "--external:react-dom", "--loader:.css=empty", `--outfile=${out}`], {
        cwd: ROOT,
        stdio: "pipe",
        shell: true,
    });
    const mod = await import(pathToFileURL(out).href);
    if (existsSync(out)) unlinkSync(out);
    return mod;
}

const SNAP = await bundle("src/app/editor/business/connectionSnap.ts", join(HERE, "_snap.mjs"));
const NODES = await bundle("src/app/editor/business/nodes/index.tsx", join(HERE, "_nodes.mjs"));
const FLOW = await bundle("src/app/editor/business/businessFlow.ts", join(HERE, "_flow.mjs"));

const pickLinkPorts = SNAP.pickLinkPorts;
const ROLE = FLOW.BUSINESS_ROLE_OF_TYPE;

/** 按 nodeType 从真实规格表取端口声明 */
const specs = new Map();
for (const s of NODES.BUSINESS_NODE_SPECS) {
    specs.set(s.definition.type, {
        inputs: s.definition.inputs ?? [],
        outputs: s.definition.outputs ?? [],
    });
}
const T = {
    product: "infinite-canvas.product-image",
    template: "infinite-canvas.template-image",
    dxf: "infinite-canvas.dxf",
    review: "infinite-canvas.review",
    sheet: "infinite-canvas.sheet",
    contour: "infinite-canvas.contour",
    nesting: "infinite-canvas.nesting",
    transform: "infinite-canvas.transform",
    bom: "infinite-canvas.bom",
};

/** 挑一次：上游 → 下游（不带 hint，模拟"拖到卡片本体/新建下游"）*/
const pick = (from, to, hint) =>
    pickLinkPorts(from, to, specs.get(from)?.outputs ?? [], specs.get(to)?.inputs ?? [], hint);

const results = [];
let group = "";
const setGroup = (g) => {
    group = g;
};
const eq = (actual, expected, label, src = "") =>
    results.push({ group, label, pass: JSON.stringify(actual) === JSON.stringify(expected), actual, expected, src });
const ok = (cond, label, src = "") => results.push({ group, label, pass: !!cond, src });

/* ══════════ 一、★本轮修的那个 bug：DXF 进排版必须落几何口 ══════════ */
setGroup("一、DXF → 排版（原 bug：几何被塞进排样数据口）");
{
    const p = pick(T.dxf, T.nesting);
    eq(p?.toPort, "parts", "★不带 hint 时也必须落到「零件几何」口（不是 inputs[0]=排样数据）", "用户实测问题的正解");
    eq(p?.fromPort, "parts", "★源口 = DXF 的「裁片几何」输出口（形态交集生效）", "第 3 步：outputs.sourceKinds");
    ok(p?.toPort !== "rows", "★绝不能落 rows（那是数据口，收了会重复计行）", "");
    /*
     * ✅ 2026-11-14 路线图第 3 步已完成，源口从 "rows" 修正为 "parts"。
     *   靠的是两个声明对上：DXF 的 parts 口产 sourceKind "dxf"（panelNodes.tsx），
     *   排版 parts 口要 ["dxf","parts"]（layoutNodes.tsx），
     *   pickLinkPorts 第 ③ 道门做形态交集才把它筛出来。
     *   （此前只会按类型兼容，`rows(table)→parts(json)` 也通，所以先命中了行口。）
     */
}

/* ══════════ 二、契约（accepts）真的有约束力 ══════════ */
setGroup("二、accepts 有约束力（原来只管吸附、不管落点）");
{
    /* 排版 rows 口 accepts = [review, sheet, transform]，不含 dxf → DXF 进不去 */
    const p = pick(T.dxf, T.nesting, { toPort: "rows" });
    ok(p === null || p.toPort !== "rows", "★指定要落 rows 但契约不收 dxf → 不塞进去", "pickLinkPorts 的 allowed()");
    /* 反过来：核对表进 rows 是合法的 */
    eq(pick(T.review, T.nesting)?.toPort, "rows", "核对表 → 排样数据口（正常路径不受影响）", "");
    /* 用料表 / 变换同理 */
    eq(pick(T.sheet, T.nesting)?.toPort, "rows", "用料表 → 排样数据口", "");
    eq(pick(T.transform, T.nesting)?.toPort, "rows", "变换 → 排样数据口", "");
    /* 轮廓的几何进 parts */
    eq(pick(T.contour, T.nesting)?.toPort, "parts", "轮廓 → 零件几何口", "");
}

/* ══════════ 三、类型不兼容时不能硬塞 ══════════ */
setGroup("三、类型兼容仍是第一道门");
{
    /*
     * ★ 2026-12-09 规格变更（用户口径：这条链「完全不用」）：
     *   产品主图的 `image` 出口已删（它没有接收方），模板图片的 `product` 入口也删了
     *   （它从来没有消费者，模板图数据全部来自自己的附件）。
     *   所以「产品主图 → 模板图片」现在应当**连不上** —— 旧断言（期望连上）已过时。
     */
    ok(pick(T.product, T.template) === null, "★产品主图 → 模板图片：两侧端口都已删，不该连上", "imageNodes.tsx / 2026-12-09");
    /* 产品主图现在唯一出口是 image / spec → 按目标卡落到对应口 */
    eq(pick(T.product, T.transform)?.toPort, "product", "产品主图 → 变换：落到 product 口（给原始规格）", "product.spec");
    eq(pick(T.product, T.bom)?.toPort, "image", "产品主图 → BOM：落到「产品主图」图片口", "media.image");
    /* 核对表 → 产品主图：产品主图没有入口 → 应当无合法端口 */
    ok(pick(T.review, T.product) === null, "上游再合法，目标卡没有入口就不建线", "");
    /* 排版 → 核对表：核对表 rows 口 accepts=[template,dxf]，不含 nesting → 不收 */
    ok(pick(T.nesting, T.review) === null, "★排版连回核对表被契约拒绝（角色不在 accepts 里）", "connectionSnap contractOfType");
}

/* ══════════ 四、hint 语义（用户明确指定的口优先）══════════ */
setGroup("四、用户指定的口优先");
{
    const p = pick(T.dxf, T.nesting, { fromPort: "parts", toPort: "parts" });
    eq(p, { fromPort: "parts", toPort: "parts" }, "双方都指定且合法 → 完全尊重用户", "");
    const q = pick(T.dxf, T.nesting, { fromPort: "rows" });
    ok(q !== null, "指定源口但目标口不收 → 自动换一对而不是失败", "");
    ok(q?.toPort === "parts", "换到的目标口必须是合法的（parts）", "");
    const r = pick(T.review, T.nesting, { fromPort: "不存在的口" });
    ok(r?.fromPort === "rows", "指定了不存在的源口 → 回落到挑合法的一对（不静默用空串）", "");
}

/* ══════════ 五、真实规格表的自检（防止有人改规格忘了改这里）══════════ */
setGroup("五、规格表现状（改动会被抓到）");
{
    const nestingRowsAccepts = SNAP.contractOfType(T.nesting).get("rows") ?? [];
    eq([...nestingRowsAccepts].sort(), ["review", "sheet", "transform"], "排版 rows 口的 accepts 清单", "layoutNodes.tsx:73");
    const nestingPartsAccepts = SNAP.contractOfType(T.nesting).get("parts") ?? [];
    eq([...nestingPartsAccepts].sort(), ["contour", "dxf"], "排版 parts 口的 accepts 清单", "layoutNodes.tsx:74");
    const contourRowsAccepts = SNAP.contractOfType(T.contour).get("rows") ?? [];
    eq([...contourRowsAccepts].sort(), ["review", "sheet", "transform"], "轮廓 rows 口不收 dxf（撤销那次错误改动）", "contourNodes.tsx");
    ok(Object.keys(ROLE).length >= 8, `角色映射覆盖 ${Object.keys(ROLE).length} 类节点`, "businessFlow.ts:78");
}

/* ══════════ 输出 ══════════ */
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
console.log(`\n[挑端口] ${results.length} 条断言，通过 ${results.length - failed.length} 条${failed.length ? `，❌ ${failed.length} 条` : "，全部通过 ✅"}`);
if (failed.length) process.exit(1);
