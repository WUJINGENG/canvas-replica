/**
 * assert-transform-node.ts —— 阶段 3 结构断言（节点注册 / 连线 / 参数链路）
 */
import { BUSINESS_NODE_TYPES } from "@/app/editor/business/plugin";
import { BUSINESS_FLOW, BUSINESS_ROLE_OF_TYPE } from "@/app/editor/business/businessFlow";
import { TRANSFORM_BUSINESS_NODES } from "@/app/editor/business/nodes/transformNodes";
import { colPercents } from "@/app/editor/business/table/tableMetrics";
import { readFileSync as readFileSyncNode } from "node:fs";

/* ⚠ 不断言 nodes/index 的运行时导出 —— 那会把 BomNode（→ xlsx-js-style）拉进 bundle，
   Node 里会因 dynamic require("stream") 崩掉。改为直接读源码文本验证"已注册"。*/
const INDEX_SRC = readFileSyncNode("src/app/editor/business/nodes/index.tsx", "utf8");

let pass = 0;
let fail = 0;
const ok = (n: string, c: boolean, extra?: unknown) => {
    if (c) pass += 1;
    else { fail += 1; console.log(`  ✗ ${n}${extra !== undefined ? "  " + JSON.stringify(extra) : ""}`); }
};

/* ══════ 节点类型 ══════ */
ok("A1 有 transform 类型", typeof BUSINESS_NODE_TYPES.transform === "string");
ok("A2 类型以命名空间开头", BUSINESS_NODE_TYPES.transform.startsWith("infinite-canvas."));

/* ══════ 注册（三表之一：定义 + body）══════ */
const spec = TRANSFORM_BUSINESS_NODES[0];
ok("B1 只有一条声明", TRANSFORM_BUSINESS_NODES.length === 1);
ok("B2 type 用常量", spec?.definition.type === BUSINESS_NODE_TYPES.transform);
ok("B3 kind=panel", spec?.definition.kind === "panel");
ok("B4 有输入 rows", spec?.definition.inputs?.[0]?.id === "rows");
ok("B5 有输出 rows（与输入同构）", spec?.definition.outputs?.[0]?.id === "rows");
/* 阶段 4 加入 6 组操作控件后放宽加高（原 760×420 放不下控件）*/
/*
 * B6 尺寸：430×470 —— 与标的 Midjourney 卡一致（源码 L51790-51791 的 w:430, h:470）。
 * 2026-11-12 用户定：变换卡外形按标的 MJ 卡来，尺寸也对齐；
 * 控件多时的做法改成"卡片内部滚动"（标的 .midjourney-card-body 就是 overflow:auto），
 * 所以不再是原来的 820×560。
 */
/*
 * B6 尺寸：360×470 —— 与标的 Midjourney 卡一致。
 *   宽度 360：标的 @container (max-width:340px) 会把引擎行/设置行切成单列，
 *     360-28=332 ≤ 340 才触发（实测截图是单列）；430 不会触发 → 430 不是设计基线。
 *   高度 470：visualHeight.ts L80-83（无 mjTaskId → 470）。
 */
ok(
    "B6 尺寸 360×470（对齐标的 MJ 卡；内容超出用内部滚动）",
    spec?.definition.defaultSize?.width === 360 && spec?.definition.defaultSize?.height === 470,
    spec?.definition.defaultSize,
);
ok("B7 有正文组件", typeof spec?.body === "function");
ok("B8 已并入总清单（源码含注册）", /TRANSFORM_BUSINESS_NODES/.test(INDEX_SRC) && /import \{ TRANSFORM_BUSINESS_NODES \}/.test(INDEX_SRC));

/* ── 端口声明必须与上游一致（用户实测"有画布但变换里没出现"）──
   排版输出口是 multiple: true，变换的 util 输入口若不同步声明，线会连不上。*/
{
    const ND_SRC = readFileSyncNode("src/app/editor/business/nodes/transformNodes.tsx", "utf8");
    ok("B9 util 输入口 multiple=true（对齐排版输出）", /id: "util", title: "利用率", type: "table", multiple: true/.test(ND_SRC));
    /* 2026-11-12 定稿①：排版利用率只展示不自动生效 → 计数源从 layoutUtils 改为 suggestions */
    ok(
        "B10 卡片展示收到的排版利用率建议（suggestions）",
        /suggestions/.test(readFileSyncNode("src/app/editor/business/nodes/transformNode.tsx", "utf8")) &&
            /layoutSuggestionsOf/.test(readFileSyncNode("src/app/editor/business/nodes/transformNode.tsx", "utf8")),
    );
}

