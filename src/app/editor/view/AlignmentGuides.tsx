/**
 * 吸附参考线 —— 源码 L74252–74259：
 *   状态 xs = { x, y }（世界坐标，null 不显示）
 *   vertical:   left = x * viewport.scale + viewport.x
 *   horizontal: top  = y * viewport.scale + viewport.y
 * 渲染在舞台层（屏幕坐标），不随 world 变换。
 *
 * ⚠ 作用域：CSS 三条规则都带 `[data-v-11564ed9]`，元素必须带 `{...V}`，
 *   否则规则不生效 → 元素存在但宽高 0、完全看不见（曾因此假通过一次）。
 *
 * ══════════ 2026-11-11 重构：状态搬进本组件 ══════════
 * 原来 `guide` 是 EditorStage 的 state —— 参考线一变，**整个舞台（所有卡片）重渲染**。
 * 实测拖动时因此掉到 7~28fps（React 每秒 61 次重渲染）。
 *
 * 标的里 `xs` 只驱动参考线自己的渲染（细粒度响应式），等价做法是：
 *   · 状态留在本组件内
 *   · 外部通过 `handleRef` 拿到 `set()` **命令式**更新
 *   · 于是参考线变化只重渲染这两个 div，不碰卡片树
 */
import { useImperativeHandle, useState, type RefObject } from "react";
import { V } from "@/shared/scopes";

export type GuideState = { x: number | null; y: number | null };

/** 外部拿到的命令式句柄 */
export type GuideHandle = { set: (g: GuideState | null) => void };

export function AlignmentGuides({
    handleRef,
    scale,
    viewportX,
    viewportY,
}: {
    handleRef: RefObject<GuideHandle | null>;
    scale: number;
    viewportX: number;
    viewportY: number;
}) {
    const [guide, setGuide] = useState<GuideState | null>(null);

    /* 把 setter 暴露给外部（EditorStage 在拖动帧里直接调，不触发上层渲染）*/
    useImperativeHandle(handleRef, () => ({ set: setGuide }), []);

    if (!guide) return null;
    return (
        <>
            {guide.x !== null ? (
                <div
                    className="alignment-guide vertical"
                    style={{ left: `${guide.x * scale + viewportX}px` }}
                    aria-hidden="true"
                    {...V}
                />
            ) : null}
            {guide.y !== null ? (
                <div
                    className="alignment-guide horizontal"
                    style={{ top: `${guide.y * scale + viewportY}px` }}
                    aria-hidden="true"
                    {...V}
                />
            ) : null}
        </>
    );
}
