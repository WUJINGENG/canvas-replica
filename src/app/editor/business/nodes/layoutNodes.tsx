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
             * 【两个行入口，各喂一维/二维（用户 2026-11-11 定稿 D1）】
             *   rows  ← 核对表：二维排样的分桶依据（类别/名称/尺寸/数量）
             *   sheet ← 用料表：一维木方的数据源（尺寸 + 备注里的原料长度）
             * 分两个口而不是共用一个，是为了让"一维吃哪张表、二维吃哪张表"写进架构，
             * 而不是靠读取代码里"取第一个"的隐含顺序（那正是两维打架的根因）。
             *
             * ⚠ sheet 口的 type 用 table：用料表有「表格」和「行」两个输出，
             *   这里要的是整张「表格」那个出口（类型 table）。从「行」口（json）拉过来接不上，
             *   这是有意的 —— 要的就是"整张表"，不是零散行。
             */
            inputs: [
                { id: "rows", title: "核对表行", type: "table", multiple: true },
                { id: "sheet", title: "用料表行", type: "table" },
                { id: "parts", title: "零件几何", type: "json", multiple: true },
            ],
            outputs: [{ id: "usage", title: "利用率", type: "table", multiple: true }],
        },
        menu: { label: "排版", icon: QUICK_MENU_ICONS.TABLE },
        /* rows ← 核对表（二维）；sheet ← 用料表（一维）；parts ← DXF / 轮廓（几何）。
           BUSINESS_FLOW: review → nesting、sheet → nesting、dxf → nesting、contour → nesting */
        ports: {
            inputs: {
                rows: { accepts: ["review"] },
                sheet: { accepts: ["sheet"] },
                parts: { accepts: ["dxf", "contour"] },
            },
        },
        body: LayoutNode,
    },
];
