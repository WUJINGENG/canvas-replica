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
            /**
             * ★ 2026-12-09 两个出口，分工按用户定稿：
             *
             *   · `image`「产品主图」= **图片本身** → BOM 卡（导出嵌图用）
             *   · `spec` 「产品规格」= 规格/尺寸/米数/类别 → 变换卡（提供原始规格做加减）
             *
             * 【为什么图片口必须存在】
             *   原来 BOM 是"顺规格线找到上游节点再读它的附件"，那时规格直连主图，能取到图。
             *   规格改成随数据流走之后，规格来源变成了**变换卡** —— 变换卡没有图片附件，
             *   于是导出 BOM 拿不到主图（实测 bug）。图片必须从主图卡自己连过来，语义最干净：
             *   **数据归数据、图归图**。
             *
             * 【为什么不再连模板图片 / DXF】
             *   用户口径「产品主图 → 模板图片这条链完全不用」，模板图都是单独上传的；
             *   DXF 根本没有输入口。所以图片口的唯一接收方是 BOM。
             *
             * 端口标题用「产品主图 / 产品规格」：之前叫「产品信息」与实际内容（规格数据）
             * 对不上，也容易与卡名「产品主图」混淆。
             */
            outputs: [
                { id: "image", title: "产品主图", type: "media.image" },
                { id: "spec", title: "产品规格", type: "product.spec" },
            ],
        },
        body: ImageBizNode,
        menu: { label: "产品主图", icon: QUICK_MENU_ICONS.IMAGE_COMPARE },
        /**
         * 出口契约（connectionSnap.pickLinkPorts 的第二道判据：双方都声明 sourceKinds 时须有交集）。
         */
        ports: {
            outputs: {
                image: { sourceKinds: ["image"] },
                spec: { sourceKinds: ["spec"] },
            },
        },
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
            /**
             * 源头卡：**没有输入**。
             *
             * ★ 2026-12-09 删掉原来的 `product`（产品主图，media.image）入口。
             *   它从来没有消费者：全项目没有任何 `sourcesAtPortOf(..., "product")`
             *   指向这张卡（那张表的口只看自己的上游），实测全库也没有一条
             *   「产品主图 → 模板图片」的连线。而产品主图的 `image` 出口已删
             *   （用户口径：模板图都是单独上传的），留着这个入口就是
             *   契约检查脚本 ②假口 —— 声明了一个永远无人能接的入口。
             *
             * 模板图片的数据全部来自**它自己的附件**（business.attachment），
             *   与"属于哪个产品"无关，所以不需要任何上游。
             */
            inputs: [],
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
    },
];
