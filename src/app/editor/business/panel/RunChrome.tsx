/**
 * RunChrome —— 节点运行态的**唯一渲染件**（标的同款动效，用户 2026-11-07 点名要有过程反馈）。
 *
 * 标的（反编译源）怎么画的，这里就怎么画：
 *   · **运行中且还没数据** → 蒙层 + 转圈 + 计时（L71439-71445：`data-generation-started-at`
 *     读 `run.startedAt`，秒数自己跳）—— 用户能看见"在干活、已经干了多久"；
 *   · **失败且没数据** → 错误态：红字原因（`run.error` 后端原话）+「重试」按钮
 *     （L68891 按钮三态：运行/重试/取消运行）；
 *   · **有数据（运行中也算）** → 不挡内容，只在卡头出小徽标 `state-{status}`（L71558）：
 *     "提取中 3/8" / "就绪" / "失败"。
 *
 * 为什么单独一个文件：所有业务卡（核对表 / 图片 / 未来用料表）都要这套反馈，
 * 各写一份必然有一张卡忘记做（用户原话："不然用户以为在干什么"）。
 */
import { useEffect, useState } from "react";

import { V } from "@/shared/scopes";
import type { RunView } from "../run";

/** 运行秒数（读 run.startedAt；运行中每秒跳一次） */
export function useRunSeconds(view: RunView): number {
    const [sec, setSec] = useState(0);
    useEffect(() => {
        if (view.phase !== "running" || !view.startedAt) {
            setSec(0);
            return;
        }
        const tick = () => setSec(Math.max(0, Math.floor((Date.now() - view.startedAt) / 1000)));
        tick();
        const id = window.setInterval(tick, 1000);
        return () => window.clearInterval(id);
    }, [view.phase, view.startedAt]);
    return sec;
}

/** 卡头徽标（有内容时用；不占布局、不挡拖动） */
export function RunBadge({ view }: { view: RunView }) {
    const sec = useRunSeconds(view);
    if (view.phase === "idle") return null;
    const tone =
        view.tone === "warn" ? "var(--status-warn)" : view.tone === "ok" ? "var(--status-ok)" : view.tone === "danger" ? "var(--status-danger)" : "inherit";
    const text =
        view.phase === "running"
            ? `${view.badge}${sec ? ` · ${sec}s` : ""}`
            : view.phase === "failed"
              ? view.badge
              : view.badge;
    return (
        <small className={`run-badge state-${view.phase}`} style={{ color: tone }} title={view.error || text} {...V}>
            <span className="run-badge-dot" style={{ background: tone }} {...V} />
            {text}
        </small>
    );
}

/**
 * 蒙层（运行中 / 失败且无内容时铺满卡内区）。
 * @param onRetry 失败时的重试动作（= 删线重连语义的按钮化：重跑这张图）
 */
export function RunOverlay({ view, onRetry }: { view: RunView; onRetry?: () => void }) {
    const sec = useRunSeconds(view);
    if (view.phase === "done" || view.phase === "idle") return null;

    if (view.phase === "failed") {
        return (
            <div className="run-overlay run-overlay-failed" {...V}>
                <p style={{ color: "var(--status-danger)" }} {...V}>
                    {view.error || "失败"}
                </p>
                {onRetry ? (
                    <button
                        type="button"
                        className="run-retry"
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                            e.stopPropagation();
                            onRetry();
                        }}
                        {...V}
                    >
                        <em {...V}>重试</em>
                    </button>
                ) : null}
            </div>
        );
    }

    // 运行中：转圈 + 已运行秒数（标的 data-generation-started-at 同款）
    const ring = (
        <div
            className="run-spinner"
            style={{ borderColor: "var(--canvas-node-stroke, #ddd)", borderTopColor: "var(--status-warn)" }}
            {...V}
        />
    );
    return (
        <div className="run-overlay run-overlay-running" {...V}>
            {ring}
            <p {...V}>
                {view.total > 1 ? `${view.badge}${sec ? ` · ${sec}s` : ""}` : `提取中…${sec ? ` 已 ${sec}s` : ""}`}
            </p>
        </div>
    );
}