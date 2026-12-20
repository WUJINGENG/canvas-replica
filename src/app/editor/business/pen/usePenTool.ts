/**
 * usePenTool.ts —— 钢笔装配层（层 L10）
 *
 * ★这一层只做搬运，规则一律在纯函数里：
 *   ① 持有状态（React state + ref 镜像）
 *   ② 把「图像像素坐标 + 修饰键 + 按键」翻译成 PenEvent 喂给 reducePen（draft.ts，有断言）
 *   ③ 状态机说"新建 / 回写"时，调 onCommit / onPersist 交出去
 *   ④ 形状模式（S11）：拖矩形/椭圆…（shapeAnchors.ts）
 *
 * ★坐标：收到的 p **已经是图像像素坐标**（唯一换算在 ContourPreview.clientToImagePoint）。
 * ★zoom：状态机里所有阈值是屏幕像素；图像像素空间里 1 屏幕像素 = unitPerScreenPx 个单位，
 *   所以等价 zoom = 1 / unitPerScreenPx。
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { type Anchor, type Vec2 } from "./geometry";
import {
    GRID_BASE_STEP_PX,
    NO_MODS,
    emptyDraft,
    gridStepOf,
    keyToPenEvent,
    penCursorKind,
    penHitAt,
    reducePen,
    type PenCursorKind,
    type PenDraft,
    type PenEvent,
    type PenMods,
} from "./draft";
import { hitRadius, pickContourAt } from "./hitTest";
import {
    type ShapeAnchorType,
    rectFromDrag,
    resolveDragRect,
    shapeAnchors,
    shapeIsClosed,
} from "./shapeAnchors";

/** 新建载荷 */
export type PenCommitResult = { points: Anchor[]; closed: boolean };
/** 回写载荷（编辑态改了哪条轮廓）*/
export type PenPersistResult = { targetId: string; points: Anchor[]; closed: boolean; holes?: Anchor[][] };
/**
 * 本帧画面上的一条轮廓（编辑态的候选）。
 * blockReason：commitContour.editBlockReason 的结论；null = 能编辑，否则点到它只提示原因。
 * holes：该轮廓的孔（每条孔一整串锚点）。带孔轮廓现在**可编辑**，孔作为独立子路径进编辑态。
 */
export type PenEditable = { id: string; points: Anchor[]; closed: boolean; blockReason: string | null; holes?: Anchor[][] };

export type PenToolOptions = {
    onCommit: (result: PenCommitResult) => void;
    onPersist: (result: PenPersistResult) => void;
    /** 当前帧画面上的轮廓（含不能编辑的，用来给出原因）*/
    editables: readonly PenEditable[];
    /** 进入编辑态时默认编辑哪条（通常 = 当前选中的那条）*/
    preferredEditId?: string | null;
};

/** 指针修饰键（空格由面板键盘层提供，这里合并进来）*/
export type PointerMods = { shift: boolean; alt: boolean; mod: boolean };

/** 面板工具档。与 draft.mode 分开：选择档不进入状态机，避免改写绘制/编辑的规则。 */
export type PenToolId = "select" | "draw" | "edit";

export type PenController = {
    draft: PenDraft;
    mode: "draw" | "edit";
    setMode: (mode: "draw" | "edit") => void;
    /** 当前面板工具（选择 / 绘制 / 编辑锚点）。从底栏点钢笔进来时仍是绘制。 */
    tool: PenToolId;
    setTool: (tool: PenToolId, opts?: { targetId?: string | null; stayOnBlock?: boolean }) => void;
    cursor: PenCursorKind;
    onDown: (p: Vec2, mods: PointerMods, unitPerScreenPx: number) => void;
    onMove: (p: Vec2, mods: PointerMods, unitPerScreenPx: number) => void;
    onUp: () => void;
    onDblClick: (p: Vec2, unitPerScreenPx: number) => void;
    /** 键盘（面板统一转进来）。返回 true = 钢笔用掉了这个键 */
    onKey: (key: { key: string; shift: boolean; mod: boolean }) => { handled: boolean; idleEsc: boolean };
    /** 修饰键变化（按下/松开 Shift、Alt、Ctrl、空格）——拖动中实时生效 */
    onModsChange: (mods: PenMods) => void;
    /**
     * ★ 2026-12-19 整条删除当前选中/鼠标所在的那个孔（不是删点）。
     *   对外环无效（外环不能这样删）；谁能点这个按钮由 draftRef.hoverHit/selected 自己判，调用方不用先查。
     */
    onDeleteRing: () => void;
    /** 有没有进行中的东西（草稿点 / 编辑态）*/
    isBusy: () => boolean;
    shapeType: ShapeAnchorType | null;
    setShapeType: (type: ShapeAnchorType | null) => void;
    autoClose: boolean;
    setAutoClose: (on: boolean) => void;
    setShapeSizePx: (size: { width: number; height: number } | null) => void;
    /** 当前网格“显示”间距（图像像素，0 = 不显示；按 gridVisible 开关决定，与吸附的按住态解耦）。画网格的一方用它，不自己重算。 */
    gridStep: number;
    /** 网格是否显示（UI 按钮控制，默认关闭）。吸附不受它影响——吸附始终是“按住 Ctrl/⌘ 才生效”。 */
    gridVisible: boolean;
    setGridVisible: (on: boolean) => void;
};

