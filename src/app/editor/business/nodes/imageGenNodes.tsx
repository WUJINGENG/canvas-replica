/**
 * imageGenNodes.tsx — "Agent 生图" business node declaration (added 2026-12-20).
 *
 * Pattern: same as every other file in this folder (imageNodes.tsx,
 * contourNodes.tsx, panelNodes.tsx, transformNodes.tsx) — one BusinessNodeSpec
 * array, registered once from business/nodes/index.tsx into BUSINESS_NODE_SPECS.
 *
 * Ports:
 *   inputs.image  — accepts role "template" or "product" (template-image /
 *     product-image), sourceKinds ["image"] — this is what lets a user connect
 *     either of those cards into this one. Connecting is optional: this node
 *     works with zero input connections too (pure text-to-image).
 *   outputs.image — sourceKinds ["image"]. Paired with the SOURCE_PRODUCERS
 *     registration in flow/producers.ts (reuses imageProducer verbatim), this
 *     is what lets this node's output connect into the contour card's "image"
 *     port (contourNodes.tsx accepts list was extended with "image-generate").
 */
import type { BusinessNodeSpec } from "../register";
import { BUSINESS_NODE_TYPES } from "../plugin";
import { QUICK_MENU_ICONS } from "../../quickMenuIcons";
import { ImageGenNode } from "./imageGenNode";

export const IMAGE_GEN_BUSINESS_NODES: BusinessNodeSpec[] = [
    {
        definition: {
            type: BUSINESS_NODE_TYPES.imageGenerate,
            /**
             * kind reuses the existing "panel" family (same as dxf/contour): a custom
             * body is supplied below via `body`, so the shared kind only decides
             * generic capabilities (resize/handlesPorts), not the content — see
             * register.ts's registeredKinds conflict check (same resizeAllowed/
             * handlesPorts defaults as the other "panel" cards, so no conflict).
             */
            kind: "panel",
            version: 1,
            stateVersion: 1,
            title: "Agent 生图",
            category: "generation",
            defaultSize: { width: 360, height: 460 },
            inputs: [{ id: "image", title: "输入图片", type: "media.image[]", multiple: true }],
            outputs: [{ id: "image", title: "生成结果", type: "media.image" }],
        },
        menu: { label: "Agent 生图", icon: QUICK_MENU_ICONS.AGENT },
        body: ImageGenNode,
        ports: {
            inputs: {
                /**
                 * Accepts both roles so it can hang off either product-image or
                 * template-image — matches the sourceKinds declared on their "image"
                 * outputs (imageNodes.tsx), so pickLinkPorts' kind-intersection check
                 * passes for both.
                 */
                image: { accepts: ["template", "product"], sourceKinds: ["image"] },
            },
            outputs: {
                image: { sourceKinds: ["image"] },
            },
        },
    },
];
