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
            /**
             * ★ 2026-12-09 两个入口，按用户定稿分工：
             *
             *   · `rows` 「数据」= 明细 + **规格/尺寸**（规格随行数据流下来，是数据的一部分）
             *     → 来自变换卡（拿到加减过尺寸的值）或用料表
             *   · `image`「产品主图」= **图片本身**（导出嵌图用）
             *     → 来自产品主图卡；图必须由主图卡自己提供（变换卡没有图片附件）
             *
             * 原 `product`（产品规格）专用入口已删：规格不再单独拉线，避免"同两张卡两根线"。
             */
            inputs: [
                { id: "rows", title: "数据", type: "table" },
                { id: "image", title: "产品主图", type: "media.image" },
            ],
            outputs: [],
        },
        menu: { label: "BOM 预览", icon: QUICK_MENU_ICONS.TABLE },
        /* 上游：变换（改完的表，行里带规格）或 用料表；image ← 产品主图（图片）。
           BUSINESS_FLOW: transform → bom、sheet → bom、productImage → bom */
        ports: {
            inputs: {
                rows: { accepts: ["transform", "sheet"] },
                /** 产品主图：只收产品主图卡的「产品主图」出口（不写 multiple → 第二根图线连不上）*/
                image: { accepts: ["product"], sourceKinds: ["image"] },
            },
        },
        body: BomNode,
    },
];
