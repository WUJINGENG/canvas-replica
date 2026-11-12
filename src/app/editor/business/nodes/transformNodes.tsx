/**
 * transformNodes.tsx —— 「变换」业务节点声明
 *
 * 端口口径（用户 2026-11-10 定稿）：
 *   输入 rows ← 用料表 或 核对表（同一套 12 列行契约，下游不用关心是谁）
 *   输入 util ← 排版节点（每类物料的材料利用率；可选）
 *   输出 rows → BOM（输出形状与输入同构，BOM 卡一行都不用改）
 *
 * 尺寸 360×470 —— 与标的 Midjourney 卡一致（宽度由容器查询 340 阈值反证，
 *   高度取 visualHeight L80-83 的 470）。
 *   用户 2026-11-12 定：变换卡外形按标的 MJ 卡来，尺寸也对齐。
 *   内容超出时卡片内部滚动（标的 .midjourney-card-body 就是 overflow:auto）。
 */
import type { BusinessNodeSpec } from "../register";
import { QUICK_MENU_ICONS } from "../../quickMenuIcons";
import { BUSINESS_NODE_TYPES } from "../plugin";
import { TransformNode } from "./transformNode";

export const TRANSFORM_BUSINESS_NODES: BusinessNodeSpec[] = [
    {
        definition: {
            type: BUSINESS_NODE_TYPES.transform,
            kind: "panel",
            version: 1,
            stateVersion: 1,
            title: "变换",
            category: "data",
            /*
             * 360 × 470 = 标的 Midjourney 卡的实际尺寸。
             *
             * 宽度 360 的证据（硬）：标的 CSS 有容器查询
             *   @container (max-width:340px){ .mj-engine-row{grid-template-columns:1fr} }
             *   360 - 2×14(内边距) = 332 ≤ 340 → 触发「平台/模型」上下堆叠（实测截图正是单列）。
             *   若用 430，内容宽 402 > 340 → 不会触发单列，与截图矛盾。
             *   （430 那个数出自 L51790 的专用创建函数 Jg，属另一条历史路径，不是设计基线。）
             *
             * 高度 470 的证据：visualHeight.ts L80-83（无 mjTaskId → 470，有 → 670）。
             * 控件一多靠卡片内部滚动，与标的同一种取舍。
             */
            defaultSize: { width: 360, height: 470 },
            inputs: [
                { id: "rows", title: "数据", type: "table" },
                /* 第二个输入：排版算出的材料利用率（可选；不接就用上游行里的原值）*/
                /* multiple: true —— 排版那边输出口就是 multiple（多类别利用率），
           声明不一致会导致线连不上（用户实测"有画布但变换里没出现"）*/
                { id: "util", title: "利用率", type: "table", multiple: true },
            ],
            /** 输出与输入同构（12 列行）→ BOM 直接吃 */
            outputs: [{ id: "rows", title: "数据", type: "table" }],
        },
        menu: { label: "变换", icon: QUICK_MENU_ICONS.GROUP },
        /* rows ← 用料表（要改的那张表）；util ← 排版（利用率）。
           BUSINESS_FLOW: sheet → transform、nesting → transform */
        ports: {
            inputs: {
                rows: { accepts: ["sheet"] },
                util: { accepts: ["nesting"] },
            },
        },
        body: TransformNode,
    },
];
