/**
 * 交互意图层（命令）—— 接缝 C。
 *
 * 目的：把"用户做了什么"与"怎么改数据/要不要提交后端"分开：
 *   视图/手势 → 产生 Intent（纯数据） → applyIntent 本地生效 → 可选 submit 给后端
 * 现在只做本地生效；后端同步协议未定，故只留 submit 钩子（不猜协议）。
 *
 * 规则：
 *   1. 所有写入仍走 NodeModel 纯变换（tableOps 等），本层不碰 DOM
 *   2. 一个 Intent 只描述一件事，便于将来做 undo/同步/审计
 */
import type { NodeModel } from "../nodes/nodeModel";
import {
    addColumn,
    addRow,
    removeColumn,
    removeRow,
    setCell,
    setColumnName,
    setColumnWidth,
    setRowHeight,
    setRowHeightLimit,
    resetSize,
} from "../nodes/table/tableOps";

/** 文档级：连线（源码 connections 数组，不属于单个节点数据） */
export type ConnectionRecord = {
    id: string;
    from: string;
    to: string;
    fromPort?: string;
    toPort?: string;
    kind: "ref" | "flow";
    hub?: unknown;
};

export type Intent =
    | { type: "node.move"; id: string; x: number; y: number }
    | { type: "node.resize"; id: string; w: number; h: number }
    | { type: "table.setCell"; id: string; row: number; col: number; value: string }
    | { type: "table.setColumnName"; id: string; col: number; name: string }
    | { type: "table.addRow"; id: string }
    | { type: "table.removeRow"; id: string; row: number }
    | { type: "table.addColumn"; id: string }
    | { type: "table.removeColumn"; id: string; col: number }
    | { type: "table.setColumnWidth"; id: string; index: number; width: number; isInput?: boolean }
    | { type: "table.setRowHeight"; id: string; index: number; height: number }
    | { type: "table.resetSize"; id: string; kind: "column" | "row" | "input"; index: number }
    | { type: "table.setRowHeightLimit"; id: string; which: "min" | "max"; value: number }
    /**
     * 写 protocolParams 某键 —— 源码 Xg L51748：
     *   t.params.protocolParams = { ...t.params.protocolParams || {}, [e]: o }; t.updatedAt = Date.now(); ke();
     */
    | { type: "node.setProtocolParam"; id: string; key: string; value: unknown }
    /**
     * 写 params 某键 —— 源码 QA L51769（换引擎同时重置 model）等
     */
    | { type: "node.setParam"; id: string; key: string; value: unknown }
    /**
     * 写提示词 —— 源码 Hp L59884：`t.params.prompt = e` 之后按输入变化清理并回算 mode。
     * 输入清理依赖 n3/br/Ru/qi/fi（未全读）→ 本版只做 prompt 写入 + updatedAt，
     * 清理逻辑登记为未定位，不猜。
     */
    | { type: "node.setPrompt"; id: string; prompt: string }
    /**
     * 整表替换卡片 inputs —— 源码 Hp L59884 的收尾动作：
     *   t.inputs = t.inputs.filter(c => !u.has(c.nodeId))
     *   u = 新正文里已不再引用（n3）、且不再由上游提供（br）的输入
     * 必须做成意图：inputs 是卡片数据，只有 dispatchIntent 一个写入口（否则会造出第二个 owner）。
     */
    | { type: "node.setInputs"; id: string; inputs: { nodeId?: string; name?: string; kind?: string; url?: string; role?: string }[] }
    /**
     * 批量写 protocolParams + 可选清 textResult / 重置 run。
     * 对应源码一批 llm 写入函数（每条都同时写多个键）：
     *   HI L58518  执行模式切换 {llmMode, llmOutputMode:"text", llmSkillEnabled:false, llmExecutionMode:undefined}
     *   OL L58607  Skill 开关   {llmSkillEnabled, llmMode, llmExecutionMode:undefined, llmSkillCategory, llmSkillId} + run={status:"idle"}
     *   jL L58636  换分类       {llmSkillCategory, llmSkillId} + textResult=null + run={status:"idle"}
     *   VL L58650  换 Skill     {llmSkillId} + textResult=null + run={status:"idle"}
     *   HL L58538  并发数       {llmAgentConcurrency: clamp1..10}
     *   UL L58691  聊天区高     {llmChatHeight: clamp140..520}（拖动过程中逐帧写，无 updatedAt —— 源码原文如此，松手才 ke()）
     *   S1 L58711  输出模式     {llmOutputMode}
     *   DL L58548  Agent图像模型 {llmAgentImageTarget}
     */
    | {
          type: "node.setProtocolParams";
          id: string;
          params: Record<string, unknown>;
          /** 源码 jL/VL：换 Skill 时清空运行结果 */
          clearTextResult?: boolean;
          /** 源码 OL/jL/VL/HI(未写run)：重置运行态 */
          resetRun?: boolean;
        }
    | { type: "connection.add"; connection: ConnectionRecord }
    | { type: "connection.remove"; id: string }
    | { type: "table.openFullscreen"; id: string }
    | { type: "table.closeFullscreen"; id: string };

