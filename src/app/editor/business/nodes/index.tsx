/**
 * 业务节点清单 —— **新增业务节点只改这一个文件**。
 *
 * 用法：在 BUSINESS_NODE_SPECS 里加一项（一个声明），
 *   启动时由 registerBusinessNodes() 一次性注册到三个表：
 *     ① canvasNodeRegistry（节点定义）② kindRegistry（kind 能力）③ bodyRegistry（正文）
 *
 * 调用点：business/bootstrap.ts（编辑器挂载时执行一次）。
 *
 * 声明形状（见 register.ts 的 BusinessNodeSpec）：
 *   {
 *     definition: {
 *       type:   "infinite-canvas.xxx",      // 节点身份（nodeType）
 *       kind:   "panel" | "image" | "table" // ← 用哪种卡（**必填**）
 *       version, stateVersion, title, category, defaultSize,
 *       inputs, outputs,                    // 端口声明（ports.ts 直接读它，一份真相）
 *     },
 *     body: 正文组件（不填则只渲染卡壳）
 *   }
 *
 * 说明：本文件用 .tsx —— 因为正文组件（body）是 JSX，写在 .ts 里编译不过。
 *
 * 目前为空：产品图 / 模板图 / DXF 等按用户节奏逐个加。
 */
import type { BusinessNodeSpec } from "../register";
import { CONTOUR_BUSINESS_NODES } from "./contourNodes";
import { LAYOUT_BUSINESS_NODES } from "./layoutNodes";
import { BOM_BUSINESS_NODES } from "./bomNodes";
import { TRANSFORM_BUSINESS_NODES } from "./transformNodes";
import { IMAGE_BUSINESS_NODES } from "./imageNodes";
import { PANEL_BUSINESS_NODES } from "./panelNodes";
import { TABLE_BUSINESS_NODES } from "./tableNodes";
import { IMAGE_GEN_BUSINESS_NODES } from "./imageGenNodes";

/**
 * 业务节点声明表（**汇总处**）。
 * 拆成多个文件按业务阶段分组：图片类 / 面板类 / 表格类 / 轮廓类，这里拼成一张总表。
 */
export const BUSINESS_NODE_SPECS: readonly BusinessNodeSpec[] = [
    ...IMAGE_BUSINESS_NODES,
    ...IMAGE_GEN_BUSINESS_NODES,
    ...PANEL_BUSINESS_NODES,
    ...TABLE_BUSINESS_NODES,
    ...CONTOUR_BUSINESS_NODES,
    ...LAYOUT_BUSINESS_NODES,
    ...BOM_BUSINESS_NODES,
    ...TRANSFORM_BUSINESS_NODES,
];
