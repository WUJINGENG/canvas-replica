/**
 * 环境层（Environment）—— stage 尺寸与视口。
 *
 * 结构规矩：尺寸来自 DOM 实测（ResizeObserver），视口是"视图变换"的唯一真相，
 * 交互层只读取/写回它，渲染层只消费它，不再由页面组件各持一份。
 */
import { useEffect, useState, type RefObject } from "react";
import { DEMO_VIEWPORT } from "../nodes/demoNodes";
import type { Viewport } from "../viewportMath";

export function useStageEnvironment(stageRef: RefObject<HTMLDivElement | null>) {
    const [size, setSize] = useState({ w: 0, h: 0 });
    const [viewport, setViewport] = useState<Viewport>(DEMO_VIEWPORT);

    useEffect(() => {
        const el = stageRef.current;
        if (!el) return;
        const update = () => setSize({ w: el.clientWidth, h: el.clientHeight });
        update();
        const ro = new ResizeObserver(update);
        ro.observe(el);
        return () => ro.disconnect();
    }, [stageRef]);

    return { size, viewport, setViewport };
}
