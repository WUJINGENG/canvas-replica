/**
 * DropPanel.tsx —— 卡片**下方**那块面板的外壳（**全工程唯一实现**）
 *
 * 谁在用：排版卡（内容=排版画布）、BOM 卡（内容=BOM 表格）。
 * 为什么独立：这套"锚点 + 面板 + 放大键 + 展开态遮罩"的结构标的是**一份**，
 *   排版和 BOM 各写一份就会出现两处改、两处漏。
 *
 * 结构（照标的，`entry.js` char 2226660 的 Teleport 逻辑）：
 *   默认态  —— anchor 就地渲染在卡片 DOM 内；`.node-params:not(.expanded)` 靠 CSS `top:100%` 贴卡片下方
 *              位置尺寸由 `panelStyleOf()` 内联给出（同一坐标系，含画布缩放）
 *   展开态  —— createPortal 到 `.stage`；anchor 加 `expanded`（left/top 归零），面板加 `expanded`
 *              同时渲染 `.fullscreen-composer-backdrop`，**点遮罩即还原**
 *   放大键  —— `.np-expand`，同一颗按钮切换开/还原，title 随之变化
 *
 * 显隐：由 `active`（= 卡片被选中）决定，**没选中就完全不渲染**。
 *       ⚠ 不要改用编辑态判据（含缩放门槛 EDITABLE_SCALE_THRESHOLD）→ 缩小画布面板会消失。
 */
import type { ReactNode } from "react";
import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";

import { V } from "@/shared/scopes";
import { panelStyleOf, type PanelStyleOptions } from "./panelStyle";

/**
 * 放大/还原图标 —— 标的 `Vg`（`CanvasApp.js` L1106，图标表 `p.expand`）。
 * ⚠ 之前排版卡用的是**另一个**路径（两箭头交叉成 ✕），与标的不符，已在此统一修正。
 * 形状：四个角朝外的箭头（viewBox 256，fill:currentColor）。
 */
export const EXPAND_ICON =
    '<svg viewBox="0 0 256 256" fill="currentColor"><path d="M216,48V96a8,8,0,0,1-16,0V67.31l-42.34,42.35a8,8,0,0,1-11.32-11.32L188.69,56H160a8,8,0,0,1,0-16h48A8,8,0,0,1,216,48ZM98.34,146.34,56,188.69V160a8,8,0,0,0-16,0v48a8,8,0,0,0,8,8H96a8,8,0,0,0,0-16H67.31l42.35-42.34a8,8,0,0,0-11.32-11.32ZM208,152a8,8,0,0,0-8,8v28.69l-42.34-42.35a8,8,0,0,0-11.32,11.32L188.69,200H160a8,8,0,0,0,0,16h48a8,8,0,0,0,8-8V160A8,8,0,0,0,208,152ZM67.31,56H96a8,8,0,0,0,0-16H48a8,8,0,0,0-8,8V96a8,8,0,0,0,16,0V67.31l42.34,42.35a8,8,0,0,0,11.32-11.32Z"/></svg>';

export type DropPanelProps = {
    /** 卡片是否被选中（false = 整块不渲染）*/
    active: boolean;
    /** 当前是否展开（大图）*/
    expanded: boolean;
    onExpandedChange: (next: boolean) => void;
    /** 展开态的 portal 容器（= `.stage`）；null 时退回就地渲染 */
    stageEl: HTMLElement | null;
    /** 舞台尺寸与画布缩放，交给 panelStyleOf 算位置尺寸 */
    stageW: number;
    stageH: number;
    zoom: number;
    /** 面板附加类名（如 "params-nesting"）*/
    panelClassName?: string;
    /** 尺寸覆盖（默认 720×284 = 标的原值）*/
    metrics?: PanelStyleOptions;
    children: ReactNode;
};

