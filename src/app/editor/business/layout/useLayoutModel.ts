/**
 * layout/useLayoutModel.ts —— 排版卡读模型的 hook（★ GB-16 P6：依赖改「输入内容」，不再挂 doc）
 *
 * 以前：useMemo(() => layoutModelOf(...), [doc]) —— doc 跟着排样运行态 / 选中 / 高亮变，
 *   排样时每 200ms 一帧就把整张卡的模型重算一遍（展平轮廓 + 分桶 + 核对尺寸）。
 * 现在：只在**影响模型的输入**变了才重算 ——
 *   · 节点内容：每个节点除位置 / 尺寸外的全部字段（引用比较；拖卡片只改 x/y，不重算）
 *   · 连线：from / to / 入口 / 类型
 *   · ★ 2026-11-27 DXF 几何缓存版本（use-dxf-parts 可订阅）：几何不落库、刷新后异步解析，
 *     解析完节点没变 —— 以前模型不重算，排版卡一直停在「缺几何 / 已过期」，要用户随便改一处才恢复
 *   排样运行态、选中、高亮不在节点里 → 不触发。
 *   不按「上游哪几张卡」挑节点：行来源会多跳（producers 回溯核对表）、组会展开成员 ——
 *   挑漏一张就是读旧数据；全图按引用比较只是 O(节点数) 的指针对比，便宜且不会漏。
 */
import { useEffect, useMemo, useRef } from "react";
import type { NodeModel } from "../../nodes/nodeModel";
import type { ConnectionModel } from "../../nodes/demoConnections";
import { layoutModelOf } from "../flow/queries";
import type { LayoutModel } from "./model";
import { ensureDxfParts, useDxfPartsVersion } from "../dxf/use-dxf-parts";

/** 只是摆放，不进模型的字段 */
const LAYOUT_ONLY_FIELDS = new Set(["x", "y", "w", "h", "visualH"]);

/** 节点内容键：除摆放字段外的全部字段值（按字段名排序，引用比较）*/
export function nodesContentKeyOf(nodes: readonly NodeModel[]): unknown[] {
    const out: unknown[] = [];
    for (const n of nodes) {
        for (const k of Object.keys(n).sort()) {
            if (LAYOUT_ONLY_FIELDS.has(k)) continue;
            out.push(k, (n as Record<string, unknown>)[k]);
        }
        out.push("\u0000");
    }
    return out;
}

const sameRefs = (a: readonly unknown[], b: readonly unknown[]) => a.length === b.length && a.every((v, i) => v === b[i]);

type SlimConnection = { from: string; to: string; toPort?: string; kind?: string };

export function useLayoutModel(nodes: readonly NodeModel[], slimConns: readonly SlimConnection[], nodeId: string): { model: LayoutModel; connections: ConnectionModel[] } {
    const connKey = slimConns.map((c) => `${c.from}>${c.to}:${c.toPort ?? ""}:${c.kind === "ref" ? "ref" : "flow"}`).join("|");
    /** BodyDoc 给的是精简连接 → 补成 ConnectionModel（缺端口填空串，不猜）*/
    const connections = useMemo(
        () =>
            slimConns.map((c, i) => ({
                id: `c-${i}`,
                from: c.from,
                to: c.to,
                fromPort: "",
                toPort: c.toPort ?? "",
                kind: (c.kind === "ref" ? "ref" : "flow") as "ref" | "flow",
            })),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [connKey],
    );
    const contentKey = nodesContentKeyOf(nodes);
    const version = useRef<{ key: unknown[]; n: number }>({ key: contentKey, n: 0 });
    if (!sameRefs(version.current.key, contentKey)) version.current = { key: contentKey, n: version.current.n + 1 };
    const inputVersion = version.current.n;
    const dxfVersion = useDxfPartsVersion();
    const model = useMemo(
        () => layoutModelOf(nodes, connections, nodeId),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [inputVersion, connections, nodeId, dxfVersion],
    );
    /* 排版要的 DXF 几何还没解析：自己触发（不靠 DXF 卡挂载；同一份图纸只解析一次）*/
    useEffect(() => {
        for (const s of model.pendingDxf) ensureDxfParts(s.path, s.fileName);
    }, [model]);
    return { model, connections };
}