/** 纯应用：不满足前置条件时返回 null（调用方据此判断是否真的改了） */
export function applyIntent(node: NodeModel, intent: Intent): NodeModel | null {
    switch (intent.type) {
        case "node.move":
            return { ...node, x: intent.x, y: intent.y };
        case "node.setProtocolParam": {
            const pp = { ...((node.params?.protocolParams as Record<string, unknown>) || {}) };
            pp[intent.key] = intent.value;
            return { ...node, params: { ...(node.params || {}), protocolParams: pp }, updatedAt: Date.now() };
        }
        case "node.setParam":
            return { ...node, params: { ...(node.params || {}), [intent.key]: intent.value }, updatedAt: Date.now() };
        case "node.setProtocolParams": {
            const pp = { ...((node.params?.protocolParams as Record<string, unknown>) || {}) };
            for (const [k, v] of Object.entries(intent.params)) {
              // 源码用 undefined 表示"删键"（llmExecutionMode: undefined），JSON 里没有 undefined → 直接删
              if (v === undefined) delete pp[k];
              else pp[k] = v;
            }
            const next = { ...node, params: { ...(node.params || {}), protocolParams: pp }, updatedAt: Date.now() };
            if (intent.clearTextResult) (next as { textResult?: unknown }).textResult = undefined;
            if (intent.resetRun) (next as { run?: unknown }).run = { status: "idle" };
            return next;
        }
        case "node.setInputs":
            return { ...node, inputs: intent.inputs as never, updatedAt: Date.now() };
        case "node.setPrompt":
            return { ...node, params: { ...(node.params || {}), prompt: intent.prompt }, updatedAt: Date.now() };
        case "node.resize":
            return { ...node, w: intent.w, h: intent.h };
        case "table.setCell":
            return setCell(node, intent.row, intent.col, intent.value);
        case "table.setColumnName":
            return setColumnName(node, intent.col, intent.name);
        case "table.addRow":
            return addRow(node);
        case "table.removeRow":
            return removeRow(node, intent.row);
        case "table.addColumn":
            return addColumn(node);
        case "table.removeColumn":
            return removeColumn(node, intent.col);
        case "table.setColumnWidth":
            return setColumnWidth(node, intent.index, intent.width, intent.isInput);
        case "table.setRowHeight":
            return setRowHeight(node, intent.index, intent.height);
        case "table.resetSize":
            return resetSize(node, intent.kind, intent.index);
        case "table.setRowHeightLimit":
            return setRowHeightLimit(node, intent.which, intent.value);
        // 连线是文档级数据，由 dispatchIntent 单独处理
        case "connection.add":
        case "connection.remove":
        // 全屏开合属于视图态，不是节点数据；由视图层处理
        case "table.openFullscreen":
        case "table.closeFullscreen":
            return null;
        default:
            return null;
    }
}