export function DropPanel({
    active,
    expanded,
    onExpandedChange,
    stageEl,
    stageW,
    stageH,
    zoom,
    panelClassName = "",
    metrics,
    children,
}: DropPanelProps) {
    /* 根元素 ref（两个分支共用）；原生监听挂在它上面，见下方 useEffect */
    const rootRef = useRef<HTMLDivElement | null>(null);

    /**
     * ★ 事件边界：**必须用原生监听**，React 的 onPointerDown 拦不住舞台。
     *
     * 【为什么】（已核代码，不是推测）
     *   `useViewportInteraction.ts:540-542` 用原生 addEventListener（无 capture，冒泡阶段）绑定：
     *       el.addEventListener("pointerdown", onPointerDown)
     *   冒泡顺序：面板内元素 → 面板 → … → .stage（原生监听在此触发）→ … → React root（合成事件最后）
     *   ⇒ 面板上的 React `stopPropagation` **晚于**舞台的原生监听，舞台永远抢得到。
     *
     * 【被抢走之后会发生什么】（这就是用户报的三个 bug 的同一根因）
     *   舞台进入拖卡/平移/框选分支并 `e.preventDefault()`（L286 / L264 / L237）
     *   → 浏览器不再派发 click → 遮罩上的 onClick（关闭展开）永远不触发
     *   → 展开态残留 → 再点卡片直接进全屏；同时拖动面板会把整张卡拖走。
     *
     * 【标的的写法】`.node-params` 上 `onPointerdown/onClick/onWheel` 全带 `["stop"]`
     *   （L16527，Vue 编译成**元素级原生监听**）—— 与本处等价。
     *
     * 【比标的多拦了两条】pointermove / pointerup：
     *   我们舞台的 pointermove 里还有端口磁吸刷新（L371-378 applyPortMagnets），
     *   鼠标在面板上移动时不该去改动卡片端口；一并不让它冒泡。
     */
    useEffect(() => {
        const el = rootRef.current;
        if (!el) return;
        const stop = (e: Event) => e.stopPropagation();
        const opts: AddEventListenerOptions = { passive: true };
        /* ⚠ 这里**不能拦 click**（踩过：拦了以后放大键与遮罩都点不动）。
           React 18+ 的事件委托挂在 root 容器，中途 stopPropagation 会把整棵子树的
           React onClick 全部掐断；标的用 Vue 元素级监听才允许拦 click。
           好消息：舞台只绑了 pointerdown/move/up，没有 click 监听，click 放行无害。*/
        el.addEventListener("pointerdown", stop, opts);
        el.addEventListener("pointermove", stop, opts);
        el.addEventListener("pointerup", stop, opts);
        el.addEventListener("wheel", stop, opts);
        return () => {
            el.removeEventListener("pointerdown", stop, opts);
            el.removeEventListener("pointermove", stop, opts);
            el.removeEventListener("pointerup", stop, opts);
            el.removeEventListener("wheel", stop, opts);
        };
        /* 分支切换（expanded 变化）会换根元素，必须重新挂 */
    }, [expanded, active]);

    if (!active) return null;

    const panelCls = panelClassName ? `node-params ${panelClassName}` : "node-params";
    const stop = (e: React.SyntheticEvent) => e.stopPropagation();

    /* ── 展开态：portal 到舞台 + 遮罩（点遮罩 = 还原）── */
    if (expanded && stageEl) {
        return createPortal(
            <div ref={rootRef} className="generation-params-anchor expanded" style={{ left: "0px", top: "0px" }} {...V}>
                <div
                    className="fullscreen-composer-backdrop"
                    onPointerDown={stop}
                    onClick={(e) => {
                        e.stopPropagation();
                        onExpandedChange(false);
                    }}
                    {...V}
                />
                <section
                    className={`${panelCls} expanded`}
                    onPointerDown={stop}
                    onClick={stop}
                    onWheel={stop}
                    {...V}
                >
                    <button
                        type="button"
                        className="np-expand"
                        title="还原参数面板"
                        aria-label="还原参数面板"
                        onClick={() => onExpandedChange(false)}
                        {...V}
                    >
                        <span dangerouslySetInnerHTML={{ __html: EXPAND_ICON }} {...V} />
                    </button>
                    {children}
                </section>
            </div>,
            stageEl,
        );
    }

    /* ── 默认态：就地渲染，贴卡片下方 ── */
    return (
        <div
            ref={rootRef}
            className="generation-params-anchor"
            style={{
                position: "absolute",
                inset: 0,
                zIndex: 1001,
                overflow: "visible",
                pointerEvents: "none",
            }}
            {...V}
        >
            <section
                className={panelCls}
                style={panelStyleOf(stageW || 1632, stageH || 1152, zoom || 1, metrics)}
                onPointerDown={stop}
                onClick={stop}
                onWheel={stop}
                {...V}
            >
                <button
                    type="button"
                    className="np-expand"
                    title="放大参数面板"
                    aria-label="放大参数面板"
                    onClick={() => onExpandedChange(true)}
                    {...V}
                >
                    <span dangerouslySetInnerHTML={{ __html: EXPAND_ICON }} {...V} />
                </button>
                {children}
            </section>
        </div>
    );
}
