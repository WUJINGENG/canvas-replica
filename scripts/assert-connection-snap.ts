/**
 * assert-connection-snap.ts —— 拖线卡片级吸附（business/connectionSnap.ts）
 *
 * 用户口径：「节点连线的时候，我希望下游可以根据上游节点类型自动吸附，不要让我去对准。」
 *
 * 判据必须来自**端口契约**（BusinessNodeSpec.ports.inputs[].accepts），不是另写一套规则：
 *   · 核对表 → 排版：只该落到「核对表行」口（rows），不该落到零件几何
 *   · 轮廓   → 排版：只该落到「零件几何」口（parts）
 *   · 用料表 → 排版：只该落到「用料表行」口（sheet）
 *   · 未知角色 → 不吸附（交给原有 48px 端口磁吸 / 兼容性挑选）
 */
import { snapCandidates, pickSnapPort, hasPortContract, roleOfType } from "@/app/editor/business/connectionSnap";
import { BUSINESS_NODE_TYPES } from "@/app/editor/business/plugin";
import { FUTURE_NODE_TYPES } from "@/app/editor/business/businessFlow";

let pass = 0;
let fail = 0;
const ok = (n: string, c: boolean, extra?: unknown) => {
    if (c) { pass += 1; return; }
    fail += 1;
    console.log(`  ✗ ${n}${extra === undefined ? "" : "  " + JSON.stringify(extra)}`);
};
const eq = (n: string, a: unknown, b: unknown) =>
    ok(`${n}（期望 ${JSON.stringify(b)}，实际 ${JSON.stringify(a)}）`, JSON.stringify(a) === JSON.stringify(b));

const LAYOUT_PORTS = ["rows", "sheet", "parts"];

/* ══════ A 校对表 → 排版：只吸附到 rows ══════ */
{
    eq("A1 核对表 → 排版 的候选口", snapCandidates(BUSINESS_NODE_TYPES.review, FUTURE_NODE_TYPES.nesting, LAYOUT_PORTS), ["rows"]);
}
/* ══════ B 轮廓 → 排版：只吸附到 parts ══════ */
{
    eq("B1 轮廓 → 排版 的候选口", snapCandidates(FUTURE_NODE_TYPES.contour, FUTURE_NODE_TYPES.nesting, LAYOUT_PORTS), ["parts"]);
}
/* ══════ C DXF → 排版：也到 parts ══════ */
{
    eq("C1 DXF → 排版 的候选口", snapCandidates(BUSINESS_NODE_TYPES.dxf, FUTURE_NODE_TYPES.nesting, LAYOUT_PORTS), ["parts"]);
}
/* ══════ D 用料表 → 排版：只到 sheet ══════ */
{
    eq("D1 用料表 → 排版 的候选口", snapCandidates(BUSINESS_NODE_TYPES.sheet, FUTURE_NODE_TYPES.nesting, LAYOUT_PORTS), ["sheet"]);
}
/* ══════ E 排版 → 变换：只到 util ══════ */
{
    eq(
        "E1 排版 → 变换 的候选口",
        snapCandidates(FUTURE_NODE_TYPES.nesting, BUSINESS_NODE_TYPES.transform, ["rows", "util"]),
        ["util"],
    );
}
/* ══════ F 用料表 → 变换：只到 rows ══════ */
{
    eq(
        "F1 用料表 → 变换 的候选口",
        snapCandidates(BUSINESS_NODE_TYPES.sheet, BUSINESS_NODE_TYPES.transform, ["rows", "util"]),
        ["rows"],
    );
}
/* ══════ G 不该吸附的情形 ══════ */
{
    /* 角色不被任何口接受 */
    eq(
        "G1 产品主图 → 排版（契约不收）→ 无候选",
        snapCandidates(BUSINESS_NODE_TYPES.productImage, FUTURE_NODE_TYPES.nesting, LAYOUT_PORTS),
        [],
    );
    /* 目标没有契约（普通内置节点）→ 不吸附 */
    eq("G2 目标无契约 → 无候选", snapCandidates(BUSINESS_NODE_TYPES.review, "builtin.table", ["rows"]), []);
    /* 上游没有业务角色 → 不吸附 */
    eq("G3 上游无角色 → 无候选", snapCandidates("builtin.some", FUTURE_NODE_TYPES.nesting, LAYOUT_PORTS), []);
    /* 端口不存在（DOM 上没渲染）→ 不吸附到野端口 */
    eq("G4 目标端口不在场 → 无候选", snapCandidates(BUSINESS_NODE_TYPES.review, FUTURE_NODE_TYPES.nesting, ["sheet", "parts"]), []);
}

/* ══════ H 多候选时取最近 ══════ */
{
    const cands = ["a", "b", "c"];
    eq("H1 唯一候选直接用", pickSnapPort(["rows"], () => 999), "rows");
    eq("H2 多候选取最近", pickSnapPort(cands, (id) => ({ a: 100, b: 5, c: 60 })[id as "a"]), "b");
    eq("H3 空候选 → null", pickSnapPort([], () => 0), null);

    /* 真实的"多候选"场景：目标同时声明了多个都能收同一角色的口（当前业务里没有，
       但机制必须支持 —— 用构造的端口名验证选择逻辑本身）*/
    eq(
        "H4 同角色多口 → 取最近（不是取第一个）",
        pickSnapPort(["parts", "parts2"], (id) => (id === "parts2" ? 3 : 80)),
        "parts2",
    );
}

/* ══════ I 契约存在性 ══════ */
{
    ok("I1 排版有端口契约", hasPortContract(FUTURE_NODE_TYPES.nesting));
    ok("I2 变换有端口契约", hasPortContract(BUSINESS_NODE_TYPES.transform));
    ok("I3 BOM 有端口契约", hasPortContract("infinite-canvas.bom"));
    ok("I4 内置多维表格没有契约", !hasPortContract("builtin.table"));
    eq("I5 角色查得到", roleOfType(BUSINESS_NODE_TYPES.review), "review");
}

console.log(`\n[连线吸附] 通过 ${pass} 条` + (fail ? `，失败 ${fail} 条` : "，全部通过 ✅"));
if (fail) process.exit(1);
