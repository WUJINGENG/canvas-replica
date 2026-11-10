/**
 * useStageMetrics.ts —— 量 `.stage`（画布舞台）的尺寸与元素（**全工程唯一实现**）
 *
 * 谁在用：排版卡、BOM 卡 —— 它们的"下方面板"都要用 `panelStyleOf()` 算尺寸，
 * 而那条算式需要舞台宽高；展开态还需要 `.stage` 元素本身当 portal 容器。
 * 这份测量只该有一份，否则两处各测一次、行为会漂。
 *
 * 为什么要 rAF 轮询：正文（卡片）可能比 `.stage` 更早挂载，
 * 直接 querySelector 会是 null → 面板尺寸算成 0。最多等 300 帧（约 5 秒）。
 * 另监听 window resize 复测（窗口变化后舞台尺寸会变）。
 */
import { useEffect, useState } from "react";

export type StageMetrics = {
    /** `.stage` 元素本身；展开态 portal 的容器 */
    stageEl: HTMLElement | null;
    /** 舞台可视宽 */
    stageW: number;
    /** 舞台可视高 */
    stageH: number;
};

export function useStageMetrics(): StageMetrics {
    const [stageEl, setStageEl] = useState<HTMLElement | null>(null);
    const [stageSize, setStageSize] = useState({ w: 0, h: 0 });

    useEffect(() => {
        let raf = 0;
        let frames = 0;
        let stopped = false;

        const measure = (): boolean => {
            const stage = document.querySelector(".stage") as HTMLElement | null;
            if (!stage) return false;
            setStageEl(stage);
            setStageSize({ w: stage.clientWidth, h: stage.clientHeight });
            return true;
        };

        const boot = () => {
            if (stopped) return;
            if (measure()) return;
            frames += 1;
            if (frames < 300) raf = requestAnimationFrame(boot);
        };

        boot();
        const onResize = () => measure();
        window.addEventListener("resize", onResize);

        return () => {
            stopped = true;
            cancelAnimationFrame(raf);
            window.removeEventListener("resize", onResize);
        };
    }, []);

    return { stageEl, stageW: stageSize.w, stageH: stageSize.h };
}
