/**
 * bomNodes.tsx —— 「BOM 预览」业务节点声明
 *
 * 端口口径（用户 2026-11-10 定稿的连线图）：
 *   输入 rows ← 允许来自 **用料表** 或 **变换**（同一套 12 列行契约，下游不用关心是谁）
 *   输出      —— 终点卡，不再往下游发数据
 * 尺寸 760×560：BOM 明细有 8 列 + KPI 三格 + 异常区，比设置卡高；
 *   与核对表同理（尺寸是被内容撑出来的，不是抄来的）。
 */
import type { BusinessNodeSpec } from "../register";
import { QUICK_MENU_ICONS } from "../../quickMenuIcons";
import { BomNode } from "../bom/BomNode";

export const BOM_BUSINESS_NODES: BusinessNodeSpec[] = [
    {
        definition: {
            type: "infinite-canvas.bom",
            kind: "panel",
            version: 1,
            stateVersion: 1,
            title: "BOM 预览",
            category: "data",
            defaultSize: { width: 760, height: 560 },
            inputs: [{ id: "rows", title: "数据", type: "table" }],
            outputs: [],
        },
        menu: { label: "BOM 预览", icon: QUICK_MENU_ICONS.TABLE },
        /* 上游：变换（改完的表）或 用料表（不改直接算）。
           BUSINESS_FLOW: transform → bom、sheet → bom */
        ports: { inputs: { rows: { accepts: ["transform", "sheet"] } } },
        body: BomNode,
    },
];
