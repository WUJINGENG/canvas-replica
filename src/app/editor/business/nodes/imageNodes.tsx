/**
 * 图片类业务节点 —— 产品主图 / 模板图片。
 *
 * 【为什么两种】
 *   源项目 `BUSINESS_FLOW`（business-nodes.tsx L55-76）把它们分开：
 *     ProductImage → [TemplateImage, Dxf]    产品主图是流程源头
 *     TemplateImage → [Review, Contour]      模板图往下接核对表/轮廓
 *   两者**共用图片卡**（kind="image"），靠 `nodeType` 区分 —— 它们端口不同：
 *     · 产品主图：无输入、有输出（源头）
 *     · 模板图片：有输入（来自产品主图）、有输出（去核对表/轮廓）
 *
 * 【尺寸】**复用本项目图片卡尺寸 300×220**（creation.ts 的 CREATE_SPEC.image）。
 *   不采用源项目的 340×240 —— 用户口径 2026-11-06：UI 以我们项目为主，尺寸复用本项目。
 *
 * 【正文】不单独写 —— 走 bodyRegistry 的 kind 回退（kind="image" → ImageNode），
 *   与现有图片卡完全一致；等要显示附件/业务角标时再按 nodeType 覆盖。
 *
 * 【图标】复用本项目 quickMenuIcons 现成的（都是标的活体抽出来的，不新造图形）：
 *   · 产品主图 → IMAGE_COMPARE —— **它的图形其实是「图片」**（相框 + 山 + 太阳），
 *                                只是名字来自创建菜单的「图像对比」条目
 *   · 模板图片 → UPLOAD —— 文件 + 上箭头，对应「用户上传的图纸」
 *
 *   ⚠ 避坑（实测渲染确认过）：**不要用 `LLM_ICONS.OUTPUT_IMAGE`** ——
 *     名字像图片，实际画的是**表格**（网格线）。按名字选图标会选错，必须渲染出来看。
 */
import { QUICK_MENU_ICONS } from "../../quickMenuIcons";
import type { BusinessNodeSpec } from "../register";
import { ImageBizNode } from "./ImageBizNode";

export const IMAGE_BUSINESS_NODES: BusinessNodeSpec[] = [
    {
        definition: {
            type: "infinite-canvas.product-image",
            kind: "image",
            version: 1,
            stateVersion: 1,
            title: "产品主图",
            category: "image",
            defaultSize: { width: 300, height: 220 },
            // 源头：没有输入
            inputs: [],
            // 一张图 → 单值 media.image（不是数组；它不产多张）
            /**
             * 产品主图只输出**图片本身**一种东西。
             *
             * ★2026-11-14 删掉了这里的 `rows`（识别出的行）输出口（用户裁定 A）。
             *   原注释写着"加上 rows 才能让用户自己把线画到核对表"—— 但那个意图**从未成立**：
             *     · BUSINESS_FLOW 里 productImage 的下游从第一次提交（64e4bcb）起就只有
             *       [templateImage, dxf]，从来没有 review
             *     · 所以这个口挂了很久，谁都接不上它（契约检查脚本 ③孤儿口 报的就是它）
             *   而识别行进核对表本来就有合法路径：**模板图片.rows → 核对表.rows**
             *   （businessFlow.ts:98 允许，且数据同样是 imageProducer 从 business.rows 产的），
             *   产品主图 → 模板图片 → 核对表 这条链本来就通。
             *   留着这个口只会让人误以为"能从主图直接拉行到核对表"，删。
             *
             * ⚠ 注意：删的是**端口声明**，不是产出能力。
             *   imageProducer（flow/producers.ts:48-79）照样会产 sourceKind:"rows"，
             *   因为模板图片共用同一个 producer 且它的 rows 口是真的在用。
             */
            outputs: [{ id: "image", title: "产品主图", type: "media.image" }],
        },
        body: ImageBizNode,
        menu: { label: "产品主图", icon: QUICK_MENU_ICONS.IMAGE_COMPARE },
    },
    {
        definition: {
            type: "infinite-canvas.template-image",
            kind: "image",
            version: 1,
            stateVersion: 1,
            title: "模板图片",
            category: "image",
            defaultSize: { width: 300, height: 220 },
            // 接收产品主图的连接（BUSINESS_FLOW: ProductImage → TemplateImage）
            inputs: [{ id: "product", title: "产品主图", type: "media.image" }],
            /**
             * 两种输出（对应它产出的两种原始数据）：
             *   · image —— 图纸本身（轮廓算几何用）
             *   · rows  —— 识别出来的行（核对表/用料表铺表用）
             */
            outputs: [
                { id: "image", title: "图纸", type: "media.image" },
                { id: "rows", title: "识别出的行", type: "table" },
            ],
        },
        body: ImageBizNode,
        menu: { label: "模板图片", icon: QUICK_MENU_ICONS.UPLOAD },
        /* 产品主图的连线落到这个口（BUSINESS_FLOW: productImage → templateImage）*/
        ports: { inputs: { product: { accepts: ["product"] } } },
    },
];
