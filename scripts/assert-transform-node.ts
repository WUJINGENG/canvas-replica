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

/* ══════ G 设计令牌对齐项目标准卡（防硬编码回归）══════
 *
 * 用户 2026-11-12：变换卡除了"内部排版布局"和"卡片尺寸"，
 * 圆角 / 底色 / 文字色 / 交互态一律对齐项目标准卡（.biz-panel 那一套），
 * 且颜色只能来自令牌（:root / .theme-dark 各自给值，深浅两套自然一致）。
 */
{
    const CSS = readFileSyncNode("src/styles/canvas-app.css", "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    /**
     * 按"整条选择器"取规则体。
     * ⚠ 不能用 indexOf(类名)：那样会被 ".node.selected .同名" 这类规则抢先命中，
     *   读到的是选中态那一条的声明，不是卡面本体。
     * 用花括号深度解析，@media 里的规则也能正确切分。
     */
    const bodyOf = (sel: string): string => {
        const want = sel.replace(/\s+/g, " ").trim();
        let i = 0;
        while (i < CSS.length) {
            const open = CSS.indexOf("{", i);
            if (open < 0) break;
            let depth = 0;
            let close = -1;
            for (let k = open; k < CSS.length; k += 1) {
                if (CSS[k] === "{") depth += 1;
                else if (CSS[k] === "}") {
                    depth -= 1;
                    if (depth === 0) { close = k; break; }
                }
            }
            if (close < 0) break;
            const got = CSS.slice(i, open).replace(/\s+/g, " ").trim();
            if (got === want) return CSS.slice(open + 1, close);
            i = close + 1;
        }
        return "";
    };


    const body = bodyOf(".transform-card-body[data-v-11564ed9]");
    ok("G1 卡面圆角用令牌 --r-lg", /border-radius:\s*var\(--r-lg\)/.test(body), body.slice(0, 120));
    ok("G2 卡面底色用令牌 --canvas-unified-node-surface", /background:\s*var\(--canvas-unified-node-surface\)/.test(body));
    ok("G3 卡面边框走 --line", /border:\s*1px solid var\(--line\)/.test(body));
    ok("G4 卡面阴影走 --canvas-card-shadow", /box-shadow:\s*var\(--canvas-card-shadow\)/.test(body));
    ok("G5 卡面文字走 --ink", /(^|;)\s*color:\s*var\(--ink\)/.test(body));

    /* 页签选中态 = 项目标准（solid 底 + ink 字），不是蓝色 param-active */
    /*
     * G6/G7 —— 页签的选中态归标的已有的 .mj-mode-tabs（param-active 蓝）。
     * 上一版这里锁的是 .biz-panel-seg 的 solid 灰 + 我自加的 hover；
     * 用户 2026-11-12 对比排版节点后指出不一致 —— 排版节点的「快速/标准/深度」用的就是 .mj-mode-tabs。
     * 现在锁"标准本体"，并由 I2/I3 保证变换卡没有另写一套去覆盖它。
     */
    const mjOn = bodyOf(".mj-mode-tabs button.on[data-v-11564ed9]");
    ok(
        "G6 页签选中态标准 = 标的 .mj-mode-tabs（param-active 蓝）",
        /background:\s*var\(--canvas-param-active\)/.test(mjOn) && /color:\s*var\(--canvas-param-active-text\)/.test(mjOn),
        mjOn.slice(0, 120),
    );
    ok("G7 变换卡不另造页签 hover（标的这套没有 hover）", bodyOf(".tf-tabs button[data-v-11564ed9]:hover") === "");

    /* 状态胶囊语义色走令牌 */
    ok("G8 就绪态走 --good", /color:\s*var\(--good\)/.test(bodyOf(".tf-head > i.tf-ok[data-v-11564ed9]")));
    ok("G9 警示态走 --warn", /color:\s*var\(--warn\)/.test(bodyOf(".tf-head > i.tf-warn[data-v-11564ed9]")));

    /* 全局：变换卡规则里不许出现字面色值（transparent 除外）*/
    const literals: string[] = [];
    const re = /\.(transform-[a-z0-9-]+|tf-[a-z0-9-]+)[^{]*\{([^}]*)\}/g;
    for (const m of CSS.matchAll(re)) {
        for (const d of m[2].split(";")) {
            if (!/^(color|background|background-color|border-color|border|box-shadow|fill|stroke)\b/.test(d.trim())) continue;
            if (/[#][0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/.test(d)) literals.push(`${m[1].slice(0, 40)}: ${d.trim().slice(0, 60)}`);
        }
    }
    ok("G10 变换卡颜色声明无字面色值", literals.length === 0, literals.slice(0, 6));
}

/* ══════ H 选中蓝统一走标的令牌（用户 2026-11-12：都按标的令牌替换）══════
 *
 * 标的本就有这个令牌（原先只定义在 .review-table-editor 局部，所以别处只能写字面蓝）。
 * 现在：定义提到 :root（唯一一处），其余全部引用 var(--review-selection)。
 */
{
    const CSS = readFileSyncNode("src/styles/canvas-app.css", "utf8");
    const literals = (CSS.match(/#2698ff/gi) || []).length;
    ok("H1 字面蓝只剩令牌定义那 1 处", literals === 1, { literals });
    ok("H2 定义在 :root（全局可见）", /:root\{[\s\S]{0,4000}?--review-selection:\s*#2698ff/.test(CSS));
    ok("H3 局部定义已删（不留两处 owner）", !/\.review-table-editor[^{}]*\{[^{}]*--review-selection:/.test(CSS));
    ok("H4 选中态规则引用令牌", /\.node\.kind-panel\.selected \.biz-panel[^}]*var\(--review-selection\)/.test(CSS));
    ok(
        "H5 变换卡有选中态且走令牌",
        /\.node\.selected \.transform-card-body[^}]*var\(--review-selection\)/.test(CSS),
    );
    /* 带 alpha 的写法已换成 color-mix（等价：hex alpha = 与 transparent 按 srgb 混合）*/
    ok("H6 无残留 #2698ffXX 带 alpha 写法", !/#2698ff[0-9a-fA-F]{2}\b/.test(CSS));
}

/* ══════ I 复用标的已有类，控件不另描边（用户 2026-11-12：对比排版节点发现不一致）══════
 *
 * 页签：标的已有 .mj-mode-tabs（排版节点「快速/标准/深度」用的就是它）。
 *   变换卡必须挂同一个类，颜色/圆角/选中态只有一份实现，深浅模式不可能再分叉。
 * 操作区：标的已有 .mj-actions。
 * 控件：项目里所有按钮/下拉/输入/胶囊都是 border:0 + param-fill，
 *   变换卡不许自己加描边（那正是"看着不像项目令牌"的来源）。
 */
{
    const CSS = readFileSyncNode("src/styles/canvas-app.css", "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    const CTRL = readFileSyncNode("src/app/editor/business/transform/transformControls.tsx", "utf8");
    const NODE = readFileSyncNode("src/app/editor/business/nodes/transformNode.tsx", "utf8");
    const bodyOf = (sel: string): string => {
        const want = sel.replace(/\s+/g, " ").trim();
        let i = 0;
        while (i < CSS.length) {
            const open = CSS.indexOf("{", i);
            if (open < 0) break;
            let d = 0;
            let close = -1;
            for (let k = open; k < CSS.length; k += 1) {
                if (CSS[k] === "{") d += 1;
                else if (CSS[k] === "}") { d -= 1; if (!d) { close = k; break; } }
            }
            if (close < 0) break;
            if (CSS.slice(i, open).replace(/\s+/g, " ").trim() === want) return CSS.slice(open + 1, close);
            i = close + 1;
        }
        return "";
    };

    ok("I1 页签复用标的 .mj-mode-tabs", /className="mj-mode-tabs tf-tabs"/.test(CTRL), CTRL.match(/className="[^"]*tf-tabs[^"]*"/)?.[0]);
    const tabsBody = bodyOf(".tf-tabs[data-v-11564ed9]");
    ok("I2 .tf-tabs 只声明列数（颜色交给 mj-mode-tabs）", /grid-template-columns/.test(tabsBody) && !/background|color|border/.test(tabsBody), tabsBody);
    ok("I3 页签按钮/选中态不再另写一套", bodyOf(".tf-tabs button[data-v-11564ed9]") === "" && bodyOf(".tf-tabs button.on[data-v-11564ed9]") === "");
    ok("I4 操作区复用标的 .mj-actions", /className="mj-actions tf-actions"/.test(NODE) && bodyOf(".tf-actions[data-v-11564ed9]") === "");

    /* 控件描边：项目标准 = border:0 */
    const bordered: string[] = [];
    for (const sel of [".transform-btn", ".transform-select", ".transform-input", ".transform-chip", ".tf-stat[data-v-11564ed9]"]) {
        const b = bodyOf(sel);
        if (b && /border:\s*1px/.test(b)) bordered.push(sel);
    }
    ok("I5 变换卡控件无描边（与项目一致）", bordered.length === 0, bordered);
    ok("I6 语义按钮不再生造 border-color 混合", !/\.transform-btn\.(accent|danger|warn)\s*\{[^}]*border-color/.test(CSS));
    ok("I7 hover 用项目令牌 --canvas-param-hover", /var\(--canvas-param-hover\)/.test(bodyOf(".transform-btn:hover:not(:disabled)")));
}

console.log(`\n[变换节点骨架] 通过 ${pass} 条${fail ? `，失败 ${fail} 条` : ""}`);
if (fail) process.exit(1);
