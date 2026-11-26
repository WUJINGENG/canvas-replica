/**
 * StageToolbar —— 轮廓全屏、排版图、一维木料共用的画布底栏（GB-18 P4）。
 *
 * 工具条只在这一处排版：外壳把画布置上、底栏置下，并和短提示并成一条，
 * 调用方不要再单独写顶栏或底栏提示。
 *
 *   左：工具分段（选择 / 绘制 / 编辑锚点）+ 形状 / 自动闭合等附加控件
 *   中：标题、短状态、一行提示（超出省略）
 *   右：「？」、适应窗口 / − / ＋、完成
 *
 * 控件高度对齐 .biz-panel-seg（25 / 圆角 7），不新造颜色令牌。
 * 「？」气泡从底栏向上打开。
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

/** 把排版画布那套 viewBox 相机转成底栏缩放回调（以视口中心为锚，与原先 StageTools 一致）*/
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
    /** 底栏中间的一行短提示；确认条等需要换行的内容走 banner */
    hint?: ReactNode;
    /** 需要占满中间、不可省略的条（例如确认删除） */
    banner?: ReactNode;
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
    /** 画布本体；由本组件排在底栏之上 */
    children?: ReactNode;
    className?: string;
};

export function StageToolbar({
    title,
    status,
    hint,
    banner,
    tools,
    extras,
    shortcuts,
    zoom,
    primary,
    children,
    className,
}: StageToolbarProps) {
    return (
        <div className={["stage-shell", className].filter(Boolean).join(" ")} {...V}>
            {children != null ? (
                <div className="stage-shell-body" {...V}>
                    {children}
                </div>
            ) : null}
            <div className="stage-chrome" {...V}>
                <div className="stage-chrome-left" {...V}>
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

                {banner ? (
                    <div className="stage-chrome-mid is-banner" {...V}>
                        {banner}
                    </div>
                ) : (
                    <div className="stage-chrome-mid" {...V}>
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
                        {hint ? (
                            <span className="stage-chrome-hint" title={typeof hint === "string" ? hint : undefined} {...V}>
                                {hint}
                            </span>
                        ) : null}
                    </div>
                )}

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
