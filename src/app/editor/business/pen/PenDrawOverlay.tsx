/**
 * PenDrawOverlay.tsx —— 钢笔全屏绘制面板（层 L9 的容器，用户 2026-11-13 选"方案 B"）
 *
 * 【为什么需要它】
 *   第一版把绘制面直接放在卡片预览里（170px 高，见 contourNode.tsx PREVIEW_HEIGHT_PX），
 *   用户实测反馈："在卡片内操作整个交互体验很差" —— 170px 里描线看不清、控不住。
 *   所以改成：切到钢笔就开一块**全屏画布**，画完落回卡片。
 *
 * 【为什么必须用 createPortal 到 .stage，不能就地渲染】
 *   卡片在 `.camera-layer` 的 transform 里（画布平移/缩放就是改这个 transform）。
 *   浮层若渲染在卡片内部，会被父级 transform 一起缩放/位移 —— 既变形又会错位。
 *   `position: fixed` 也救不了：祖先有 transform 时，fixed 的包含块会变成那个祖先。
 *   本项目已有先例：`DropPanel.tsx:117` 的展开态就是 createPortal 到 `.stage`。
 *
 * 【为什么画布用同一个 ContourPreview】
 *   坐标系、屏幕→图像像素换算（clientToImagePoint）、轮廓渲染都只该有一份。
 *   这里只是把它放进更大的框里（frameHeight 给大值），
 *   **不重写**任何绘制/换算逻辑。
 */
import { createPortal } from "react-dom";
import { useEffect } from "react";
import { V } from "@/shared/scopes";
import { ContourPreview, type ContourPreviewFrame } from "../contour/ContourPreview";
import type { PenController } from "./usePenTool";
import type { ShapeAnchorType } from "./shapeAnchors";

type Props = {
    open: boolean;
    frames: readonly ContourPreviewFrame[];
    activeFrameId: string | null;
    pen: PenController;
    /** 卡片标题上的说明，如"钢笔绘制 · 2 条轮廓"*/
    note?: string;
    onClose: () => void;
    /** Esc / 关闭时先取消草稿再关（由调用方决定顺序，这里只上报）*/
    onCancelDraft: () => void;
};

/** 全屏画布高度：视口高度的 62%（留出上下操作区）*/
const FULL_HEIGHT_VH = 62;

/**
 * 形状模式条上的按钮（顺序＝源码工具条量级：矩形在前，常用的放前面）。
 * 一期只列能用**锚点精确表达**的 6 种；气泡/左右箭头需要弧线，暂不给入口。
 */
const SHAPE_MODE_LABELS: { type: ShapeAnchorType; label: string }[] = [
    { type: "rect", label: "矩形" },
    { type: "ellipse", label: "椭圆" },
    { type: "line", label: "直线" },
    { type: "triangle", label: "三角形" },
    { type: "polygon", label: "五边形" },
    { type: "star", label: "星形" },
];

export function PenDrawOverlay({ open, frames, activeFrameId, pen, note, onClose, onCancelDraft }: Props) {
    /**
     * 键盘：Esc 先取消草稿（若正在画），没有草稿才关面板。
     * ★用 capture 阶段：画布层也可能监听 Esc（恢复导航工具），
     *   这里要先一步拦下来并 stopPropagation，否则用户按 Esc 会"既取消草稿又退工具"。
     *   源项目同样在 capture 阶段处理（board.js L100391）。
     */
    useEffect(() => {
        if (!open) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key === "Escape") {
                e.stopPropagation();
                e.preventDefault();
                if (pen.isDrawing()) {
                    onCancelDraft();
                    return;
                }
                onClose();
                return;
            }
            if (e.key === "Enter" && pen.isDrawing()) {
                e.stopPropagation();
                e.preventDefault();
                pen.onEnter();
            }
        };
        window.addEventListener("keydown", onKey, true);
        return () => window.removeEventListener("keydown", onKey, true);
    }, [open, pen, onCancelDraft, onClose]);

    if (!open) return null;

    /* portal 到 .stage：逃出画布 transform。取不到就退回 body（同样不受 transform 影响）*/
    const host = document.querySelector(".stage") ?? document.body;

    return createPortal(
        <div className="pen-draw-overlay" {...V}>
            <div className="pen-draw-head" {...V}>
                <strong {...V}>钢笔绘制</strong>
                {note ? <small {...V}>{note}</small> : null}
                {/*
                  形状模式条（S11）：形状走**同一份 draft / 渲染 / 落库**，
                  只是把"点击加锚点"换成"拖拽出形状" —— 所以不需要第二套预览或第二套出口。
                  null = 钢笔；否则拖拽画该形状（松手即落库）。
                */}
                <div className="pen-draw-modes" {...V}>
                    <button
                        type="button"
                        className={pen.shapeType === null ? "on" : ""}
                        onClick={() => pen.setShapeType(null)}
                        title="钢笔：点击加锚点，点回起点闭合"
                        {...V}
                    >
                        钢笔
                    </button>
                    {SHAPE_MODE_LABELS.map((m) => (
                        <button
                            key={m.type}
                            type="button"
                            className={pen.shapeType === m.type ? "on" : ""}
                            onClick={() => pen.setShapeType(m.type)}
                            title={`${m.label}：在图上拖出一个${m.label}`}
                            {...V}
                        >
                            {m.label}
                        </button>
                    ))}
                </div>
                <span className="pen-draw-hint" {...V}>
                    {pen.shapeType === null
                        ? "点 = 加锚点 · 点回起点 = 闭合 · 双击/回车 = 结束 · Esc = 取消草稿"
                        : "拖动 = 画形状（松手即完成）· 原地单击 = 用默认尺寸 · Esc = 放弃这一笔"}
                </span>
                <button type="button" className="pen-draw-close" onClick={onClose} {...V}>
                    完成
                </button>
            </div>
            <div className="pen-draw-body" {...V}>
                <ContourPreview
                    frames={frames}
                    activeFrameId={activeFrameId}
                    /* 绘制时不显示"选中哪条轮廓"的高亮，避免干扰正在描的线 */
                    activeId={null}
                    pen={pen}
                    frameHeight={(typeof window !== "undefined" ? window.innerHeight : 800) * (FULL_HEIGHT_VH / 100)}
                />
            </div>
        </div>,
        host,
    );
}
