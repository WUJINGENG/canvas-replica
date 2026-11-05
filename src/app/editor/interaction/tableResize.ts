/**
 * 列宽/行高拖拽手势（源码 Al 的等价实现）。
 * 关键点：全屏/卡内网格可能被 CSS 缩放，位移需按 "grid 可视宽 / offsetWidth" 折算（源码同一算法）。
 * 手势只负责算数值，写数据交给 tableOps，视图只调用。
 */
export function beginResizeDrag(opts: {
    gridEl: HTMLElement;
    startClient: number;
    /** 位移轴：列宽用 x，行高用 y */
    axis?: "x" | "y";
    startValue: number;
    clamp: (v: number) => number;
    onMove: (value: number) => void;
    onEnd: () => void;
}) {
    const rect = opts.gridEl.getBoundingClientRect();
    const scale = opts.gridEl.offsetWidth ? rect.width / opts.gridEl.offsetWidth : 1;
    const move = (e: PointerEvent) => {
        const client = (opts.axis ?? "x") === "y" ? e.clientY : e.clientX;
        const delta = (client - opts.startClient) / (scale || 1);
        opts.onMove(opts.clamp(opts.startValue + delta));
    };
    const up = () => {
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", up);
        window.removeEventListener("pointercancel", up);
        opts.onEnd();
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
}
