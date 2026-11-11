/**
 * layout/stageCamera.ts —— 画布相机（viewBox）的唯一实现
 *
 * ══════════ 为什么抽出来 ══════════
 *   排版卡下面那块预览区，二维（LayoutStage）和一维（Wood1DStage）必须**同一套观感与手感**：
 *   滚轮平移、Ctrl/⌘/Alt+滚轮以光标为锚点缩放、适应窗口。
 *   各写一份必然漂移（一维当初就没写工具条，两边手感不一样 —— 用户 2026-11-11 指出）。
 *
 * ══════════ 只抽相机，不抽手势 ══════════
 *   LayoutStage 里的选中 / 框选 / 拖零件（gesture/selected/marquee/drag）是二维特有的交互，
 *   一维没有"拖动零件"这回事。那些留在 LayoutStage，本模块只管相机：
 *     · 状态：camera（世界坐标 viewBox）
 *     · 换算：toWorld（屏幕 → 世界，走 CTM，自动吃掉 preserveAspectRatio 的留白）
 *     · 动作：zoomAt（锚点缩放）/ panBy（平移）/ fitView（回到内容全景）
 *     · 输入：滚轮监听（React onWheel 是 passive，preventDefault 会告警 → 用原生监听）
 *
 * ══════════ 手势模型（照标的 Workspace.tsx:233-314）══════════
 *   · 滚轮默认**平移**；Ctrl/⌘/Alt + 滚轮才缩放，且以光标为锚点
 *   · 相机用**世界坐标 viewBox**（不是 transform scale）：缩放=改 w/h，平移=改 x/y
 *
 * ══════════ 复位判据为什么是调用方给的 resetKey ══════════
 *   不能挂 vp 的数值：vp 由内容外接框撑出来，用户一拖零件内容就变宽 → 视角被强制复位、
 *   选中被清空（表现为"一拖就跳回原位"，二维这边踩过）。
 *   所以复位只认**结果身份**（新一次排样落库的时间戳），由调用方传进来。
 */
import { useCallback, useEffect, useRef, useState } from "react";

/** 世界坐标 viewBox（mm）*/
export type StageCamera = { x: number; y: number; w: number; h: number };

export type StageCameraApi = {
    /** 挂到 <svg ref> 上：滚轮监听与 toWorld 都要它 */
    svgRef: React.RefObject<SVGSVGElement | null>;
    camera: StageCamera;
    setCamera: (next: StageCamera | ((prev: StageCamera) => StageCamera)) => void;
    /** 屏幕坐标 → 世界坐标 */
    toWorld: (clientX: number, clientY: number) => [number, number];
    /** 以 at 为锚点缩放（factor < 1 放大）*/
    zoomAt: (factor: number, at: [number, number]) => void;
    /** 世界单位平移 */
    panBy: (dxWorld: number, dyWorld: number) => void;
    /** 适应窗口 = 回到内容全景 */
    fitView: () => void;
};

/**
 * @param vp       内容全景（适应窗口要回到的位置）
 * @param resetKey 变了就复位相机 —— 传"结果身份"（如 result.at），**不要传 vp**（理由见文件头）
 */
export function useStageCamera(vp: StageCamera, resetKey?: number | string): StageCameraApi {
    const svgRef = useRef<SVGSVGElement | null>(null);
    const [camera, setCameraState] = useState<StageCamera>(vp);

    const setCamera = useCallback(
        (next: StageCamera | ((prev: StageCamera) => StageCamera)) => {
            setCameraState((prev) => (typeof next === "function" ? next(prev) : next));
        },
        [],
    );

    /** 内容全景每次渲染都可能是新对象，用 ref 拿最新值，避免复位 effect 每帧触发 */
    const vpRef = useRef(vp);
    vpRef.current = vp;

    /* 只在"新一次结果"时复位视角（不跟内容尺寸走）*/
    useEffect(() => {
        setCameraState(vpRef.current);
    }, [resetKey]);

    /** 屏幕 → 世界：走 CTM，自动吃掉 preserveAspectRatio 的留白（标的同法）*/
    const toWorld = useCallback((clientX: number, clientY: number): [number, number] => {
        const el = svgRef.current;
        const ctm = el?.getScreenCTM();
        if (!el || !ctm) return [0, 0];
        const p = new DOMPoint(clientX, clientY).matrixTransform(ctm.inverse());
        return [p.x, p.y];
    }, []);

    /** 缩放：只改 w/h + 反向平移，保持锚点在世界坐标里不动 */
    const zoomAt = useCallback((factor: number, at: [number, number]) => {
        setCameraState((prev) => {
            const next = { ...prev, w: prev.w * factor, h: prev.h * factor };
            if (!(next.w >= 1) || next.w > 1e8) return prev;
            const fx = (at[0] - prev.x) / prev.w;
            const fy = (at[1] - prev.y) / prev.h;
            next.x = prev.x + fx * prev.w * (1 - factor);
            next.y = prev.y + fy * prev.h * (1 - factor);
            return next;
        });
    }, []);

    const panBy = useCallback((dxWorld: number, dyWorld: number) => {
        setCameraState((prev) => ({ ...prev, x: prev.x - dxWorld, y: prev.y - dyWorld }));
    }, []);

    const fitView = useCallback(() => setCameraState(vpRef.current), []);

    /* 滚轮：默认平移，Ctrl/⌘/Alt + 滚轮缩放（以光标为锚）*/
    useEffect(() => {
        const el = svgRef.current;
        if (!el) return;
        const onWheel = (event: WheelEvent) => {
            event.preventDefault();
            let dx = event.deltaX;
            let dy = event.deltaY;
            if (event.deltaMode === 1) { dx *= 40; dy *= 40; }
            else if (event.deltaMode === 2) { dx *= 800; dy *= 800; }
            const mod = event.metaKey || event.ctrlKey || event.altKey;
            const at = toWorld(event.clientX, event.clientY);
            if (mod) {
                /* 标的系数：raw = min(2.5, 1 + |−0.0057 × (dy+dx)|)；delta>0 缩小 */
                const total = dy + dx;
                const raw = Math.min(2.5, 1 + Math.abs(-0.0057 * total));
                zoomAt(total > 0 ? raw : 1 / raw, at);
                return;
            }
            if (/Win/i.test(navigator.platform) && event.shiftKey) { dx = dy; dy = 0; }
            if (!dx && !dy) return;
            const from = toWorld(0, 0);
            const to = toWorld(dx, dy);
            panBy(to[0] - from[0], to[1] - from[1]);
        };
        el.addEventListener("wheel", onWheel, { passive: false });
        return () => el.removeEventListener("wheel", onWheel);
    }, [toWorld, zoomAt, panBy]);

    return { svgRef, camera, setCamera, toWorld, zoomAt, panBy, fitView };
}
