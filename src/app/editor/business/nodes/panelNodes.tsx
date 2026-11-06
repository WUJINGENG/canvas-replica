/**
 * 面板类业务节点 —— DXF 图纸（先落地这一张，验证面板卡整条路）。
 *
 * 【尺寸】复用本项目 Agent 卡尺寸 360×310（用户口径 2026-11-06：按我们项目卡片尺寸来，复用）。
 *   卡片可拉大（kind=panel 的 resizeAllowed=true）。
 *
 * 【端口】无输入、有一个输出 —— 图纸是这一段的源头，往下接核对表 / 轮廓
 *   （源项目 BUSINESS_FLOW：Dxf → [Review, Contour]）。
 */
import type { BusinessNodeSpec } from "../register";
import { DxfNode, DXF_ICON } from "./dxfNode";

export const PANEL_BUSINESS_NODES: BusinessNodeSpec[] = [
    {
        definition: {
            type: "infinite-canvas.dxf",
            kind: "panel",
            version: 1,
            stateVersion: 1,
            title: "DXF 图纸",
            category: "data",
            defaultSize: { width: 360, height: 310 },
            inputs: [],
            outputs: [{ id: "dxf", title: "图纸数据", type: "artifact" }],
        },
        menu: { label: "DXF 图纸", icon: DXF_ICON },
        body: DxfNode,
    },
];
