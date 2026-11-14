/**
 * 面板类业务节点 —— DXF 图纸（先落地这一张，验证面板卡整条路）。
 *
 * 【尺寸 360×375】用户 2026-11-06 口径：**按 Agent 卡的大小**。
 *   依据是实测（不是猜）：本项目 Agent 卡（kind=llm）在画布上的实际世界尺寸是
 *   `styleW=360px / styleH=375px`（宽 360 是 CREATE_SPEC.llm.w，高 375 是内容实测撑出来的高）。
 *   所以这里取 360×375，让面板卡与 Agent 卡看起来同量级。
 *
 *   ⚠ 走过的弯路（如实登记）：一开始给 360×310（抄 CREATE_SPEC 的 w/h），
 *     又把「一律复用本项目同卡种尺寸」误用成 800×600（抄源项目 DXF 尺寸）。
 *     都不对 —— 结论按用户口径：**照 Agent 卡的实测尺寸**。
 *
 * 【端口】无输入、有一个输出 —— 图纸是这一段的源头，往下接核对表 / 轮廓
 *   （源项目 BUSINESS_FLOW：Dxf → [Review, Contour]）。
 */
import type { BusinessNodeSpec } from "../register";
import { BUSINESS_NODE_TYPES } from "../plugin";
import { DxfNode, DXF_ICON } from "./dxfNode";

export const PANEL_BUSINESS_NODES: BusinessNodeSpec[] = [
    {
        definition: {
            /**
             * ★2026-11-14：原来这里写的是字面量 `"infinite-canvas.dxf"`。
             *   其他 8 类节点全部用 `BUSINESS_NODE_TYPES.xxx` 常量（plugin.ts:35-61 是唯一 owner）。
             *   字面量的问题是"常量改名时这里不会跟着改，而且字符串相同所以 tsc 不报错"——
             *   等于埋了一颗只有运行时才会发现的雷（契约检查脚本 S23 顺手清掉）。
             */
            type: BUSINESS_NODE_TYPES.dxf,
            kind: "panel",
            version: 1,
            stateVersion: 1,
            title: "DXF 图纸",
            category: "data",
            // 对齐 Agent 卡实测尺寸（360×375），用户口径 2026-11-06
            defaultSize: { width: 360, height: 375 },
            inputs: [],
            // 输出类型必须是 `table`：它产出的是 12 列行数据，下游核对表的入口也是 table。
            // （原先写 artifact 是错的：兼容表里 artifact 只能做接收端，从源端发不出去 → 连不到核对表）
            /**
             * 两个输出：
             *   · rows  —— 12 列行（核对表要）
             *   · parts —— 裁片几何（**排版节点要**；点集 mm + 片名 + 几何身份）
             * 几何以前只存在节点内部（business.dxf + 缓存），下游拿不到 → 无法排样。
             */
            outputs: [
                { id: "rows", title: "行数据", type: "table" },
                { id: "parts", title: "裁片几何", type: "json", multiple: true },
            ],
        },
        menu: { label: "DXF 图纸", icon: DXF_ICON },
        body: DxfNode,
    },
];
