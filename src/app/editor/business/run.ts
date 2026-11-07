/**
 * run.ts —— 节点运行态（`node.run`）的**唯一读写与换算实现**。
 *
 * 单一真相（2026-11-07 定稿，两方参考的最终结论）：
 *   · 状态存在**标的原生字段** `node.run.status`（识别任务不再另造 business.job）；
 *   · status **直通后端原值**：pending/running/done/failed/cancelled（识别）
 *     与 idle/ready/running/error（标的原生节点）—— 本文件是唯一的"状态→画面"换算处，
 *     卡片组件只渲染，不自己判断（两处各判一次迟早分叉）。
 *
 * 语义（用户裁定 2026-11-07）：**连线 = 提取的唯一开关**
 *   连上 → 提取（DXF 本地解析 / 图片走识别）；删线 → 清空；重连 → 重新提取。
 *   没有"重新提取"按钮 —— 想重跑，删线重连即可。
 */
import type { NodeModel } from "../nodes/nodeModel";

/** 写入运行态的唯一入口（合并式：只改传入的键，其余保留） */
export function setRun(node: NodeModel, patch: Partial<NonNullable<NodeModel["run"]>>): NodeModel {
    return {
        ...node,
        run: { ...(node.run ?? { status: "idle" }), ...patch },
        updatedAt: Date.now(),
    };
}

/** 运行态的展示换算结果（RunChrome 只吃这个） */
export type RunPhase = "idle" | "running" | "done" | "failed";

export type RunView = {
    phase: RunPhase;
    /** 卡头徽标/状态行文案（标的同款口径） */
    badge: string;
    tone: "muted" | "warn" | "ok" | "danger";
    /** 识别任务 id（重试/续轮询用） */
    taskId: string;
    done: number;
    total: number;
    error: string;
    startedAt: number;
};

/**
 * run → 画面。状态值直通不换算，但**展示分类**只在这里做一次：
 *   pending/running → running（蒙层+计时；标的把 pending 也画成排队中）
 *   done/ready → done；error/failed/cancelled → failed；其余（idle/无）→ idle
 */
export function runViewOf(node: NodeModel): RunView {
    const run = node.run ?? { status: "idle" };
    const status = String(run.status || "idle");
    const phase: RunPhase =
        status === "pending" || status === "running"
            ? "running"
            : status === "done" || status === "ready"
              ? "done"
              : status === "error" || status === "failed" || status === "cancelled"
                ? "failed"
                : "idle";
    const done = Number(run.done) || 0;
    const total = Number(run.total) || 0;
    const badge =
        phase === "running"
            ? total > 1
                ? `提取中 ${done}/${total}`
                : "提取中…"
            : phase === "done"
              ? "就绪"
              : phase === "failed"
                ? status === "cancelled"
                    ? "已取消"
                    : "失败"
                : "";
    return {
        phase,
        badge,
        tone: phase === "running" ? "warn" : phase === "done" ? "ok" : phase === "failed" ? "danger" : "muted",
        taskId: String(run.taskId || ""),
        done,
        total,
        error: String(run.error || ""),
        startedAt: Number(run.startedAt) || 0,
    };
}

/**
 * 是否"忙"（标的 L45414 running/queued 集合的等价判据）：
 * 卡面用它禁用重入操作（重复上传/重复连线触发），不是只灰着。
 */
export function isNodeBusy(node: NodeModel): boolean {
    const status = String(node.run?.status || "");
    return status === "pending" || status === "running" || status === "queued";
}