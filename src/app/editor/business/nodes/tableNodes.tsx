/**
 * 表格类业务节点 —— 核对表（先落地这一张）。
 *
 * 【尺寸 1000×560】不是复用我们表格卡的 520×436，而是**被 12 列撑出来的**：
 *   12 列固定宽合计约 976px + 行尾 44px，520 宽装不下（会横向裁掉）。
 *   源项目核对表 `constant/canvas.ts` L29 也是 `1000×560`，同量级。
 *   （用户口径：卡种我们没有先例时按内容需要定；见 DXF 卡同款说明）
 *
 * 【端口】`[rows] → [rows]`
 *   上游：DXF 图纸 / 模板图片（解析或识别出 12 列行）
 *   下游：轮廓 / 用料表（源项目 BUSINESS_FLOW：Review → [Contour, Sheet]）
 */
import type { BusinessNodeSpec } from "../register";
import { QUICK_MENU_ICONS } from "../../quickMenuIcons";
import { ReviewNode } from "./reviewNode";
import { SheetBizNode } from "./SheetBizNode";

export const TABLE_BUSINESS_NODES: BusinessNodeSpec[] = [
    {
        definition: {
            type: "infinite-canvas.review",
            kind: "table",
            version: 1,
            stateVersion: 1,
            title: "核对表",
            category: "data",
            defaultSize: { width: 1000, height: 560 },
            inputs: [{ id: "rows", title: "行数据", type: "table" }],
            outputs: [{ id: "rows", title: "行数据", type: "table" }],
        },
        menu: { label: "核对表", icon: QUICK_MENU_ICONS.TABLE },
        /* 上游：模板图 / DXF（BUSINESS_FLOW: templateImage → review、dxf → review）*/
        ports: { inputs: { rows: { accepts: ["template", "dxf"] } } },
        body: ReviewNode,
    },
    {
        /**
         * 用料表 —— 多张核对表的汇总（拼接，一行对一行，不合并）。
         *
         * 【尺寸】与核对表同 1000×560：同样 12 列，同理被列宽撑出来。
         * 【端口】**照标的 `builtin.table` 的双输出**（源项目 node-declarations 的 tableLike）：
         *     inputs: rows（可多个）→ outputs: table + rows
         *   这样下游（排版/核算）既能读"整张表"，也能按行取。
         * 【上游】只有核对表会连进来（BUSINESS_FLOW: Review → [Contour, Sheet]）；组是批量连线快捷方式。
         */
        definition: {
            type: "infinite-canvas.sheet",
            kind: "table",
            version: 1,
            stateVersion: 1,
            title: "用料表",
            category: "data",
            defaultSize: { width: 1000, height: 560 },
            inputs: [{ id: "rows", title: "输入", type: "artifact", multiple: true }],
            outputs: [
                /**
                 * ★2026-11-14 合并成一个输出口（用户裁定 A）。
                 *
                 * 原来有两个口：`table`(type=table) 和 `rows`(type=json, multiple)，
                 * 但 producer 只产一种东西 —— `sourceKind:"rows"`（逐行，12 列）。
                 * 也就是说 `table` 口**没有对应产出**，纯粹是历史遗留的第二个名字。
                 *
                 * 为什么留 `rows` 这个 id 而不是留 `table`：
                 *   老画布上已有连线的 fromPort 可能写着 "rows"，保留同名口它们才不会悬空。
                 *
                 * 为什么 type 用 `table` 而不是 `json`：
                 *   下游入口是 table 的（排版 rows、BOM rows、变换 rows）需要 source 也是 table
                 *   才兼容；而 `portCompatibility` 规则 4 允许 **table → json**（轮廓的入口是 json）。
                 *   所以 type=table 一个口就能喂饱全部下游；原来 json 那个口反而连不进 table 型入口。
                 *
                 * ⚠ 数据流本身不受这次改动影响：读取端按 `toPort`（下游自己的入口）+
                 *   `sourceKind` 匹配，从来不看上游口 id（这正是审计 P0-1 说的"两套真相"）。
                 *   这次改的是**契约终于和数据一致**，不是改行为。
                 */
                { id: "rows", title: "行数据", type: "table", multiple: true },
            ],
        },
        menu: { label: "用料表", icon: QUICK_MENU_ICONS.TABLE },
        /* 上游只有核对表（BUSINESS_FLOW: review → sheet）；组是批量连线快捷方式 */
        ports: { inputs: { rows: { accepts: ["review"] } } },
        body: SheetBizNode,
    },
];
