/**
 * assert-product-spec.mjs —— 产品规格链路断言（2026-12-09 定稿版）
 *
 * 【当前设计】
 *   产品主图卡两个出口：
 *     · 「产品主图」= 图片（media.image）→ BOM 卡（导出嵌图）；payload 顺带一份 spec
 *     · 「产品规格」= 规格数据（product.spec）→ 变换卡（提供原始规格做加减）
 *   变换卡：收原始规格 → 输出行时把**加减后的规格**挂进每行 payload 的 spec
 *   BOM 卡：入口只有「数据」+「产品主图」两根线
 *     · 抬头规格 = 行里带的（改后值）优先，其次图片里带的（原始值）
 *
 * 【覆盖的边界】
 *   ① 接了变换卡 → 抬头是**改后**尺寸
 *   ② 没接变换卡、直接用料表連 BOM → 抬头用图片里那份**原始**规格（不会空）
 *   ③ 两处都有 → 行内（改后）优先
 *   ④ 两处都没有 → 留空，不回退画布级 meta
 *   ⑤ 内置卡不得凭空长出插件端口
 */
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";
import { existsSync, unlinkSync } from "node:fs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..");

async function bundle(rel, out) {
    execFileSync(
        "npx",
        ["esbuild", join(ROOT, rel), "--bundle", "--platform=node", "--format=esm",
            "--external:react", "--external:react-dom", "--loader:.css=empty", `--outfile=${out}`],
        { cwd: ROOT, stdio: "pipe", shell: true },
    );
    const mod = await import(pathToFileURL(out).href);
    if (existsSync(out)) unlinkSync(out);
    return mod;
}

const SPEC_MOD = await bundle("src/app/editor/business/productSpecOf.ts", join(HERE, "_ps.mjs"));
const PROD_MOD = await bundle("src/app/editor/business/flow/producers.ts", join(HERE, "_prod.mjs"));
const SPECS_MOD = await bundle("src/app/editor/business/nodes/index.tsx", join(HERE, "_specs.mjs"));
const DEF_MOD = await bundle("src/app/editor/nodeDefinition.ts", join(HERE, "_def.mjs"));
const SNAP_MOD = await bundle("src/app/editor/business/connectionSnap.ts", join(HERE, "_snap.mjs"));

const { productSpecOf, productSpecFromRows, productSpecFromImage, productSpecTextOf } = SPEC_MOD;
const { SOURCE_PRODUCERS } = PROD_MOD;
const { BUSINESS_NODE_SPECS } = SPECS_MOD;
const { definitionOfNode, definitionOfNodeType, isBusinessNodeType } = DEF_MOD;
const { upstreamPortsOf, downstreamPortsOf } = SNAP_MOD;

let pass = 0;
let fail = 0;
const ok = (name, cond, extra) => {
    if (cond) { pass += 1; return; }
    fail += 1;
    console.log(`  ✗ ${name}${extra === undefined ? "" : "  " + JSON.stringify(extra)}`);
};
const eq = (name, actual, expected) => ok(name, JSON.stringify(actual) === JSON.stringify(expected), { actual, expected });

const producePNG = SOURCE_PRODUCERS.get("product-image");
const produceTPL = SOURCE_PRODUCERS.get("template-image");
const produceTR = SOURCE_PRODUCERS.get("transform");

const SPEC_A = { name: "左单", productSpec: "左单", productSize: "300*100*90", sizeM: "3米", category: "休闲沙发" };

/** 产品主图节点 */
const pi = (id, opts = {}) => ({
    id,
    nodeType: "infinite-canvas.product-image",
    params: { business: { role: "product", ...(opts.path ? { attachment: { path: opts.path, mimeType: "image/png" } } : {}), ...(opts.spec ? { spec: opts.spec } : {}) } },
});
/** 变换节点（默认加 20）*/
const tr = (id, ops = [{ type: "adjustSize", delta: 20 }]) => ({
    id,
    nodeType: "infinite-canvas.transform",
    params: { business: { role: "transform", transform: { ops } } },
});
const conn = (from, to, fromPort, toPort) => ({ id: `${from}->${to}`, from, to, fromPort, toPort, kind: "flow" });

