/**
 * 排版类业务节点声明 —— 排样工作台。
 *
 * 【尺寸 360×560】
 *   宽度照轮廓节点（360 = 本项目 Agent/LLM 卡的世界宽度；用户口径"和这个一样"）。
 *   高度给 560：参数区 8 个格子 + 零件列表，比轮廓多两行。
 *
 * 【端口】
 *   inputs:  rows(table)  ← 核对表：分类/名称/尺寸/数量/行身份
 *            parts(json)  ← DXF（裁片几何）或 轮廓（提取的几何）；multiple 多来源
 *   outputs: usage(table) → 用料表：利用率（按行身份 rid 精确落行）
 *
 *   注意：DXF 节点是本轮才补上 parts 几何端口的（之前只有 rows），
 *   否则排版节点拿不到点集 —— 几何必须走线传，不能靠跨节点偷读。
 */
import type { BusinessNodeSpec } from "../register";
import { QUICK_MENU_ICONS } from "../../quickMenuIcons";
import { BUSINESS_NODE_TYPES } from "../plugin";
import { LayoutNode } from "./layoutNode";

export const LAYOUT_BUSINESS_NODES: BusinessNodeSpec[] = [
    {
        definition: {
            type: BUSINESS_NODE_TYPES.nesting,
            kind: "panel",
            version: 1,
            stateVersion: 1,
            title: "排版",
            category: "data",
            /**
             * 【尺寸 300×380】实证：标的源码 `const Uc = 300; const E0 = 380;`
             *   `if (Xn.value === "generator") return { w: Uc, h: E0 }`
             *   —— 生成输入卡就是 300 宽 × 380 高，排版卡与它同形（用户口径：按它来）。
             */
            defaultSize: { width: 360, height: 520 },
            /*
             * 【端口语义（2026-11-14 合并，用户 2026-11-14 定稿）】
             *
             * 以前按**来源节点类型**分两个行口：
             *   rows  ← 核对表（二维分桶）      sheet ← 用料表（一维木方）
             * 但两种表本来就是**同一套 12 列行**（flow/derivers/sheet.ts:17 原话），
             * 口名把内部路由（一维/二维）泄露成了"用户必须猜"的连线规则 ——
             * 实测连错口就没数据，语义混乱。
             *
             * 现在合成**一个行口**：
             *   rows  「排样数据」← 核对表 / 用料表 / 变换（任何产 12 列行的表）
             *   parts 「零件几何」← DXF / 轮廓（几何）
             * 一维/二维由**类别**路由（木方 → 一维；其余 → 二维），不由端口路由。
             *
             * ⚠ 老画布的连线 toPort 还写着 "sheet"（不再有端口规格）：
             *   · 数据侧：读取走 flow/source.ts 的 LAYOUT_ROW_PORTS（rows ∪ sheet 并集去重）→ 照常有数据
             *   · 渲染侧：connectionGeometry.portOffset 对未知端口**返回 0**（锚点回卡片中心，不崩不悬空，已核对实现）
             *   所以摘口是安全的；等老画布都重连后可再删兼容读取。
             */
            inputs: [
                { id: "rows", title: "排样数据", type: "table", multiple: true },
                { id: "parts", title: "零件几何", type: "json", multiple: true },
            ],
            outputs: [{ id: "usage", title: "利用率", type: "table", multiple: true }],
        },
        menu: { label: "排版", icon: QUICK_MENU_ICONS.TABLE },
        /*
         * 端口契约（2026-11-14 合并后）：一个行口 + 一个几何口。
         *   rows ← 核对表 / 用料表 / 变换（都能产出 12 列行；accepts 决定吸附候选，
         *          见 connectionSnap.ts:39 —— 把 sheet 也加进来，用料表才吸附得到这个口）
         *   parts ← DXF / 轮廓
         * ⚠ sheet 口已摘除，但老画布连线 toPort:"sheet" 仍被读取侧兼容
         *   （flow/source.ts LAYOUT_ROW_PORTS），见上面 inputs 注释。
         *   BUSINESS_FLOW: review → nesting、sheet → nesting、dxf/contour → nesting 不变。
         */
        ports: {
            inputs: {
                /**
                 * `sourceKinds` = 这个口**要哪种数据形态**（2026-11-14 路线图第 3 步）。
                 * 对照读取端写的，不是设想：
                 *   · rows 口 → `layout.ts:57` `hasData = rowSources.some(s => s.sourceKind === "rows")`
                 *   · parts 口 → `layout.ts:66` `geoSources.some(s => s.sourceKind === "dxf" || s.sourceKind === "parts")`
                 * 有了它，pickLinkPorts 才不会因为 `table→json` 也兼容就把 DXF 的
                 * 行口连到几何口（形态对不上，连上也是白连）。
                 */
                rows: { accepts: ["review", "sheet", "transform"], sourceKinds: ["rows"] },
                parts: { accepts: ["dxf", "contour"], sourceKinds: ["dxf", "parts"] },
            },
        },
        body: LayoutNode,
    },
];
