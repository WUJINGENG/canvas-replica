/**
 * 素材查看器（全屏媒体预览）—— 源码 `.history-viewer`（app-deobfuscated.js L75666–L75860+）。
 *
 * 【源码结构（逐条对应）】
 *   根元素       L75666–L75686 `div.history-viewer[.video-preview]` role="dialog"
 *                aria-label="全屏媒体预览"；onWheel: stop；onClick: bf（self，点背景关）
 *   header       L75687–L75720 `.history-viewer > header`
 *                  div > b(标题) + small(`${mg+1} / ${Nd.length}`)
 *                  nav > [对比切换按钮] + button.history-viewer-download(下载) + button.history-viewer-close(关闭)
 *   上一个       L75721–L75731 `button.history-viewer-nav.previous` title/aria-label「上一个」，onClick `s1(-1)`
 *   媒体区       L75732–L75739 `div.history-viewer-media`（点击 self 关闭）
 *                  image → `img`（zoom 态 `zoomed` / 拖拽态 `dragging`，style 从 `zT()` 来）
 *                  video → `video`
 *   下一个       L75830 之后 `button.history-viewer-nav.next`，onClick `s1(1)`
 *
 * 【状态（源码 ref → 本组件 useState）】
 *   Ql  L40843  当前素材 nodeId
 *   mg  L44050  当前下标 = Nd.findIndex(ref.nodeId === Ql)
 *   Nd  L44044  可浏览列表：Rh==="cards" 时是 I8；否则历史资产里的 image/video
 *   I8  L44020  同一张卡 / 同一分组的媒体（Un 取结果，按 y 再 x 排序，按 nodeId 去重）
 *   bf  L53868  关闭：清 Ql / iu / Hh / qc / kd
 *   s1  L53895  上/下一张：循环取 `Nd[(i + t + len) % len]`
 *   xp  L53911  重置缩放（ou=1、位移 0）—— 本版只用双击复位
 *   N4  L53920  按容器尺寸等比算显示宽高
 *
 * 【入口（源码）】
 *   yf L53764 / VT L53780：双击图卡，且该卡媒体 kind ∈ {image, video} → a1(t)
 *   a1 L53853：`Hh.value = t.id; Rh.value = "cards";` 再取第一张同组媒体设 Ql
 *
 * 【本版边界（如实登记）】
 *   · 不做「输入图对比」（`au`/`Id`/`sp` 对比滑杆，L75740–L75799）—— 依赖输入图列表，属另一功能
 *   · 不做下载按钮的下载实现（`p9` 未定位）；按钮保留但点击仅提示
 *   · 不做缩放拖拽细节（`JT`/`QT`/`O4`），只保留双击复位（源码 `onDblclick: xp`）
 *   · 视频控件沿用浏览器原生（源码 L75828 起的 video 元素）
 */
import { useEffect, useState } from "react";

/** 一条可浏览媒体（源码 I8 的元素形状，只取本版用到的字段） */
export type ViewerItem = {
    nodeId: string;
    url: string;
    kind: "image" | "video";
    title: string;
};

const S = { "data-v-11564ed9": "" } as const;

export function MediaViewer({
    items,
    index,
    onClose,
    onIndexChange,
}: {
    items: ViewerItem[];
    index: number;
    onClose: () => void;
    onIndexChange: (next: number) => void;
}) {
    /** 源码 `ou` L40846：缩放；本版只做双击复位，故仅存状态 */
    const [zoom, setZoom] = useState(1);
    useEffect(() => setZoom(1), [index]);

    const current = items[index];
    /* ★这里不能早退（2026-11-14 修白屏同类地雷）：下面还有 useEffect，
      早退会让它的 hooks 数量随 items 有无变化 → Rendered fewer hooks than expected。
      判空挪到所有 hooks 之后（见下方 return 前）。 */

    /** 源码 `s1(t)` L53895：循环切换 */
    const step = (delta: number) => {
        if (!items.length) return;
        onIndexChange((index + delta + items.length) % items.length);
    };

    /** 源码 `xp()` L53911：重置缩放 */
    const resetZoom = () => setZoom(1);

    /**
     * 查看器内的键盘 —— 源码 `CC` L65579–L65595：
     *   `if (Ql.value) { Escape → bf(); ArrowLeft → s1(-1); ArrowRight → s1(1); }`
     * 注意这段在**输入框判断之前**（L65612 之后才轮到输入框），
     * 所以查看器打开时按键优先被它吃掉。
     */
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.key === "Escape") {
                e.preventDefault();
                onClose();
                return;
            }
            if (e.key === "ArrowLeft") {
                e.preventDefault();
                onIndexChange((index - 1 + items.length) % items.length);
                return;
            }
            if (e.key === "ArrowRight") {
                e.preventDefault();
                onIndexChange((index + 1) % items.length);
            }
        };
        window.addEventListener("keydown", onKey, true);
        return () => window.removeEventListener("keydown", onKey, true);
    }, [index, items.length, onClose, onIndexChange]);

    /*
     * 空数据早退：位置必须在**所有 hooks 之后**（React 硬规则：hooks 数量每次渲染要一致）。
     * 原来它写在 L64（useEffect 之前），items 为空时后面的 useEffect 不执行 → 渲染报错。
     */
    if (!current) return null;

    return (
        <div
            className={["history-viewer", current.kind === "video" ? "video-preview" : ""].filter(Boolean).join(" ")}
            role="dialog"
            aria-modal="true"
            aria-label="全屏媒体预览"
            onPointerDown={(e) => e.stopPropagation()}
            onWheel={(e) => e.stopPropagation()}
            onClick={(e) => {
                // 源码 L75683：onClick: bf，修饰符 self → 只有点背景（元素本身）才关
                if (e.target === e.currentTarget) onClose();
            }}
            {...S}
        >
            <header {...S}>
                <div {...S}>
                    <b {...S}>{current.title}</b>
                    <small {...S}>{`${index + 1} / ${items.length}`}</small>
                </div>
                <nav {...S}>
                    <button type="button" className="history-viewer-download" title="下载" aria-label="下载当前媒体" onClick={(e) => { e.stopPropagation(); }} {...S}>
                        下载
                    </button>
                    <button type="button" className="history-viewer-close" title="关闭" aria-label="关闭预览" onClick={(e) => { e.stopPropagation(); onClose(); }} {...S}>
                        ×
                    </button>
                </nav>
            </header>

            {items.length > 1 ? (
                <button type="button" className="history-viewer-nav previous" title="上一个" aria-label="上一个" onClick={(e) => { e.stopPropagation(); step(-1); }} {...S}>
                    <span {...S}>‹</span>
                </button>
            ) : null}

            <div
                className="history-viewer-media"
                onClick={(e) => {
                    if (e.target === e.currentTarget) onClose();
                }}
                {...S}
            >
                {current.kind === "image" ? (
                    <img
                        src={current.url}
                        alt={current.title}
                        draggable={false}
                        className={zoom > 1 ? "zoomed" : undefined}
                        style={{ transform: `scale(${zoom})` }}
                        onDoubleClick={(e) => {
                            e.stopPropagation();
                            resetZoom();
                        }}
                        {...S}
                    />
                ) : (
                    <video src={current.url} controls autoPlay {...S} />
                )}
            </div>

            {items.length > 1 ? (
                <button type="button" className="history-viewer-nav next" title="下一个" aria-label="下一个" onClick={(e) => { e.stopPropagation(); step(1); }} {...S}>
                    <span {...S}>›</span>
                </button>
            ) : null}
        </div>
    );
}
