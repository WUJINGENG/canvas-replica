/**
 * 业务节点注册机制 —— **一份声明，注册到三个表**。
 *
 * 【解决的问题】
 *   在本项目里新增一种节点，原本要动 4 个文件：
 *     ① canvasNodeRegistry.ts  加定义（type/尺寸/端口声明）
 *     ② creation.ts            加 ToolId + CREATE_SPEC（否则 createCardAt 不认）
 *     ③ nodes/bodyRegistry.ts  注册正文组件（否则只渲染卡壳）
 *     ④ kinds/index.ts         注册 kind 能力（resize / handlesPorts）
 *   业务节点不进工具栏，所以 ② 不需要；剩下 ①②④ 三处由本文件**一处搞定**。
 *
 * 【边界（不新增第二套机制）】
 *   · 定义仍进 `canvasNodeRegistry`（调它既有的 registerCanvasNode）
 *   · 能力仍进 `kindRegistry`（调它既有的 registerKind）
 *   · 正文仍进 `bodyRegistry`（调它既有的 registerNodeBodyByType）
 *   本文件只是**把三处收成一个入口**，不新建任何注册表、不新建建卡工厂。
 *
 * 【owner 口径】业务节点注册为 `{ kind: "builtin" }` —— 它们是本应用内建，
 *   不是外来插件；登记为 plugin 会带上插件快照（pluginState/nodeSnapshot），语义不符。
 */
import type { ComponentType } from "react";
import { registerCanvasNode, type CanvasNodeDefinition } from "../canvasNodeRegistry";
import { registerKind } from "../nodes/kindRegistry";
import { registerNodeBodyByType, type NodeBodyProps } from "../nodes/bodyRegistry";
import type { NodeKind } from "../nodes/nodeModel";

/** 一个业务节点的完整声明（写一份 = 三处都注册好） */
export type BusinessNodeSpec = {
    /** 节点定义（type 就是 nodeType；尺寸/端口声明写这里） */
    definition: CanvasNodeDefinition;
    /**
     * 用哪种卡（渲染家族）—— 决定**卡片样式**与 kind 能力。
     * 业务节点**复用既有 kind**（image / asset / table / panel），不新增卡种时填现有值。
     */
    kind: NodeKind;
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
        const { definition, kind } = spec;
        const resizeAllowed = spec.resizeAllowed ?? true;
        const handlesPorts = spec.handlesPorts ?? false;

        // ① 定义 → canvasNodeRegistry（owner = builtin）
        registerCanvasNode(definition, { kind: "builtin" });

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
