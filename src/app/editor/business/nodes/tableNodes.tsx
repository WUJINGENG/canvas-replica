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
                { id: "table", title: "表格", type: "table" },
                { id: "rows", title: "行", type: "json", multiple: true },
            ],
        },
        menu: { label: "用料表", icon: QUICK_MENU_ICONS.TABLE },
        /* 上游只有核对表（BUSINESS_FLOW: review → sheet）；组是批量连线快捷方式 */
        ports: { inputs: { rows: { accepts: ["review"] } } },
        body: SheetBizNode,
    },
];
