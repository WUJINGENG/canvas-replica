/**
 * usePenTool.ts —— 钢笔装配层（层 L10）
 *
 * ★这一层只做三件事，别的都不许做：
 *   ① 持有绘制草稿（React state）
 *   ② 把「图像像素坐标 + 修饰键」翻译成 PenEvent 喂给 reducePen（纯函数，已有 52 条断言）
 *   ③ 状态机说"该落库"时，调 onCommit 交出去
 *
 * ★为什么这里**不写**屏幕→图像像素的换算：
 *   那个换算的唯一实现属于轮廓预览那张 SVG —— 它的 viewBox 就是 `0 0 imageWidth imageHeight`
 *   （ContourPreview.tsx:164），换算走它自己的 `getScreenCTM().inverse()`（同文件 L172-177）。
 *   在装配层再算一遍 = 第二套坐标换算 = 本项目明令禁止的双 owner。
 *   所以本层收到的 `p` **已经是图像像素坐标**，直接进状态机。
 *
 * ★关于 zoom 这个参数：
 *   reducePen 的第三个参数是 zoom，用来把"屏幕恒定的命中半径"换算成当前坐标单位
 *   （源码 L93790 `sw(zoom) = 7 / max(zoom, 0.01)`）。
 *   在图像像素空间里，1 个屏幕像素 = unitPerScreenPx 个图像单位，
 *   所以等价 zoom = 1 / unitPerScreenPx。这里就这么传，不另发明公式。
 */
import { useCallback, useRef, useState } from "react";
import { type Anchor, type Vec2 } from "./geometry";
import { emptyDraft, reducePen, type PenDraft } from "./draft";
import { shouldCloseOnFinish } from "./land";
import {
    type ShapeAnchorType,
    rectFromDrag,
    resolveDragRect,
    shapeAnchors,
    shapeIsClosed,
} from "./shapeAnchors";

/** 落库载荷：状态机结束时交出的东西 */
export type PenCommitResult = {
    /** 图像像素坐标下的锚点（世界=图像像素空间，因为帧的坐标系就是底图像素）*/
    points: Anchor[];
    /** 是否闭合（点首点闭合=true；双击/回车结束=false）*/
    closed: boolean;
};

export type PenToolOptions = {
    /** 落库出口。由调用方（轮廓卡）实现，本层不认识节点/帧/撤销栈 */
    onCommit: (result: PenCommitResult) => void;
};

/** 交给预览层用的控制器 */
export type PenController = {
    draft: PenDraft;
    /** 按下（p 为图像像素坐标）*/
    onDown: (p: Vec2, mods: { shift: boolean; alt: boolean }, unitPerScreenPx: number) => void;
    /** 移动 */
    onMove: (p: Vec2, shift: boolean, unitPerScreenPx: number) => void;
    /** 松开 */
    onUp: (unitPerScreenPx: number) => void;
    /** 双击（源码里是"结束当前路径且不闭合"，L179179-179199）*/
    onDblClick: (unitPerScreenPx: number) => void;
    /** 回车 = 主动结束（与双击同义，但不闭合）*/
    onEnter: () => void;
    /** Esc = 取消整条草稿（L100383）*/
    onEsc: () => void;
    /** 是否正在画（有草稿点）—— 用来决定 Esc 该不该先取消草稿 */
    isDrawing: () => boolean;
    /**
     * 形状模式（S11）：null = 钢笔（点击加锚点）；否则拖拽画形状。
     * 形状也走同一份 draft/渲染/落库 —— 只是"点"换成"拖"。
     */
    shapeType: ShapeAnchorType | null;
    setShapeType: (type: ShapeAnchorType | null) => void;
    /**
     * "自动闭合路径"对勾（默认开）。
     * 开着时用「双击 / 回车」结束路径 → 末点连回首点，形成闭合轮廓。
     * ★源码没有这个开关（三个反编译文件搜 自动闭合/闭合/autoClose 零命中），
     *   按用户要求新增；判定在 land.ts 的 shouldCloseOnFinish（纯函数、有断言）。
     */
    autoClose: boolean;
    setAutoClose: (on: boolean) => void;
};

/** 屏幕像素 → 该坐标空间的等价 zoom（见文件头说明）*/
const zoomOf = (unitPerScreenPx: number) => 1 / Math.max(unitPerScreenPx, 1e-6);

