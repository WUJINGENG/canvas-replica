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
        body: ReviewNode,
    },
];
