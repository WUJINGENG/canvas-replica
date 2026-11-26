/**
 * StageToolbar —— 轮廓全屏画布与排版画布共用的顶栏（GB-18 P1）。
 *
 * 视觉对齐项目已有控件令牌，不新造一套皮肤：
 *   · 工具分段复用 .biz-panel-seg
 *   · 完成按钮复用 .node-label-btn.primary
 *   · 缩放键视觉与原 .layout-stage-tools > button 同一套（高 26 / 圆角 8 / --line / --solid）
 * 快捷键全文放在「？」气泡里，不占顶栏一行。
 *
 * 不持有工具或相机状态：调用方传入当前值和回调。钢笔和排版的相机模型不同，
 * 所以缩放只收 onFit / onZoomIn / onZoomOut，不依赖某一种 Camera 类型。
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { V } from "@/shared/scopes";
import type { StageCamera } from "../layout/stageCamera";

export type StageToolOption = { id: string; label: string; title?: string };

export type StageZoomHandlers = {
    onFit: () => void;
    onZoomIn: () => void;
    onZoomOut: () => void;
};

/** 把排版画布那套 viewBox 相机转成顶栏缩放回调（以视口中心为锚，与原先 StageTools 一致）*/
export function zoomHandlersFromCamera(
    camera: StageCamera,
    zoomAt: (factor: number, at: [number, number]) => void,
    fitView: () => void,
): StageZoomHandlers {
    const center: [number, number] = [camera.x + camera.w / 2, camera.y + camera.h / 2];
    return {
        onFit: fitView,
        onZoomOut: () => zoomAt(1.25, center),
        onZoomIn: () => zoomAt(0.8, center),
    };
}

export type StageToolbarProps = {
    title?: string;
    status?: string;
    tools?: {
        value: string;
        options: readonly StageToolOption[];
        onChange: (id: string) => void;
    };
    /** 分段右侧的附加控件（形状菜单、自动闭合等）*/
    extras?: ReactNode;
    /** 「？」里的完整快捷键说明 */
    shortcuts?: ReactNode;
    zoom?: StageZoomHandlers;
    primary?: { label: string; onClick: () => void };
};

export function StageToolbar({ title, status, tools, extras, shortcuts, zoom, primary }: StageToolbarProps) {
    return (
        <div className="stage-chrome" {...V}>
            {title || status ? (
                <div className="stage-chrome-left" {...V}>
                    {title ? (
                        <strong className="stage-chrome-title" {...V}>
                            {title}
                        </strong>
                    ) : null}
                    {status ? (
                        <small className="stage-chrome-status" {...V}>
                            {status}
                        </small>
                    ) : null}
                </div>
            ) : null}

            <div className="stage-chrome-mid" {...V}>
                {tools ? (
                    <div className="biz-panel-seg" role="group" aria-label="工具" {...V}>
                        {tools.options.map((opt) => (
                            <button
                                key={opt.id}
                                type="button"
                                title={opt.title}
                                className={tools.value === opt.id ? "on" : undefined}
                                onClick={() => tools.onChange(opt.id)}
                                {...V}
                            >
                                <em {...V}>{opt.label}</em>
                            </button>
                        ))}
                    </div>
                ) : null}
                {extras}
            </div>

            <div className="stage-chrome-right" {...V}>
                {shortcuts ? <StageShortcuts>{shortcuts}</StageShortcuts> : null}
                {zoom ? <StageZoomButtons zoom={zoom} /> : null}
                {primary ? (
                    <button type="button" className="node-label-btn primary" onClick={primary.onClick} {...V}>
                        {primary.label}
                    </button>
                ) : null}
            </div>
        </div>
    );
}

/** 适应窗口 / − / ＋，二维和一维、钢笔面板共用这一份，不再手抄 */
export function StageZoomButtons({ zoom }: { zoom: StageZoomHandlers }) {
    return (
        <div className="stage-chrome-zoom" {...V}>
            <button type="button" title="适应窗口" onClick={zoom.onFit} {...V}>
                适应窗口
            </button>
            <button type="button" title="缩小" aria-label="缩小" onClick={zoom.onZoomOut} {...V}>
                −
            </button>
            <button type="button" title="放大" aria-label="放大" onClick={zoom.onZoomIn} {...V}>
                ＋
            </button>
        </div>
    );
}

function StageShortcuts({ children }: { children: ReactNode }) {
    const [open, setOpen] = useState(false);
    const boxRef = useRef<HTMLDivElement | null>(null);
    useEffect(() => {
        if (!open) return;
        const onDoc = (event: PointerEvent) => {
            if (!boxRef.current?.contains(event.target as Node)) setOpen(false);
        };
        const onKey = (event: KeyboardEvent) => {
            if (event.key !== "Escape") return;
            event.preventDefault();
            event.stopPropagation();
            setOpen(false);
        };
        document.addEventListener("pointerdown", onDoc);
        window.addEventListener("keydown", onKey);
        return () => {
            document.removeEventListener("pointerdown", onDoc);
            window.removeEventListener("keydown", onKey);
        };
    }, [open]);
    return (
        <div className="stage-chrome-help" ref={boxRef} {...V}>
            <button
                type="button"
                className="stage-chrome-help-btn"
                title="快捷键"
                aria-label="快捷键"
                aria-expanded={open}
                onClick={() => setOpen((value) => !value)}
                {...V}
            >
                ?
            </button>
            {open ? (
                <div className="stage-chrome-help-pop" role="dialog" {...V}>
                    {children}
                </div>
            ) : null}
        </div>
    );
}