/* ══════ 连线规则 ══════ */
ok("C1 role 映射 = transform", BUSINESS_ROLE_OF_TYPE[BUSINESS_NODE_TYPES.transform] === "transform");
ok(
    "C2 用料表下游含 变换 与 BOM",
    (BUSINESS_FLOW[BUSINESS_NODE_TYPES.sheet] ?? []).includes(BUSINESS_NODE_TYPES.transform)
    && (BUSINESS_FLOW[BUSINESS_NODE_TYPES.sheet] ?? []).includes("infinite-canvas.bom"),
);
ok(
    "C3 变换下游只有 BOM",
    JSON.stringify(BUSINESS_FLOW[BUSINESS_NODE_TYPES.transform]) === JSON.stringify(["infinite-canvas.bom"]),
    BUSINESS_FLOW[BUSINESS_NODE_TYPES.transform],
);
ok("C4 变换不是任何节点的祖先环（自身不在自己下游）",
    !(BUSINESS_FLOW[BUSINESS_NODE_TYPES.transform] ?? []).includes(BUSINESS_NODE_TYPES.transform));

/* ══════ 参数层（业务数据唯一写入口）══════ */
import { TRANSFORM_ROLE, transformOpsOf, hasTransform, setTransformOps } from "@/app/editor/business/transform/transformParams";
ok("D1 TRANSFORM_ROLE = transform", TRANSFORM_ROLE === "transform");
{
    /* 假节点：params.business 里带 role + transform */
    const node = {
        id: "n1",
        params: { business: { role: "transform", transform: { ops: [{ type: "adjustSize", delta: -5 }], at: 1 } } },
    } as never;
    ok("D2 能读出操作列表", transformOpsOf(node).length === 1);
    ok("D3 hasTransform", hasTransform(node) === true);
}
{
    const node = { id: "n2", params: {} } as never;
    ok("D4 无业务数据 → 空数组（不抛错）", JSON.stringify(transformOpsOf(node)) === "[]");
    const written = setTransformOps(node, [{ type: "adjustSize", delta: 3 }]);
    ok("D5 写入带 role", (written as never as { params: { business: { role: string } } }).params.business.role === "transform");
}

/* ══════ 行转换对称性（table1Of ↔ rowsFromTable1）══════ */
import { table1Of, rowsFromTable1 } from "@/app/editor/business/bom/table1";
import { REVIEW_HEADERS } from "@/app/editor/business/reviewRows";
{
    const rows = [
        { rid: "r1", c: ["夹板", "A", "座架", "300", "2", "200", "1", "", "0.8", "10", "左单", "车工"] },
    ];
    const t1 = table1Of(rows);
    const back = rowsFromTable1(t1, "t");
    ok("E1 往返列数一致", back[0].c.length === REVIEW_HEADERS.length);
    ok("E2 往返内容一致", JSON.stringify(back[0].c) === JSON.stringify(rows[0].c));
    ok("E3 rid 下标派生", back[0].rid === "t-0");
    const back2 = rowsFromTable1(t1, "t");
    ok("E4 rid 稳定（同样输入同 rid）", back2[0].rid === back[0].rid);
}

/* ══════ 未误伤其它节点 ══════ */
ok("F1 其它节点仍注册在总清单", ["BOM_BUSINESS_NODES", "LAYOUT_BUSINESS_NODES", "CONTOUR_BUSINESS_NODES", "TABLE_BUSINESS_NODES", "PANEL_BUSINESS_NODES", "IMAGE_BUSINESS_NODES"].every((k) => INDEX_SRC.includes(k)));
ok("F2 BOM 节点仍在", INDEX_SRC.includes("BOM_BUSINESS_NODES"));
ok("F3 colPercents 仍可用", colPercents([1, 1]).join(",") === "50.0000%,50.0000%");

console.log(`\n[变换节点骨架] 通过 ${pass} 条${fail ? `，失败 ${fail} 条` : ""}`);
if (fail) process.exit(1);
