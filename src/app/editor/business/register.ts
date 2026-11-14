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
import type { BusinessRole } from "./types";
/**
 * 数据形态（挑端口时要比对"源口产什么 vs 目标口要什么"）。
 * 定义在 flow/source.ts:50 —— 唯一真相，不在这里另列一份。
 */
import type { SourceKind } from "./flow/source";

/**
 * 端口的**业务语义**（数据流契约，2026-11-11 定）。
 *
 * 【为什么需要它 —— 这是个结构缺口，不是漏配】
 *   画布层只知道端口**类型**（table / json / artifact），据此判"这条线能不能画"
 *   （`portCompatibility.ts:34`）。但"这个口该收谁的数据"从来没人声明，
 *   于是 6 处读取各写一套口径（有的取第一个、有的全合并），一维二维才会互相打架。
 *
 * 【为什么放在业务层而不是 `CanvasPortDef` 里】
 *   `canvasNodeRegistry.ts` 的端口形状是**照反编译标的原样搬的**（文件头明写"不在此处造形状"），
 *   往里塞业务角色 = 画布层反过来依赖业务概念，依赖方向就错了。
 *   业务层本来就在给画布定义补业务含义（`menu` / `resizeAllowed` / `handlesPorts` 都是先例），
 *   端口语义加在这里是同一件事的延续，不是新机制。
 *
 * 【它与"菜单表"的分工（易混，见 docs/数据流架构-端口契约定义.md 3.2）】
 *   · 本契约（门 C）：**这个口收谁的数据** → 决定读取端读哪个口、能不能接
 *   · `BUSINESS_FLOW`（门 B）：**拉线到空白处菜单列哪些** → 工作流建议，
 *     允许出现"该节点没有入口、但下一步确实该建它"的边（如 product → dxf）
 *   两者职责不同，用**对账断言**保证不漏（不合并成一张表）。
 */
export type BusinessPortSemantics = {
    /**
     * 入口：按 port id 声明"允许哪些角色接进来"。没声明的端口 = 不收（显式优于默认）。
     *
     * `sourceKinds`（2026-11-14 补，路线图第 3 步）：这个口**要的是哪种数据形态**。
     *   为什么光有角色不够：同一个上游（DXF）同时产「行」和「几何」两种形态，
     *   只写角色就分不开"哪个源口喂这个入口"，于是挑端口只能按类型兼容猜第一个，
     *   结果把 DXF 的「行数据」口连到排版的「零件几何」口（观感错、语义也错）。
     */
    inputs?: Record<string, { accepts: readonly BusinessRole[]; sourceKinds?: readonly SourceKind[] }>;
    /**
     * 出口：按 port id 声明"这个口产哪种数据形态"（2026-11-14 补，路线图第 3 步）。
     *
     * 【为什么现在才写】
     *   原来这里留着一段注释说"暂时不声明出口的 sourceKind"，理由是：
     *     「实测现状：所有 producer 产出的 fromPort 都是空字符串 —— 源头数据并没有绑到
     *      具体出口上…现在给每个出口写 sourceKind 等于**编一个还不存在的对应关系**。
     *      等第 2 步把源真正绑到口上之后再补，届时才有事实可抄。」
     *   第 2 步已在 `89b59d7` 完成（8 处 producer 的 fromPort 全部填成真实值，残留 0），
     *   所以现在**有事实可抄**：下面的声明逐条对照 producers.ts 的实际产出写的，不是设想。
     */
    outputs?: Record<string, { sourceKinds: readonly SourceKind[] }>;
};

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
    /**
     * 端口业务语义（见 BusinessPortSemantics）。
     * 不填 = 这个节点还没有端口契约（迁移期兼容）；填了就以它为准。
     */
    ports?: BusinessPortSemantics;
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