export type IntentDeps = {
    /** 读当前节点（调用方保证是最新数据） */
    getNode(id: string): NodeModel | undefined;
    /** 写回（现有单一写入口） */
    updateNode(id: string, updater: (n: NodeModel) => NodeModel): void;
    /** 文档级：读当前连线集合 */
    getConnections?: () => ConnectionRecord[];
    /** 文档级：写连线集合（唯一入口） */
    updateConnections?: (updater: (list: ConnectionRecord[]) => ConnectionRecord[]) => void;
    /**
     * ★ 2026-12-09 **入口基数判据**（单值口 / 多值口），由调用方注入。
     *
     * 为什么不在这里直接 import 业务节点模块：interaction 层不该反向依赖业务卡实现，
     * 保持依赖单向。实现见 EditorStage 的 addConnection（用 definitionOfNode）。
     *
     * @returns true = 单值入口（只能接一根线）；false = 多值口 / 未知端口（不拦）
     */
    isSingleInput?: (nodeId: string, portId: string) => boolean;
    /** 可选：提交给后端（协议未定，先不实现；接后端时在此处接入） */
    submit?: (intent: Intent) => Promise<void>;
};

/** 分发：本地生效 + 可选提交；返回是否真正改变了数据 */
export async function dispatchIntent(deps: IntentDeps, intent: Intent): Promise<boolean> {
    // 文档级：连线
    if (intent.type === "connection.add" || intent.type === "connection.remove") {
        if (!deps.getConnections || !deps.updateConnections) return false;
        /**
         * ★ 2026-12-09 **单值入口拒绝第二根线**（B 方案，用户裁定）。
         *
         * 【为什么加在这里】本函数是连线数据的**唯一写入口**。而基数（`multiple`）
         *   以前只写在端口声明里、**从没被执行** —— 单值入口能接进任意多条线，
         *   读取侧只好"按口全给"，同一份行被两个上游各给一次 → 核算金额翻倍（实测踩过）。
         *   在写入口拦一次，读取侧就不需要判重（判重只是掩盖症状）。
         *
         * 【为什么是拒绝而不是替换】用户裁定 B：不静默替换。返回 false 让调用方
         *   （EditorStage）弹提示，用户自己决定删哪根 —— 不静默失败。
         *
         * 【边界】只有调用方注入了 isSingleInput 才启用；内置卡、未知端口一律放行
         *   （它们不参与业务端口契约，不能被这条规则误伤）。
         */
        if (intent.type === "connection.add" && deps.isSingleInput) {
            const next = intent.connection;
            const portId = next.toPort ?? "";
            if (deps.isSingleInput(next.to, portId)) {
                const occupied = deps.getConnections().some(
                    (c) => c.to === next.to && (c.toPort ?? "") === portId,
                );
                if (occupied) return false;
            }
        }
        deps.updateConnections((list) => {
            if (intent.type === "connection.remove") {
                // 源码 Vb L61328：按 id 移除
                return list.filter((c) => c.id !== intent.id);
            }
            const next = intent.connection;
            // 源码 Xi L61039 第9步：from/to/fromPort/toPort 完全相同则不重复添加
            const dup = list.some(
                (c) => c.from === next.from && c.to === next.to && (c.fromPort || "") === (next.fromPort || "") && (c.toPort || "") === (next.toPort || ""),
            );
            return dup ? list : [...list, next];
        });
        if (deps.submit) await deps.submit(intent);
        return true;
    }
    const node = deps.getNode(intent.id);
    if (!node) return false;
    const next = applyIntent(node, intent);
    if (!next) return false;
    deps.updateNode(intent.id, () => next);
    if (deps.submit) {
        try {
            await deps.submit(intent);
        } catch {
            // 提交失败不吞错：由调用方决定重试/回滚（协议未定，暂不实现）
            throw new Error("intent submit failed");
        }
    }
    return true;
}