export function usePenTool({ onCommit }: PenToolOptions): PenController {
    const [draft, setDraft] = useState<PenDraft>(emptyDraft);
    /**
     * 用 ref 同步最新草稿。
     * 原因：一次 pointerdown 里可能连续跑两步（比如"点中间点删掉后继续"），
     * 而 setState 是异步的 —— 只读 state 会拿到旧值。
     * 状态机本身仍是纯函数，这里只是装配层的搬运方式。
     */
    const draftRef = useRef(draft);
    draftRef.current = draft;

    const commitRef = useRef(onCommit);
    commitRef.current = onCommit;

    /* ── 形状模式（S11）──
       shapeType 为 null = 钢笔点击模式；否则拖拽画形状。
       三个 ref 是"拖拽过程中的瞬时状态"，不需要触发渲染，所以不放 state。 */
    const [shapeType, setShapeType] = useState<ShapeAnchorType | null>(null);
    const shapeTypeRef = useRef<ShapeAnchorType | null>(null);
    const shapeStartRef = useRef<Vec2 | null>(null);
    const lastPointRef = useRef<Vec2 | null>(null);

    /* "自动闭合路径"对勾（默认开）。用 ref 镜像一份，避免在回调里读到过期值。 */
    const [autoClose, setAutoCloseState] = useState(true);
    const autoCloseRef = useRef(true);

    /** 跑一步状态机，并把 commit 结果转交出去 */
    const step = useCallback((event: Parameters<typeof reducePen>[1], unitPerScreenPx: number) => {
        const out = reducePen(draftRef.current, event, zoomOf(unitPerScreenPx));
        draftRef.current = out.draft;
        setDraft(out.draft);
        if (out.commit) {
            commitRef.current({ points: out.commit.points, closed: out.commit.closed });
        }
        return out;
    }, []);

    /**
     * 结束当前路径（双击 / 回车）—— 必须在 `step` 之后定义（它要用 step）。
     *
     * 两条路：
     *   · 对勾打开且 ≥2 点 → **直接以 closed=true 落库**（末点连回首点）
     *   · 否则交给状态机（状态机的 enter/dblclick 产出 closed=false）
     * 这样"自动闭合"只是装配层的一个分支，不改状态机语义（状态机仍只有"结束"一个动作）。
     */
    const finishPath = useCallback(
        (unitPerScreenPx: number) => {
            const points = draftRef.current.points;
            if (shouldCloseOnFinish(autoCloseRef.current, points.length)) {
                draftRef.current = emptyDraft();
                setDraft(emptyDraft());
                commitRef.current({ points, closed: true });
                return;
            }
            step({ type: "enter" }, unitPerScreenPx);
        },
        [step],
    );

    return {
        draft,

        onDown: (p, mods, unitPerScreenPx) => {
            const shape = shapeTypeRef.current;
            /* ── 形状模式：按下只记起点，创建空形状（拖拽方向由 move 决定）── */
            if (shape) {
                shapeStartRef.current = p;
                lastPointRef.current = p;
                const rect = rectFromDrag(p, p);
                setDraft({ ...emptyDraft(), points: shapeAnchors(shape, rect), closed: shapeIsClosed(shape) });
                return;
            }
            step(
                {
                    type: "down",
                    at: p,
                    shift: mods.shift,
                    alt: mods.alt,
                    /* 用时间戳而不是 Date.now() 传 0：判双击要靠真实间隔 */
                    now: typeof performance !== "undefined" ? performance.now() : Date.now(),
                },
                unitPerScreenPx,
            );
        },

        onMove: (p, shift, unitPerScreenPx) => {
            const shape = shapeTypeRef.current;
            const start = shapeStartRef.current;
            /* ── 形状模式：实时把 draft.points 换成当前形状锚点 →
                   PenOverlay 照常渲染（不新增预览代码）── */
            if (shape && start) {
                lastPointRef.current = p;
                const rect = rectFromDrag(start, p);
                setDraft({ ...emptyDraft(), points: shapeAnchors(shape, rect), closed: shapeIsClosed(shape) });
                return;
            }
            step({ type: "move", at: p, shift }, unitPerScreenPx);
        },

        onUp: (unitPerScreenPx) => {
            const shape = shapeTypeRef.current;
            const start = shapeStartRef.current;
            /* ── 形状模式：松手即落库（含"拖太小按点击处理"的兜底）── */
            if (shape && start) {
                const end = lastPointRef.current ?? start;
                const rect = resolveDragRect(shape, start, end, unitPerScreenPx);
                const anchors = shapeAnchors(shape, rect);
                shapeStartRef.current = null;
                lastPointRef.current = null;
                setDraft(emptyDraft());
                if (anchors.length >= 2) commitRef.current({ points: anchors, closed: shapeIsClosed(shape) });
                return;
            }
            step({ type: "up" }, unitPerScreenPx);
        },

        onDblClick: (unitPerScreenPx) => {
            /* 双击结束路径。★走 finishPath：对勾开着就自动闭合（源码没有这个开关，
               是按用户要求新增的；判定在 land.ts 的 shouldCloseOnFinish）*/
            finishPath(unitPerScreenPx);
        },

        onEnter: () => {
            /* 回车结束路径，同样受"自动闭合路径"对勾控制 */
            finishPath(1);
        },

        onEsc: () => {
            /* 形状拖拽中按 Esc：放弃这一笔（不落库）*/
            if (shapeTypeRef.current && shapeStartRef.current) {
                shapeStartRef.current = null;
                lastPointRef.current = null;
                setDraft(emptyDraft());
                return;
            }
            step({ type: "esc" }, 1);
        },

        isDrawing: () => draftRef.current.points.length > 0,

        shapeType,
        setShapeType: (type) => {
            /* 切模式时把半截草稿清掉，避免"钢笔点了一半再去拖矩形"产生混合路径 */
            shapeStartRef.current = null;
            lastPointRef.current = null;
            shapeTypeRef.current = type;
            setShapeType(type);
            setDraft(emptyDraft());
        },

        autoClose,
        setAutoClose: (on) => {
            autoCloseRef.current = on;
            setAutoCloseState(on);
        },
    };
}
