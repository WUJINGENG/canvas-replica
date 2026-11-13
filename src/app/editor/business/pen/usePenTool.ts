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

    return {
        draft,

        onDown: (p, mods, unitPerScreenPx) => {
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
            step({ type: "move", at: p, shift }, unitPerScreenPx);
        },

        onUp: (unitPerScreenPx) => {
            step({ type: "up" }, unitPerScreenPx);
        },

        onDblClick: (unitPerScreenPx) => {
            /* 预览层给 dblclick 时走这条（源码 L179127 的双击判定已在 down 里做过，
               浏览器原生 dblclick 是第二条路，两条都能结束路径）*/
            step({ type: "dblclick" }, unitPerScreenPx);
        },

        onEnter: () => {
            step({ type: "enter" }, 1);
        },

        onEsc: () => {
            step({ type: "esc" }, 1);
        },

        isDrawing: () => draftRef.current.points.length > 0,
    };
}
