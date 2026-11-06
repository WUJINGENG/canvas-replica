/**
 * 业务节点注册机制 —— **一份声明，注册到三个表**。
 *
 * 【解决的问题】
 *   在本项目里新增一种节点，原本要动 4 个文件：
 *     ① canvasNodeRegistry.ts  加定义（type/尺寸/端口声明）
 *     ② creation.ts            加 ToolId + CREATE_SPEC（否则 createCardAt 不认）
 *     ③ nodes/bodyRegistry.ts  注册正文组件（否则只渲染卡壳）
 *     ④ kinds/index.ts         注册 kind 能力（resize / handlesPorts）
 *   业务节点不进工具栏，所以 ② 不需要；剩下 ①③④ 三处由本文件**一处搞定**。
 *
 * 【边界（不新增第二套机制）】
 *   · 定义仍进 `canvasNodeRegistry`（调它既有的 registerCanvasNode）
 *   · 能力仍进 `kindRegistry`（调它既有的 registerKind）
 *   · 正文仍进 `bodyRegistry`（调它既有的 registerNodeBodyByType）
 *   本文件只是**把三处收成一个入口**，不新建任何注册表、不新建建卡工厂。
 *
 * 【卡种从哪来（一份真相）】
 *   `definition.kind` —— 定义自己声明「我用哪种卡」。
 *   本文件不再单独收一个 kind 字段（那样同一件事就有两处声明，迟早对不上）。
 *
 * 【owner 口径】业务节点注册为 `{ kind: "builtin" }` —— 它们是本应用内建，
 *   不是外来插件；登记为 plugin 会带上插件快照（pluginState/nodeSnapshot），语义不符。
 */
import type { ComponentType } from "react";
import { registerCanvasNode, type CanvasNodeDefinition } from "../canvasNodeRegistry";
import { BUSINESS_NODE_OWNER } from "./plugin";
import { registerKind } from "../nodes/kindRegistry";
import { registerNodeBodyByType, type NodeBodyProps } from "../nodes/bodyRegistry";

/** 一个业务节点的完整声明（写一份 = 三处都注册好） */
export type BusinessNodeSpec = {
    /**
     * 节点定义。
     * **必须填 `kind`** —— 它决定这张卡长什么样（图片卡 / 表格卡 / 面板卡）。
     * 不填会在注册时报错，而不是让卡片悄悄退化成 kind-asset。
     */
    definition: CanvasNodeDefinition & { kind: NonNullable<CanvasNodeDefinition["kind"]> };
    /**
     * 创建菜单里的展示信息（**不填则不进菜单**）。
     * 为什么放在声明里而不是写死在 QuickCreatePanel：
     *   菜单是「业务节点清单」的一个视图，清单只有一份（本文件的 SPECS），
     *   菜单不该再抄一遍 —— 否则加一个节点要改两处。
     */
    menu?: {
        /** 菜单条目文案（如「核对表」） */
        label: string;
        /** 菜单图标（Phosphor 口径的 svg 字符串） */
        icon: string;
    };
    /** 是否允许缩放手柄（缺省 true，与 kindRegistry 的缺省一致） */
    resizeAllowed?: boolean;
    /** 正文是否自管端口（缺省 false） */
    handlesPorts?: boolean;
    /** 正文组件（缺省不注册 → 该节点只渲染卡壳与端口，由调用方决定何时补正文） */
    body?: ComponentType<NodeBodyProps>;
};

/**
 * kind 能力只注册一次（同一个 kind 被多个业务节点共用时）。
 * 为什么需要这道闸：`registerKind` 是 Map.set，后写的覆盖前写的 ——
 * 若两个声明对同一个 kind 给了不同的 resizeAllowed，会**静默**以后者为准（第二真相）。
 * 所以这里记住已注册的 kind，并在发现冲突时显式报错（不猜、不静默）。
 */
const registeredKinds = new Map<string, { resizeAllowed: boolean; handlesPorts: boolean }>();

/**
 * 一次性注册一批业务节点。
 * 幂等：重复调用同一批不会产生副作用（Map.set 覆盖为同值）。
 */
export function registerBusinessNodes(specs: readonly BusinessNodeSpec[]): void {
    for (const spec of specs) {
        const definition = spec.definition;
        const kind = definition.kind; // 已在类型上要求必填
        if (!kind) {
            throw new Error(`[business] 定义 "${definition.type}" 没写 kind —— 卡片会拿不到卡种（会退化成 kind-asset）。`);
        }
        const resizeAllowed = spec.resizeAllowed ?? true;
        const handlesPorts = spec.handlesPorts ?? false;

        // ① 定义 → canvasNodeRegistry（owner = builtin）
        registerCanvasNode(definition, BUSINESS_NODE_OWNER);

        // ② kind 能力 → kindRegistry（同 kind 只注册一次，冲突即报错）
        const seen = registeredKinds.get(kind);
        if (!seen) {
            registerKind({ kind, resizeAllowed, handlesPorts });
            registeredKinds.set(kind, { resizeAllowed, handlesPorts });
        } else if (seen.resizeAllowed !== resizeAllowed || seen.handlesPorts !== handlesPorts) {
            throw new Error(
                `[business] kind "${kind}" 已被注册为 ${JSON.stringify(seen)}，` +
                    `本次声明是 ${JSON.stringify({ resizeAllowed, handlesPorts })} —— ` +
                    `同一个 kind 的能力必须一致（避免静默覆盖成第二真相）。`,
            );
        }

        // ③ 正文 → bodyRegistry（按 **nodeType** 注册，不按 kind ——
        //    否则会顶掉同 kind 的通用正文，例如所有 table 类卡都被业务正文覆盖）
        if (spec.body) registerNodeBodyByType(definition.type, spec.body, { handlesPorts });
    }
}