console.log("═══ 一、产品主图产出：图片（带规格）+ 规格（给变换卡）═══");
{
    const node = pi("pi-1", { path: "attachments/u/a.png", spec: SPEC_A });
    const out = producePNG(node);
    const img = out.filter((s) => s.sourceKind === "image");
    const spec = out.filter((s) => s.sourceKind === "spec");
    eq("有图+有规格 → 1 条图片源 + 1 条规格源", [img.length, spec.length], [1, 1]);
    eq("图片源 fromPort = image", img[0]?.fromPort, "image");
    eq("图片源身份 = 附件路径（内容寻址）", img[0]?.identity, "attachments/u/a.png");
    eq("★ 图片 payload 里带规格（BOM 直连场景靠它出抬头）", img[0]?.payload?.spec?.productSize, "300*100*90");
    eq("规格源 fromPort = spec", spec[0]?.fromPort, "spec");
    eq("规格源身份 = spec:<节点id>", spec[0]?.identity, "spec:pi-1");
}
{
    const out = producePNG(pi("pi-2", { path: "attachments/u/b.png" }));
    eq("只有图没有规格 → 只产图片源", [out.filter((s) => s.sourceKind === "image").length, out.filter((s) => s.sourceKind === "spec").length], [1, 0]);
    eq("没有规格时图片 payload 不带 spec", out[0]?.payload?.spec, undefined);
}
{
    const out = producePNG(pi("pi-3", { spec: SPEC_A }));
    eq("只有规格没有图 → 只产规格源", [out.filter((s) => s.sourceKind === "image").length, out.filter((s) => s.sourceKind === "spec").length], [0, 1]);
}
{
    /* 模板图片未被这次改动影响：仍产 image + rows */
    const tpl = { id: "tpl", nodeType: "infinite-canvas.template-image", params: { business: { role: "template", attachment: { path: "attachments/u/t.png" }, rows: [{ rid: "r1", c: ["a"] }] } } };
    const out = produceTPL(tpl);
    eq("模板图片仍产 image + rows", [out.filter((s) => s.sourceKind === "image").length, out.filter((s) => s.sourceKind === "rows").length], [1, 1]);
    eq("模板图片不产 spec", out.filter((s) => s.sourceKind === "spec").length, 0);
}

console.log("═══ 二、变换卡：把改后的规格挂进行数据 ═══");
let trSpec = null;
{
    const nodes = [pi("pi-a", { path: "attachments/u/a.png", spec: SPEC_A }), tr("tr-a")];
    const conns = [conn("pi-a", "tr-a", "spec", "product")];
    const out = produceTR(nodes[1], { nodes, connections: conns, producers: SOURCE_PRODUCERS });
    const rows = out.filter((s) => s.sourceKind === "rows");
    eq("规格不再单独产源（只随行）", out.filter((s) => s.sourceKind === "spec").length, 0);
    /* 没接行上游 → 不产行（规格随行走，没有行就没有承载）*/
    eq("没接行上游 → 0 条行", rows.length, 0);
}
{
    /*
     * 造一条最小用料表行，让变换有行可产。
     * 用**注入的假产出器**代替真实用料表：本段要测的是"变换卡是否把规格挂进行里"，
     * 不是用料表的表格解析（那是别人的测试范围）。
     */
    const sheet = { id: "sh-a", nodeType: "infinite-canvas.sheet", params: { business: { role: "sheet" } } };
    const producers = new Map(SOURCE_PRODUCERS);
    producers.set("sheet", (n) => [
        { fromNodeId: n.id, fromPort: "rows", sourceKind: "rows", identity: "r1", payload: { rid: "r1", c: new Array(12).fill("x") } },
    ]);
    const nodes = [pi("pi-b", { spec: SPEC_A }), sheet, tr("tr-b", [{ type: "adjustSize", delta: 20 }])];
    const conns = [conn("pi-b", "tr-b", "spec", "product"), conn("sh-a", "tr-b", "rows", "rows")];
    const out = produceTR(nodes[2], { nodes, connections: conns, producers });
    const rows = out.filter((s) => s.sourceKind === "rows");
    ok("有行上游 → 产出行", rows.length > 0, { got: rows.length });
    trSpec = rows[0]?.payload?.spec ?? null;
    eq("★ 行 payload 带规格", !!trSpec, true);
    ok("★ 带的是**改后**尺寸（不是 300*100*90）", String(trSpec?.productSize ?? "") !== "300*100*90", { got: trSpec?.productSize });
    eq("规格其它字段原样带下去", trSpec?.category, "休闲沙发");
}
{
    /* 没接规格上游 → 行里不带 spec（不造空壳）*/
    const sheet = { id: "sh-c", nodeType: "infinite-canvas.sheet", params: { business: { role: "sheet" } } };
    const producers = new Map(SOURCE_PRODUCERS);
    producers.set("sheet", (n) => [
        { fromNodeId: n.id, fromPort: "rows", sourceKind: "rows", identity: "r1", payload: { rid: "r1", c: new Array(12).fill("x") } },
    ]);
    const nodes = [sheet, tr("tr-c", [])];
    const conns = [conn("sh-c", "tr-c", "rows", "rows")];
    const out = produceTR(nodes[1], { nodes, connections: conns, producers });
    eq("没接规格 → 行里没有 spec 字段", out[0]?.payload?.spec, undefined);
}