const zoomOf = (unitPerScreenPx: number) => 1 / Math.max(unitPerScreenPx, 1e-6);

export function usePenTool({ onCommit, onPersist, editables, preferredEditId }: PenToolOptions): PenController {
    const [draft, setDraft] = useState<PenDraft>(emptyDraft);
    /* ref 镜像：一次指针事件里可能连跑两步，setState 是异步的 */
    const draftRef = useRef(draft);
    draftRef.current = draft;

    const commitRef = useRef(onCommit);
    commitRef.current = onCommit;
    const persistRef = useRef(onPersist);
    persistRef.current = onPersist;
    const editablesRef = useRef(editables);
    editablesRef.current = editables;
    const preferredRef = useRef(preferredEditId ?? null);
    preferredRef.current = preferredEditId ?? null;

    /** 最近一次的修饰键（键盘层 + 指针层合并）与缩放 */
    const modsRef = useRef<PenMods>(NO_MODS);
    const [mods, setMods] = useState<PenMods>(NO_MODS);
    const zoomRef = useRef(1);
    /** 当前网格吸附间距（图像像素）——与 PenOverlay 画网格线用的是**同一个函数**算出来的同一个数 */
    const gridStepRef = useRef(GRID_BASE_STEP_PX);
    const [gridStep, setGridStep] = useState(GRID_BASE_STEP_PX);
    /** 统一入口：更新 zoomRef 的地方都要跟着重算 gridStep，两者必须同步，不能只改一个 */
    const setZoom = (unitPerScreenPx: number) => {
        zoomRef.current = zoomOf(unitPerScreenPx);
        const next = gridStepOf(zoomRef.current);
        if (gridStepRef.current !== next) {
            gridStepRef.current = next;
            setGridStep(next);
        }
    };
    /**
     * 网格吸附默认关闭，按住 Ctrl/⌘（PenMods.mod）时才临时打开（用户 2026-12-20 反馈：
     * 原来网格吸附常开，画自由曲线时不方便操作）。
     * 按住判定直接读 modsRef（updateMods 维护，键盘/指针修饰键合并后的最新值），
     * 不需要再接一路新的键盘监听——Ctrl 在“命中已放下的锚点/手柄”时另有“临时移动”的含义
     *（见 draft.ts 顶部交互标准），但那只发生在命中点/手柄的分支；这里覆盖的是新建点、
     * 画线、空白处整体拖拽等没命中点的场景，两者分支不重叠，可以安全共用同一个键。
     * 返回 undefined（而不是 0）以复用 gridStepOf 里"不传 = 不吸附"的既有契约。
     */
    const gridSnapActiveGridStep = (): number | undefined => (modsRef.current.mod ? gridStepRef.current : undefined);

    /**
     * 网格“显示”开关（用户 2026-12-20：改成 UI 按钮控制，与“吸附”的快捷键彻底解耦）——
     * 按钮勾上就一直画着网格线，不需要按住任何键；吸附仍然只在按住 Ctrl/⌘ 时才生效
     *（见 gridSnapActiveGridStep）。两者互不影响：可以看着网格画自由线不被吸附，
     * 也可以网格不显示时临时按 Ctrl 吸附一下。
     */
    const [gridVisible, setGridVisibleState] = useState(false);

    const [autoClose, setAutoCloseState] = useState(true);
    const autoCloseRef = useRef(true);

    /* 面板工具：默认绘制（打开面板仍从钢笔进来就画）。不进 draft.mode。 */
    const [tool, setToolState] = useState<PenToolId>("draw");
    const toolRef = useRef<PenToolId>("draw");

    /* 形状模式（S11）的瞬时拖拽状态 */
    const [shapeType, setShapeTypeState] = useState<ShapeAnchorType | null>(null);
    const shapeTypeRef = useRef<ShapeAnchorType | null>(null);
    const shapeSizePxRef = useRef<{ width: number; height: number } | null>(null);
    const shapeStartRef = useRef<Vec2 | null>(null);
    const lastPointRef = useRef<Vec2 | null>(null);

    /** 跑一步状态机，并把落库/回写交出去 */
    const step = useCallback((event: PenEvent) => {
        const out = reducePen(draftRef.current, event, { zoom: zoomRef.current, autoClose: autoCloseRef.current, gridStep: gridSnapActiveGridStep() });
        draftRef.current = out.draft;
        setDraft(out.draft);
        if (out.commit) commitRef.current({ points: out.commit.points, closed: out.commit.closed });
        if (out.persist) persistRef.current(out.persist);
        return out;
    }, []);

    const updateMods = (next: PenMods) => {
        const prev = modsRef.current;
        if (prev.shift === next.shift && prev.alt === next.alt && prev.mod === next.mod && prev.space === next.space) return false;
        modsRef.current = next;
        setMods(next);
        return true;
    };
    const fromPointer = (m: PointerMods): PenMods => ({ ...m, space: modsRef.current.space });

    /* 编辑对象被删掉 / 换帧 / 变得不可编辑（例如被锁定）→ 退出编辑（不对着它回写）*/
    useEffect(() => {
        const d = draftRef.current;
        if (d.mode !== "edit" || !d.targetId) return;
        const t = editables.find((e) => e.id === d.targetId);
        if (!t || t.blockReason) step({ type: "beginEdit", targetId: "", points: [], closed: false });
    }, [editables, step]);

    /** 换编辑对象：能编辑就进；不能编辑停在"空编辑态"并说原因（不猜着改）*/
    const beginEdit = (target: PenEditable) => {
        if (target.blockReason) {
            if (draftRef.current.targetId) step({ type: "beginEdit", targetId: "", points: [], closed: false });
            step({ type: "notice", text: target.blockReason });
            return;
        }
        step({ type: "beginEdit", targetId: target.id, points: target.points, closed: target.closed, holes: target.holes });
    };

    return {
        draft,
        mode: draft.mode,
        cursor: penCursorKind(draft, mods, zoomRef.current),

        tool,
        setTool: (next, opts) => {
            if (next === "select") {
                if (draftRef.current.mode === "edit") step({ type: "exitEdit" });
                else if (draftRef.current.points.length) step({ type: "enter" });
                shapeTypeRef.current = null;
                setShapeTypeState(null);
                toolRef.current = "select";
                setToolState("select");
                return;
            }
            if (next === "draw") {
                if (draftRef.current.mode === "edit") step({ type: "exitEdit" });
                toolRef.current = "draw";
                setToolState("draw");
                return;
            }
            const preferred = opts && "targetId" in opts ? opts.targetId ?? null : preferredRef.current;
            const target = preferred ? editablesRef.current.find((e) => e.id === preferred) : undefined;
            if (opts?.stayOnBlock && target?.blockReason) {
                beginEdit(target);
                return;
            }
            /* 进编辑态：形状模式让位；默认编辑当前选中的那条，没有就等用户点一条 */
            shapeTypeRef.current = null;
            setShapeTypeState(null);
            toolRef.current = "edit";
            setToolState("edit");
            step({ type: "beginEdit", targetId: "", points: [], closed: false });
            if (target) beginEdit(target);
        },

        setMode: (mode) => {
            if (mode === "draw") {
                if (draftRef.current.mode === "edit") step({ type: "exitEdit" });
                toolRef.current = "draw";
                setToolState("draw");
                return;
            }
            if (mode === draftRef.current.mode && toolRef.current === "edit") return;
            shapeTypeRef.current = null;
            setShapeTypeState(null);
            const preferred = preferredRef.current;
            const target = editablesRef.current.find((e) => e.id === preferred);
            toolRef.current = "edit";
            setToolState("edit");
            step({ type: "beginEdit", targetId: "", points: [], closed: false });
            if (target) beginEdit(target);
        },

        onDown: (p, m, unitPerScreenPx) => {
            setZoom(unitPerScreenPx);
            const mm = fromPointer(m);
            updateMods(mm);
            const shape = shapeTypeRef.current;
            if (shape && draftRef.current.mode === "draw") {
                shapeStartRef.current = p;
                lastPointRef.current = p;
                setDraft({ ...emptyDraft(), points: shapeAnchors(shape, rectFromDrag(p, p)), closed: shapeIsClosed(shape) });
                return;
            }
            /* 编辑态点在空白处：若点中了另一条轮廓 → 换它编辑（不能编辑的给原因）*/
            const d = draftRef.current;
            if (d.mode === "edit" && !penHitAt(d, p, zoomRef.current)) {
                const others = editablesRef.current.filter((e) => e.id !== d.targetId);
                const id = pickContourAt(others, p, hitRadius(zoomRef.current));
                const target = id ? others.find((e) => e.id === id) : undefined;
                if (target) {
                    beginEdit(target);
                    return;
                }
            }
            step({ type: "down", at: p, mods: mm, now: typeof performance !== "undefined" ? performance.now() : Date.now() });
        },

        onMove: (p, m, unitPerScreenPx) => {
            setZoom(unitPerScreenPx);
            const mm = fromPointer(m);
            updateMods(mm);
            const shape = shapeTypeRef.current;
            const start = shapeStartRef.current;
            if (shape && start) {
                lastPointRef.current = p;
                setDraft({ ...emptyDraft(), points: shapeAnchors(shape, rectFromDrag(start, p)), closed: shapeIsClosed(shape) });
                return;
            }
            step({ type: "move", at: p, mods: mm });
        },

        onUp: () => {
            const shape = shapeTypeRef.current;
            const start = shapeStartRef.current;
            if (shape && start) {
                const end = lastPointRef.current ?? start;
                const anchors = shapeAnchors(shape, resolveDragRect(shape, start, end, 1 / zoomRef.current, shapeSizePxRef.current));
                shapeStartRef.current = null;
                lastPointRef.current = null;
                draftRef.current = emptyDraft();
                setDraft(emptyDraft());
                if (anchors.length >= 2) commitRef.current({ points: anchors, closed: shapeIsClosed(shape) });
                return;
            }
            step({ type: "up" });
        },

        onDblClick: (p, unitPerScreenPx) => {
            setZoom(unitPerScreenPx);
            if (shapeTypeRef.current && draftRef.current.mode === "draw") return;
            step({ type: "dblclick", at: p });
        },

        onKey: (key) => {
            /* 形状拖到一半按 Esc：放弃这一笔 */
            if (key.key === "Escape" && shapeTypeRef.current && shapeStartRef.current) {
                shapeStartRef.current = null;
                lastPointRef.current = null;
                draftRef.current = emptyDraft();
                setDraft(emptyDraft());
                return { handled: true, idleEsc: false };
            }
            const ev = keyToPenEvent(key, draftRef.current);
            if (!ev) return { handled: false, idleEsc: false };
            const out = step(ev);
            return { handled: true, idleEsc: !!out.idleEsc };
        },

        onModsChange: (next) => {
            if (updateMods(next)) step({ type: "mods", mods: next });
        },

        onDeleteRing: () => {
            step({ type: "deleteRing" });
        },

        isBusy: () => draftRef.current.points.length > 0 || draftRef.current.mode === "edit",

        shapeType,
        setShapeType: (type) => {
            /* 切形状前先把半截钢笔草稿按"结束"收尾（不丢点）；编辑态先退出 */
            if (draftRef.current.mode === "edit") step({ type: "exitEdit" });
            else if (draftRef.current.points.length) step({ type: "enter" });
            shapeStartRef.current = null;
            lastPointRef.current = null;
            shapeTypeRef.current = type;
            setShapeTypeState(type);
            toolRef.current = "draw";
            setToolState("draw");
        },

        autoClose,
        setAutoClose: (on) => {
            autoCloseRef.current = on;
            setAutoCloseState(on);
        },
        setShapeSizePx: (size) => {
            shapeSizePxRef.current = size && size.width > 0 && size.height >= 0 ? size : null;
        },
        /**
         * 当前网格“显示”间距（图像像素，0 = 不显示）。画网格线的一方读这个值。
         * 2026-12-20 起显示由 gridVisible（UI 按钮）单独控制，不再跟吸附是否按住绑在一起——
         * 吸附用的间距走 gridSnapActiveGridStep（按住 Ctrl/⌘ 才生效），两者是两件事：
         * 按钮开着网格可以一直显示着画自由线，不会被强制吸附；按钮关着时临时按 Ctrl 仍能吸附一下，
         * 只是那一刻看不到网格线（这是显示开关本身没开，不是 bug）。
         */
        gridStep: gridVisible ? gridStep : 0,
        gridVisible,
        setGridVisible: setGridVisibleState,
    };
}
