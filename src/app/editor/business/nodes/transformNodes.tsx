/**
 * transformNodes.tsx —— 「变换」业务节点声明
 *
 * 端口口径（用户 2026-11-10 定稿）：
 *   输入 rows ← 用料表 或 核对表（同一套 12 列行契约，下游不用关心是谁）
 *   输出 rows → BOM（输出形状与输入同构，BOM 卡一行都不用改）
 *
 * 尺寸 760×420：中间工序卡，比 BOM 卡（760×560）矮一档。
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
            defaultSize: { width: 760, height: 420 },
            inputs: [{ id: "rows", title: "数据", type: "table" }],
            /** 输出与输入同构（12 列行）→ BOM 直接吃 */
            outputs: [{ id: "rows", title: "数据", type: "table" }],
        },
        menu: { label: "变换", icon: QUICK_MENU_ICONS.GROUP },
        body: TransformNode,
    },
];