console.log("═══ 三、BOM 抬头：行内优先，其次图片内（覆盖你提的直连边界）═══");
{
    const rowSrc = (spec) => ({ fromNodeId: "t", fromPort: "rows", sourceKind: "rows", identity: "r1", payload: { rid: "r1", c: [], ...(spec ? { spec } : {}) } });
    const imgSrc = (spec) => ({ fromNodeId: "p", fromPort: "image", sourceKind: "image", identity: "a.png", payload: { path: "a.png", mimeType: "image/png", ...(spec ? { spec } : {}) } });

    /* ① 接变换卡：行里带改后值 */
    eq("①行有规格 → 用它", productSpecFromRows([rowSrc({ ...SPEC_A, productSize: "320*100*90" })])?.spec?.productSize, "320*100*90");
    eq("  行没规格 → null", productSpecFromRows([rowSrc(null)]), null);

    /* ② 没接变换卡：只有图片线 */
    eq("②图片带规格 → 用它（直连也不会空）", productSpecFromImage([imgSrc(SPEC_A)])?.spec?.productSize, "300*100*90");
    eq("  图片没规格 → null", productSpecFromImage([imgSrc(null)]), null);

    /* ③ 两处都有 → 行优先（改后值）*/
    const picked = productSpecFromRows([rowSrc({ ...SPEC_A, productSize: "320*100*90" })]) ?? productSpecFromImage([imgSrc(SPEC_A)]);
    eq("③两处都有 → 取行内的改后值", picked?.spec?.productSize, "320*100*90");

    /* ④ 两处都没有 → 空 */
    eq("④都没有 → null（抬头留空，不回退画布级 meta）", productSpecFromRows([rowSrc(null)]) ?? productSpecFromImage([imgSrc(null)]), null);
}
{
    /* 抬头取值模拟（与 BomNode 同一表达式）*/
    const build = (rowSpec, imgSpec) => {
        const rows = [{ fromNodeId: "t", fromPort: "rows", sourceKind: "rows", identity: "r1", payload: { rid: "r1", c: [], ...(rowSpec ? { spec: rowSpec } : {}) } }];
        const imgs = [{ fromNodeId: "p", fromPort: "image", sourceKind: "image", identity: "a.png", payload: { path: "a.png", ...(imgSpec ? { spec: imgSpec } : {}) } }];
        const spec = (productSpecFromRows(rows) ?? productSpecFromImage(imgs))?.spec ?? null;
        return { productSpec: String(spec?.productSpec ?? ""), productSize: String(spec?.productSize ?? ""), category: String(spec?.category ?? "") };
    };
    eq("直连场景抬头有值", build(null, SPEC_A), { productSpec: "左单", productSize: "300*100*90", category: "休闲沙发" });
    eq("变换场景抬头是改后值", build({ ...SPEC_A, productSize: "320*100*90" }, SPEC_A)?.productSize, "320*100*90");
    eq("都没有 → 三格全空", build(null, null), { productSpec: "", productSize: "", category: "" });
}

