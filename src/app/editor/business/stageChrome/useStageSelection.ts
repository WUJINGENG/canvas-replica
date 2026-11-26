/**
 * useStageSelection —— 选中集合 / 悬停 / 框选矩形的共享 hook。
 *
 * 钢笔画布的选择档和排版画布共用这一份，不要各写一套 set 运算。
 * 指针策略（拖空白是框选还是平移、框选要不要按 Ctrl）仍由调用方决定，
 * 算完命中 id 再交回这里。排版卡 P2 行为不变：仍是 Ctrl+拖才框选。
 */
import { useCallback, useEffect, useRef, useState } from "react";
import {
    applyBlankClick,
    applyItemClick,
    applyMarquee,
    type StageRect,
} from "./stageSelection";

export type UseStageSelectionOptions = {
    /** 变化时清空选中 / 悬停 / 框选（例如换了一帧、换了一次排样结果） */
    resetKey?: unknown;
};

export function useStageSelection(opts: UseStageSelectionOptions = {}) {
    const [selected, setSelected] = useState<Set<string>>(() => new Set());
    const [hoverId, setHoverId] = useState<string | null>(null);
    const [marquee, setMarquee] = useState<StageRect | null>(null);
    const marqueeRef = useRef<{ x: number; y: number; moved: number } | null>(null);
    const selectedRef = useRef(selected);
    selectedRef.current = selected;

    useEffect(() => {
        setSelected(new Set());
        setHoverId(null);
        setMarquee(null);
        marqueeRef.current = null;
    }, [opts.resetKey]);

    const clear = useCallback(() => {
        setSelected(applyBlankClick());
        setHoverId(null);
        setMarquee(null);
        marqueeRef.current = null;
    }, []);

    const clickItem = useCallback((id: string, additive: boolean, keepIfAlreadySelected = false) => {
        setSelected((prev) => applyItemClick(prev, id, additive, keepIfAlreadySelected));
        setHoverId(null);
    }, []);

    const clickBlank = useCallback(() => {
        setSelected(applyBlankClick());
        setHoverId(null);
    }, []);

    const beginMarquee = useCallback((x: number, y: number) => {
        marqueeRef.current = { x, y, moved: 0 };
        setMarquee({ x0: x, y0: y, x1: x, y1: y });
        setHoverId(null);
    }, []);

    const moveMarquee = useCallback((x: number, y: number) => {
        const start = marqueeRef.current;
        if (!start) return;
        start.moved = Math.max(start.moved, Math.hypot(x - start.x, y - start.y));
        setMarquee({ x0: start.x, y0: start.y, x1: x, y1: y });
    }, []);

    const commitMarquee = useCallback((hitIds: readonly string[], additive = false, threshold = 3) => {
        const start = marqueeRef.current;
        const moved = start?.moved ?? 0;
        marqueeRef.current = null;
        setMarquee(null);
        setSelected((prev) => applyMarquee(prev, hitIds, additive, moved, threshold));
        return moved;
    }, []);

    const cancelMarquee = useCallback(() => {
        marqueeRef.current = null;
        setMarquee(null);
    }, []);

    return {
        selected,
        setSelected,
        selectedRef,
        hoverId,
        setHoverId,
        marquee,
        clear,
        clickItem,
        clickBlank,
        beginMarquee,
        moveMarquee,
        commitMarquee,
        cancelMarquee,
        /** 当前框选已经移了多远（调用方用来区分「点空白」和「真的在框」） */
        marqueeMoved: () => marqueeRef.current?.moved ?? 0,
        /** 框选起点（与松手点一起算命中矩形，避免读到过期的 state） */
        marqueeStart: () => (marqueeRef.current ? { x: marqueeRef.current.x, y: marqueeRef.current.y } : null),
    };
}

export type StageSelection = ReturnType<typeof useStageSelection>;
