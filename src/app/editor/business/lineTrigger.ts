/**
 * lineTrigger.ts —— 「**连线 = 提取开关**」的唯一实现（用户裁定 2026-11-07）。
 *
 * 语义（图片与 DXF 完全一致，没有第二套）：
 *   · 连上 图片 → 核对表  ⇒ 触发识别（覆盖写：重连=重新提取）
 *   · 连上 DXF  → 核对表  ⇒ 触发解析写入（由 syncBusinessData 负责，本文件不碰）
 *   · 删掉线              ⇒ **清空该核对表的行**（用户原话：图片删了直接清空；
 *                            DXF 一样 —— 想重跑就删线重连，不存在"重新提取按钮"）
 *
 * 为什么做成"对比前后连线找差异"，而不是每帧维持不变式：
 *   每帧补线/清表会让用户删不掉线（源项目点过名的坑）。连线是**事件**，只处理"这一次的变化"。
 *
 * 本文件不依赖 React：调用方给它前后两份连线快照，它告诉你要做什么。
 */
import type { NodeModel } from "../nodes/nodeModel";
import type { ConnectionModel } from "../nodes/demoConnections";
import { BUSINESS_NODE_TYPES } from "./plugin";

/** 一条连线两端的语义分类 */
export type LineEvent =
    | { kind: "image-to-review"; imageNodeId: string; reviewNodeId: string }
    | { kind: "dxf-to-review"; dxfNodeId: string; reviewNodeId: string };

const keyOf = (c: { from: string; to: string }) => `${c.from}->${c.to}`;

/** 把一条连线翻译成业务语义事件（不是"有意义的连线"就返回 null） */
export function lineEventOf(
    conn: { from: string; to: string },
    nodesById: Map<string, NodeModel>,
): LineEvent | null {
    const from = nodesById.get(conn.from);
    const to = nodesById.get(conn.to);
    if (!from || !to) return null;
    if (to.nodeType !== BUSINESS_NODE_TYPES.review) return null;
    if (from.nodeType === BUSINESS_NODE_TYPES.templateImage) {
        return { kind: "image-to-review", imageNodeId: from.id, reviewNodeId: to.id };
    }
    if (from.nodeType === BUSINESS_NODE_TYPES.dxf) {
        return { kind: "dxf-to-review", dxfNodeId: from.id, reviewNodeId: to.id };
    }
    return null;
}

/**
 * 对比前后两份连线，算出**新增**与**删除**的业务事件。
 * 只报"图片/DXF → 核对表"这两类；其它连线（产品主图、转接点等）不在此处管。
 */
export function diffLines(
    prev: readonly ConnectionModel[],
    next: readonly ConnectionModel[],
    nodes: readonly NodeModel[],
): { added: LineEvent[]; removed: LineEvent[] } {
    const nodesById = new Map(nodes.map((n) => [n.id, n]));
    const prevKeys = new Set(prev.map(keyOf));
    const nextKeys = new Set(next.map(keyOf));
    const added: LineEvent[] = [];
    const removed: LineEvent[] = [];
    for (const c of next) {
        if (prevKeys.has(keyOf(c))) continue;
        const ev = lineEventOf(c, nodesById);
        if (ev) added.push(ev);
    }
    for (const c of prev) {
        if (nextKeys.has(keyOf(c))) continue;
        const ev = lineEventOf(c, nodesById);
        if (ev) removed.push(ev);
    }
    return { added, removed };
}