console.log("═══ 四、端口契约 ═══");
{
    const piSpec = BUSINESS_NODE_SPECS.find((n) => n.definition.type === "infinite-canvas.product-image");
    const trSpec2 = BUSINESS_NODE_SPECS.find((n) => n.definition.type === "infinite-canvas.transform");
    const bomSpec = BUSINESS_NODE_SPECS.find((n) => n.definition.type === "infinite-canvas.bom");

    eq("主图卡两个出口 = image + spec", piSpec?.definition.outputs?.map((p) => p.id), ["image", "spec"]);
    eq("主图出口类型：image→media.image", piSpec?.definition.outputs?.find((p) => p.id === "image")?.type, "media.image");
    eq("主图出口类型：spec→product.spec", piSpec?.definition.outputs?.find((p) => p.id === "spec")?.type, "product.spec");
    eq("主图卡没有输入口（源头）", piSpec?.definition.inputs, []);

    eq("变换卡出口只剩 rows（规格随行）", trSpec2?.definition.outputs?.map((p) => p.id), ["rows"]);
    eq("变换卡三个入口", trSpec2?.definition.inputs?.map((p) => p.id), ["rows", "util", "product"]);
    eq("变换卡 product 入口只收主图规格", trSpec2?.ports?.inputs?.product?.accepts, ["product"]);

    eq("BOM 入口 = 数据 + 产品主图（无专用规格口）", bomSpec?.definition.inputs?.map((p) => p.id), ["rows", "image"]);
    eq("BOM image 口收 product（主图卡）", bomSpec?.ports?.inputs?.image?.accepts, ["product"]);
    eq("BOM image 口形态 = [image]", bomSpec?.ports?.inputs?.image?.sourceKinds, ["image"]);
    eq("BOM 已无 product 入口", !!bomSpec?.ports?.inputs?.product, false);
    eq("BOM 每个入口都只收一根线", [bomSpec?.definition.inputs?.find((p) => p.id === "rows")?.multiple, bomSpec?.definition.inputs?.find((p) => p.id === "image")?.multiple], [undefined, undefined]);

    /* 连线可行性：主图 → 变换（规格）、主图 → BOM（图片）、变换 → BOM（数据）*/
    const up = (id) => (piSpec?.definition.outputs ?? []).find((p) => p.id === id);
    const trIn = (trSpec2?.definition.inputs ?? []).find((p) => p.id === "product");
    const bomImg = (bomSpec?.definition.inputs ?? []).find((p) => p.id === "image");
    eq("规格口与变换入口类型一致", up("spec")?.type, trIn?.type);
    eq("图片口与 BOM 图片入口类型一致", up("image")?.type, bomImg?.type);
}

console.log("═══ 五、显示文案 ═══");
eq("null → 空串", productSpecTextOf(null), "");
eq("空对象 → 空串", productSpecTextOf({}), "");
eq("全字段 → 点分隔", productSpecTextOf({ name: "命名A", productSpec: "左双+右双", productSize: "280*101*92", sizeM: "2.8米" }), "命名A · 左双+右双 · 280*101*92 · 2.8米");
eq("缺字段跳过", productSpecTextOf({ name: "命名A", productSize: "280*101*92" }), "命名A · 280*101*92");
eq("规格名与规格原文相同 → 只显示一次", productSpecTextOf({ name: "左双+右双", productSpec: "左双+右双", productSize: "280*101*92", sizeM: "2.8米" }), "左双+右双 · 280*101*92 · 2.8米");

console.log("═══ 六、端口定义不再依赖节点旧快照 ═══");
{
    const stale = { id: "pi-old", nodeType: "infinite-canvas.product-image", pluginDefinition: { inputs: [], outputs: [{ id: "image", type: "media.image" }] } };
    eq("旧快照主图卡 → 出口按注册表给出 image+spec", upstreamPortsOf(stale, [stale]).map((p) => p.id), ["image", "spec"]);
    const bare = { id: "pi-new", nodeType: "infinite-canvas.product-image" };
    eq("无快照字段的卡 → 同样来自注册表", upstreamPortsOf(bare, [bare]).map((p) => p.id), ["image", "spec"]);
    const staleTr = { id: "tr-old", nodeType: "infinite-canvas.transform", pluginDefinition: { inputs: [{ id: "rows", type: "table" }], outputs: [] } };
    eq("旧快照变换卡 → 入口按注册表给出 3 个", downstreamPortsOf(staleTr).map((p) => p.id), ["rows", "util", "product"]);
    eq("definitionOfNode(builtin.table) → null（内置卡不长插件端口）", definitionOfNode({ nodeType: "builtin.table" }), null);
    eq("definitionOfNode(builtin.group) → null", definitionOfNode({ nodeType: "builtin.group" }), null);
    eq("内置卡不算业务卡", isBusinessNodeType("builtin.table"), false);
    eq("未知类型 → null", definitionOfNodeType("infinite-canvas.nonexistent"), null);
    eq("downstreamPortsOf(内置表) → 空", downstreamPortsOf({ id: "t", nodeType: "builtin.table" }), []);
}

console.log("");
console.log(`  ${pass} 通过 / ${pass + fail} 断言`);
if (fail) {
    console.log(`  ❌ ${fail} 条失败`);
    process.exit(1);
}
