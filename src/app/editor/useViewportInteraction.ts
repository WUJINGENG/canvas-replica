/**
 * 视口交互 —— 滚轮缩放 / 平移 / 框选的**唯一入口**（同一处按手势分派，绝不出现第二个 owner）。
 *
 * 【证据】
 *   滚轮：L65153-65189（数学在 `viewportMath.ts`）
 *   平移：L64576 `if (t.button === 1 || ss.value === "hand" && !s)`；移动 L64916-64926
 *   框选：L64593-64606 起点（`wp()` 舞台局部坐标）→ L64991-64999 移动 → L65094-65112 结束求交
 *   框选矩形 DOM：`<div class="selection-box">`（L74266）
 *
 * 【为什么用原生监听】React 的 wheel 是 passive，源码第一步就 preventDefault，必须 { passive:false }。
 */
import { useEffect, useRef, type RefObject } from "react";
import { flushSync } from "react-dom";
import { TransientDrag } from "./transientDrag";
import { panTo, zoomAtPoint, normalizeWheelDelta, type Viewport, relativeViewport } from "./viewportMath";
import { intersectCards, marqueeFrom, mergeSelection, toWorldRect, type CardBox, type MarqueeRect } from "./marquee";
import { dragDelta, dragMoved, dragOrigin, type DragOrigin } from "./dragMath";
import { applySnap, buildSnapPlan, type SnapPlan } from "./snap";
import { WHEEL_OWNERS, isPointerOwnedTarget } from "./interaction/eventBoundary";
import { applyPortMagnets, resetPortMagnets } from "./interaction/portMagnet";
import { isPlacementTool } from "./placement";
import { makeResizeStart, resizeTo, type Corner, type ResizeNodeGeom, type ResizeStart } from "./resize";
import type { ToolId } from "./CanvasTools";

type PanState = {
    vx: number;
    vy: number;
    scale: number;
    startX: number;
    startY: number;
    pointerScaleX: number;
    pointerScaleY: number;
    /** 这次平移是否真的移动过（>2px）。照标的 e0：没移动 = 单击 → 清空选中 */
    moved: boolean;
    /**
     * 平移中最后一次算出的目标视口。
     *
     * 平移期间**不提交**到 React 状态（照标的：`kg` 在交互中直接 return），
     * 只暂存在这里；松手时提交一次。
     */
    pending: Viewport | null;
};

type MarqueeState = {
    startX: number;
    startY: number;
    additive: boolean;
};

export type ViewportInteractionOptions = {
    /**
     * 当前**所有**卡片的世界矩形（含被折叠组藏起来的成员）。
     * 只用于"拖组带成员"（expandGroups 要靠 groupId 找到藏起来的成员一起移动）。
     */
    cards: () => CardBox[];
    /**
     * ★ 2026-11-24 画面上**看得见**的卡（= 渲染的那些）。框选求交、拖动吸附只认它。
     * 藏起来的成员坐标还在原处，拿全量去求交就会把看不见的卡框进来 / 吸附到看不见的卡上。
     */
    visibleCards: () => CardBox[];
    /** 当前选中 id（additive 合并用） */
    selection: () => string[];
    /** 框选矩形变化（null = 结束/取消） */
    onMarquee: (rect: MarqueeRect | null) => void;
    /** 框选结束后的选中结果 */
    onSelection: (ids: string[]) => void;
    /** 点卡时更新选中（additive = shift/meta/ctrl，源码 L64754-64756） */
    onSelect: (ids: string[]) => void;
    /** 拖卡开始（所有参与拖动的卡片 id，源码 origin 是选中集合的起点表） */
    onDragStart: (ids: string[]) => void;
    /** 拖卡中（世界位移，相对按下位置） */
    /**
     * 拖动移动。
     *
     * ★ 2026-11-11 改成**两种来源**：
     *   · 拖动过程中不再调用它（那时只写 DOM）；改为调 `onDragTransient`
     *   · 松手时调用一次，并给出 `items`（最终坐标）—— 这是唯一的写入时机
     *
     * 保留 dx/dy 是为了兼容：没有 items 的调用方仍按 dx/dy 平移（老路径）。
     */
    onDragMove: (ids: string[], dx: number, dy: number, items?: { id: string; x: number; y: number }[]) => void;

    /**
     * 拖动过程中的**临时位移**（不进数据）。
     * 用途：连线重绘要知道"卡片现在被临时挪到哪了"。
     */
    onDragTransient?: (ids: string[], dx: number, dy: number) => void;
    /**
     * 源码 L64839 `duplicateOnDrag: t.altKey` + L64938 `if (rt.moved && rt.duplicateOnDrag && !rt.duplicated)`：
     * 按住 Alt 拖动 = 拖动过程中原地复制一份，只拖副本。第一次真正移动时调一次。
     */
    onDuplicateOnDrag?: () => void;
    /** 拖卡结束（第二阶段：提交；moved 表示是否真的拖动过） */
    onDragEnd: (ids: string[], moved: boolean) => void;
    /** 是否允许拖动卡片（源码 Ai: `if (!je.value) return`，非编辑态只选中不拖） */
    canDragCard?: () => boolean;
    /**
     * 源码 Ai 的挂载方式是「卡片 article 的 onPointerdown」（L68105），
     * 而 Ai 自己 stopPropagation（L64748）→ stage 的 pointerdown 收不到卡片上的按下。
     * 所以这里把同一个处理器交给视图层，由卡片按下时直接调用。
     */
    exposePointerDown?: (fn: (e: PointerEvent) => void) => void;
    /** 拖动中的吸附参考线（世界坐标；null=无）。源码 xs = {x,y}（L74252） */
    onGuides?: (guide: { x: number | null; y: number | null } | null) => void;
    /** 空格按住 = 临时抓手（源码 bl：ss 计算属性 bl?"hand":工具；预览条件含 !bl） */
    onSpaceHeld: (held: boolean) => void;
    /** Esc（源码：有放置态 → 清 Ui/aa；有面板 → 关面板） */
    onEscape: () => void;
    /** Delete/Backspace（源码：选中非空时 onDelete） */
    /** 源码 CC L65626：Ctrl/Cmd+Z 撤销；Shift 变体为重做（LA / EA L50329/L50344） */
    onUndo: () => void;
    onRedo: () => void;
    /** 源码 sI L56285 / xC L65535：复制 / 粘贴选中卡 */
    onCopy: () => void;
    onPaste: () => void;
    /** 源码 o4 L51375 / KA L51420：Ctrl/Cmd+G 分组；+Shift 解散分组 */
    onGroup: () => void;
    onUngroup: () => void;
    /** 源码 CC L65643 + yC L65207：按 f 全览所有卡片；无卡时回视口原点（UE L65190） */
    onFitView: () => void;
    onDeleteSelection: () => void;
    /** 放置模式：指针离开画布（清预览，源码 OE） */
    onPlacementLeave: () => void;
    /** 放置模式：指针在舞台内移动（舞台局部坐标） */
    onPlacementMove: (p: { x: number; y: number }) => void;
    /**
     * 上层是否也处于"放置模式"（工具栏之外的入口，比如创建菜单选中了业务节点）。
     * 放置闸口（isPlacementTool）只认工具栏那几个工具；菜单选中的业务节点不在其中，
     * 需要一个口子让上层声明"我也在放置" —— 手势层不认识业务概念，只问这个回调。
     */
    placementActive?: () => boolean;
    /** 放置模式：点击落点（舞台局部坐标） */
    onPlacementClick: (p: { x: number; y: number }) => void;
    /** 取节点几何（缩放手势需要 kind / x / y / w / h） */
    /** manual=true 表示按"手动尺寸"取视觉高（等价 a6 之后的 rn(t)=t.h） */
    getNode: (id: string, manual?: boolean) => ResizeNodeGeom | null;
    /** 多选整体缩放：按下（corner 是 nw/ne/sw/se） */
    onMultiResizeStart: (corner: Corner) => void;
    /** 多选整体缩放：移动（世界位移） */
    onMultiResize: (corner: Corner, dx: number, dy: number) => void;
    /** 多选整体缩放：结束 */
    onMultiResizeEnd: () => void;
    /** 缩放开始（等价源码 a6：把卡片切成手动尺寸） */
    onResizeBegin: (id: string) => void;
    /** 缩放中：新的几何 */
    onResize: (id: string, patch: { x: number; y: number; w: number; h: number }) => void;
    /** 缩放结束（提交） */
    onResizeEnd: (id: string) => void;
    /**
     * ★ 2026-11-25 视口交互态（滚轮缩放 / 平移进行中）变化。
     *
     * 照标的 `si !== null`（:45772-45773）：交互中连线画布 DPR 降到 1。
     *   · true  —— 交互**开始**的那一刻调用一次（调用方据此以低 DPR 重画一次）
     *   · false —— 交互**结束、提交视口之前**调用（调用方只清标志，不重画：
     *              紧接着的视口提交会触发一次满 DPR 重画）
     * 不传 = 不降 DPR（行为与改动前一致）。
     */
    onInteracting?: (active: boolean) => void;
    /**
     * ★ 2026-12-14 交互中的**临时视口**（平移每帧 / 滚轮每格；尚未提交到 React state）。
     *   只读通知：调用方据此提前决定要挂载哪些卡（视口裁剪），不得在这里 setState 整个舞台。
     *   不传 = 无副作用（行为与改动前一致）。
     */
    onTransientViewport?: (vp: Viewport) => void;
};

/**
 * 取 `.camera-layer`（标的 ref `eg`，L67868-67871）。
 *
 * 它是承载"两块连线画布 + .viewport-layer > .world（卡片）"的**同一个容器**，
 * 对它写一个 transform，线和卡会作为整体一起变换 —— 这是标的平移"不松动"的根。
 */
function cameraLayerOf(stage: HTMLElement): HTMLElement | null {
    return stage.querySelector<HTMLElement>(".camera-layer");
}

export function useViewportInteraction(
    stageRef: RefObject<HTMLElement | null>,
    viewport: Viewport,
    setViewport: (v: Viewport) => void,
    tool: string,
    options: ViewportInteractionOptions,
): void {
    const vpRef = useRef(viewport);
    vpRef.current = viewport;
    const toolRef = useRef(tool);
    toolRef.current = tool;
    const setRef = useRef(setViewport);
    setRef.current = setViewport;
    /** options 里的回调每次都可能是新函数，用 ref 保证监听只装一次 */
    const optRef = useRef(options);
    optRef.current = options;

    /*
     * ★ 参考线上报的去重状态 —— **必须在 hook 顶层**。
     *
     * 踩过的两个坑：
     *   ① 写成函数体里的 `let guideSent = false`：每次渲染重置 → 去重失效 → 每帧 setState → 掉到 7fps；
     *   ② 写成 effect 里的 `useRef`：**非法 hook 调用**（Invalid hook call），整棵树崩。
     * 所以：hook 顶层 useRef + effect 内使用。
     */
    const guideEmitRef = useRef<{ sent: boolean; x: number | null; y: number | null }>({
        sent: false,
        x: null,
        y: null,
    });

    useEffect(() => {
        const el = stageRef.current;
        if (!el) return;

        let pan: PanState | null = null;
        let marquee: MarqueeState | null = null;
        let drag: { ids: string[]; origin: DragOrigin; plan: SnapPlan | null; duplicateOnDrag: boolean; duplicated: boolean } | null = null;
        /** 端口磁吸的 rAF 句柄（源码 xr L61664） */
        let magnetFrame = 0;
        let resize: { start: ResizeStart } | null = null;
        /** 多选整体缩放：起点世界坐标 + 角 */
        let multi: { corner: Corner; startWorldX: number; startWorldY: number } | null = null;
        let activePointer: number | null = null;

        /*
         * ══ 滚轮缩放 = 交互态，不提交（照标的 onWheel :65153 → yy :45981 → K5 :45747 → J5 :46086）══
         *
         * 标的：每格滚轮只把新视口存进**非响应式**变量 `si`，对 `.camera-layer` 写相对 transform，
         *   加 `viewport-interacting`；停手 120ms（触控板）/ 155ms（鼠标）后 `X8` 才提交视口。
         *   → 缩放期间 Vue 零重渲染、连线不重画，浏览器只做合成层缩放（这就是"丝滑"，也是"略虚"）。
         * 我们原来每格滚轮都 setViewport → 整个 EditorStage（3800 行）+ 所有正文重渲染 = 卡顿主因。
         *
         * wheelVp 就是标的的 `si`：闭包变量，不进 React 状态。
         */
        let wheelVp: Viewport | null = null;
        let wheelTimer = 0;
        /** 标的 J5 的两档防抖（:65187 `J5(c ? 120 : 155)`）*/
        const WHEEL_SETTLE_FINE_MS = 120;
        const WHEEL_SETTLE_MS = 155;

        /**
         * 提交滚轮缩放（标的 X8 :46038 → kg :45989 的顺序）：
         *   ① 清交互标志（painter 不在此刻重画）
         *   ② 移除 viewport-interacting
         *   ③ **同步**提交视口（flushSync）——否则"清 transform"与"新绝对位置生效"之间空一帧 = 闪回
         *   ④ 清 camera-layer 临时 transform（标的 W8 :45744）
         *   视口变化触发 painter 的 layoutEffect → 满 DPR 重画一次 → 清晰。
         * 与平移松手的收尾（下方 endGesture 的 pan 分支）是同一套顺序。
         */
        const commitWheel = () => {
            if (wheelTimer) window.clearTimeout(wheelTimer);
            wheelTimer = 0;
            const v = wheelVp;
            if (!v) return;
            wheelVp = null;
            optRef.current.onInteracting?.(false);
            el.classList.remove("viewport-interacting");
            const cam = cameraLayerOf(el);
            flushSync(() => setRef.current(v));
            cam?.style.removeProperty("transform");
        };

        const onWheel = (e: WheelEvent) => {
            // 源码：这些元素自己 stop wheel（不缩放画布）
            const t = e.target as Element | null;
            if (t && WHEEL_OWNERS.some((sel: string) => t.closest?.(sel))) return;
            e.preventDefault();
            /* 平移进行中不叠加滚轮（两个交互态同时写 camera-layer 会互相覆盖）*/
            if (pan) return;
            const rect = el.getBoundingClientRect();
            const anchor = { x: e.clientX - rect.left, y: e.clientY - rect.top };
            /*
             * 拖卡 / 框选 / 缩放卡片进行中：这些手势每帧用 vpRef（已提交视口）换算世界坐标，
             * 视口不提交就会和画面错位 → 保持改动前的直接提交（行为不变）。
             */
            if (drag || marquee || resize || multi) {
                setRef.current(zoomAtPoint(vpRef.current, anchor, e.deltaY, e.deltaMode, el.clientHeight));
                return;
            }
            /* 连续滚动：以**交互中的视口**为基准累计（标的 Ca() = si || vo.value，:45741）*/
            const base = wheelVp ?? vpRef.current;
            const next = zoomAtPoint(base, anchor, e.deltaY, e.deltaMode, el.clientHeight);
            if (next === base) return; // 非有限 / ≤0：zoomAtPoint 原样返回（标的同样不动）
            const cam = cameraLayerOf(el);
            if (!cam) {
                /* 兜底：找不到 .camera-layer 时退回状态驱动（与平移兜底一致）*/
                setRef.current(next);
                return;
            }
            if (!wheelVp) {
                el.classList.add("viewport-interacting");
                optRef.current.onInteracting?.(true);
            }
            wheelVp = next;
            /* 相对**已提交**视口的增量（标的 K5：LQ(vo.value, t)）*/
            const rel = relativeViewport(vpRef.current, next);
            cam.style.transform = `translate(${rel.x}px, ${rel.y}px) scale(${rel.scale})`;
            optRef.current.onTransientViewport?.(next);
            /* 标的 :65177 判据：像素模式且 |Δ|<40 = 触控板/精细 → 120ms，否则 155ms */
            const fine = e.deltaMode === 0 && Math.abs(normalizeWheelDelta(e.deltaY, e.deltaMode, el.clientHeight)) < 40;
            if (wheelTimer) window.clearTimeout(wheelTimer);
            wheelTimer = window.setTimeout(commitWheel, fine ? WHEEL_SETTLE_FINE_MS : WHEEL_SETTLE_MS);
        };

        /**
         * 手势期间把 pointermove/up 挂到 window（源码不依赖 pointer capture）。
         * 为什么不用 setPointerCapture：捕获会把后续事件（含 dblclick）的目标改成捕获元素，
         * 导致卡片内部的 onDoubleClick 永远收不到 —— 真实鼠标双击因此失效（实测发现）。
         */
        const trackPointer = () => {
            window.addEventListener("pointermove", onPointerMove);
            window.addEventListener("pointerup", endGesture);
            window.addEventListener("pointercancel", endGesture);
        };
        const untrackPointer = () => {
            if (moveRaf) {
                window.cancelAnimationFrame(moveRaf);
                moveRaf = 0;
            }
            pendingMove = null;
            window.removeEventListener("pointermove", onPointerMove);
            window.removeEventListener("pointerup", endGesture);
            window.removeEventListener("pointercancel", endGesture);
        };

        /**
         * ★ transient 拖动会话（2026-11-11，照标的 jP/ig/EQ）
         *
         * 拖动期间**只改 DOM、不改数据**，松手才提交 —— 这是"线跟不上手"的根治。
         * 详见 transientDrag.ts 文件头（对位标的 L41054-41077 / L35203-35220）。
         */
        const transient = new TransientDrag();

        const onPointerDown = (e: PointerEvent) => {
            /*
             * ★ 滚轮缩放还没提交（停手不足 120/155ms）就按下 → 先提交。
             *   否则拖卡/框选/平移会拿**旧的已提交视口**换算世界坐标，而画面已是缩放后的 → 落点错位；
             *   平移还会和残留的 camera-layer transform 叠加。标的同理：任何新手势前 si 已由 X8 收束。
             */
            if (wheelVp) commitWheel();
            // UI 区（工具栏 / 顶栏 / 小地图 / 创建菜单）的点击**不能**被舞台吞掉：
            // 舞台在这里 preventDefault 会让浏览器不再派发 click，按钮的 onClick 就永远不触发。
            const uiTarget = (e.target as Element | null)?.closest?.(
                ".canvas-tools, .topbar, .top-actions, .minimap-cluster, .quick-create-panel, .canvas-panel-backdrop, .stage-hint",
            );
            if (uiTarget) return;
            /**
             * 事件边界（源码语义）：这些元素的 handler 带 stop，舞台 fC 本应收不到。
             * React 合成事件在原生冒泡之后才跑，所以这里必须主动让位，
             * 否则会误启动框选/拖卡，并且 preventDefault 会抑制元素自己的 click。
             */
            /**
             * 事件边界：命中"元素自己拥有指针"的名单 → 让位。
             * ★ 两个来源合成一条路（顺序无关，命中即让位）：
             *   ① 类名名单（POINTER_OWNERS，标的各元素自带 stop 的那些）
             *   ② **控件标签豁免**（input/textarea/select/button/contenteditable，照标的 VT 的写法）
             * 少了 ② 就会出现「卡片里的输入框点不进、打不了字」——
             * 因为下面拖卡分支会无条件 preventDefault，浏览器就不聚焦了。
             * 表格卡（2026-11-07）和轮廓卡（2026-11-08）都栽在这一点上，
             * 所以这次按标的的口径改成**标签级**，以后任何新卡片都不用再登记。
             */
            if (isPointerOwnedTarget(e.target)) return;
            /**
             * 端口：源码由端口自己的 handler（mx/Hf）处理并 stopPropagation。
             * 这里只让位（不 preventDefault、不 stopPropagation），
             * 否则 React 层的端口 handler 收不到事件 —— 舞台原生监听比 React 委托更早跑。
             */
            if ((e.target as Element | null)?.closest?.(".node-port, .table-cell-port")) {
                return;
            }
            // 多选整体缩放手柄（源码 p_，L46879）
            if (e.button === 0) {
                const mh = (e.target as Element | null)?.closest?.(".multi-selection-resize");
                if (mh) {
                    const cm = /resize-(nw|ne|sw|se)/.exec(mh.className || "");
                    if (cm) {
                        e.preventDefault();
                        const rect = el.getBoundingClientRect();
                        multi = {
                            corner: cm[1] as Corner,
                            startWorldX: ((e.clientX - rect.left) - vpRef.current.x) / vpRef.current.scale,
                            startWorldY: ((e.clientY - rect.top) - vpRef.current.y) / vpRef.current.scale,
                        };
                        trackPointer();
                        activePointer = e.pointerId;
                        optRef.current.onMultiResizeStart(multi.corner);
                        return;
                    }
                }
            }
            // 缩放手柄：左键按住手柄开始缩放（源码 f_，L46975）
            if (e.button === 0) {
                const handle = (e.target as Element | null)?.closest?.(".node-resize");
                if (handle) {
                    const cardEl = handle.closest("[data-card-id]");
                    const id = cardEl?.getAttribute("data-card-id");
                    const m = /resize-(nw|ne|sw|se)/.exec(handle.className || "");
                    const node = id ? optRef.current.getNode(id, true) : null;
                    if (id && m && node) {
                        e.preventDefault();
                        const rect = el.getBoundingClientRect();
                        const worldX = ((e.clientX - rect.left) - vpRef.current.x) / vpRef.current.scale;
                        const worldY = ((e.clientY - rect.top) - vpRef.current.y) / vpRef.current.scale;
                        // 先置手动尺寸标志（源码 f_ 里先 cs() 再 a6() 再记起点）
                        optRef.current.onResizeBegin(id);
                        resize = { start: makeResizeStart(id, node, m[1] as Corner, worldX, worldY) };
                        trackPointer();
                        activePointer = e.pointerId;
                        return;
                    }
                }
            }
            // 放置模式：左键点击 = 落点，交给上层创建卡片
            // 闸口 = 工具栏创建类工具 **或** 上层声明的放置模式（菜单选中业务节点时）
            if (e.button === 0 && (isPlacementTool(toolRef.current as ToolId) || optRef.current.placementActive?.())) {
                e.preventDefault();
                const rect = el.getBoundingClientRect();
                optRef.current.onPlacementClick({ x: e.clientX - rect.left, y: e.clientY - rect.top });
                return;
            }
            const isMiddle = e.button === 1;
            const isHandLeft = toolRef.current === "hand" && e.button === 0 && !e.ctrlKey;
            /** 指针是否落在卡片上（源码卡片正文 onPointerdown=Ai 里先 stopPropagation，所以 stage 不会平移） */
            const hitCardEl = (e.target as Element | null)?.closest?.("[data-card-id]");

            if ((isMiddle || isHandLeft) && !(isHandLeft && hitCardEl)) {
                e.preventDefault();
                const rect = el.getBoundingClientRect();
                pan = {
                    vx: vpRef.current.x,
                    vy: vpRef.current.y,
                    scale: vpRef.current.scale,
                    startX: e.clientX,
                    startY: e.clientY,
                    pointerScaleX: rect.width ? el.offsetWidth / rect.width : 1,
                    pointerScaleY: rect.height ? el.offsetHeight / rect.height : 1,
                    moved: false,
                    pending: null,
                };
                trackPointer();
                activePointer = e.pointerId;
                return;
            }

            // 左键落在卡片上 → 拖卡（源码 L64796-64839 的 type:"move"）
            if (e.button === 0) {
                /*
                 * ★ 2026-11-17 **输入控件豁免**（修「便签连文字都输入不了」）。
                 *
                 * 原来这里只要命中 `[data-card-id]` 就无条件 `e.preventDefault()`，
                 * 于是 pointerdown 落在便签的 textarea 上时：
                 *   ① 默认行为被阻止 → **textarea 拿不到焦点**
                 *   ② 同时还启动了拖卡手势
                 * 结果：便签看得见、点得动（能拖），但**一个字都输不进去**（用户实测）。
                 *
                 * 标的的做法：`Ai` 里 `if (e.kind === "sticky" || e.kind === "prompt") preventDefault()`
                 * 看上去与我们相同，但它靠 textarea 自己的 `onPointerdown: stop`（L70577）
                 * 让事件**根本到不了卡片**——所以两者不冲突。
                 * 我们的卡片更靠内层 stop 不够可靠（舞台监听在 el 上），
                 * 所以在这里直接按 target 豁免，语义等价且更稳：
                 *   target 落在 input/textarea/select/contenteditable/role=textbox
                 *   → 既不 preventDefault（让控件正常聚焦），也不启动拖卡。
                 *
                 * 判定复用键盘那份 `isTypingTarget`（同一套标签集合，不写第二份）。
                 */
                if (isTypingTarget(e.target)) return;
                const cardEl = (e.target as Element | null)?.closest?.("[data-card-id]");
                const id = cardEl?.getAttribute("data-card-id");
                if (id) {
                    e.preventDefault();
                    // 源码 L64754-64756：按了修饰键，或该卡不在选中集合 → 改选中；
                    // 否则（已选中且无修饰键）保持多选，用于「多选一起拖」
                    const additive = e.shiftKey || e.metaKey || e.ctrlKey;
                    const current = optRef.current.selection();
                    const effective = additive || !current.includes(id)
                        ? (additive ? [...new Set([...current, id])] : [id])
                        : current;
                    if (effective !== current) optRef.current.onSelect(effective);
                    // 源码 Ai：非编辑态只选中，不进入拖拽
                    if (optRef.current.canDragCard && !optRef.current.canDragCard()) return;
                    trackPointer();
                    activePointer = e.pointerId;
                    const origin = dragOrigin(vpRef.current, el, e.clientX, e.clientY);
                    // 吸附计划：移动集合=被拖的卡，其余卡提供对齐线；阈值 7 屏幕像素（源码 L64828）
                    const all = optRef.current.cards();
                    const idSet = new Set(effective);
                    /*
                     * 源码 Ai L64783–L64795：拖拽集合 = 选中集合 + 被拖分组的所有子卡（递归）+ 子卡所属的分组。
                     *   RE L64679：从分组出发，逐层把 groupChildren 加进 origin（子分组继续入栈）
                     *   L64787：再把「选中卡所属的分组」也加进集合（拖子卡时整个分组一起动）
                     * 补偿：复刻版没有 groupChildren 索引，用 cards() 里的 groupId 反查。
                     */
                    const byGroup = new Map<string, typeof all>();
                    for (const c of all) {
                        const gid = c.groupId;
                        if (!gid) continue;
                        const list = byGroup.get(gid) ?? [];
                        list.push(c);
                        byGroup.set(gid, list);
                    }
                    const expandGroups = (ids: Set<string>) => {
                        const stack = [...ids].filter((id) => { const c = all.find((x) => x.id === id); return c?.kind === "group"; });
                        const seen = new Set<string>();
                        while (stack.length) {
                            const gid = stack.pop()!;
                            if (seen.has(gid)) continue;
                            seen.add(gid);
                            for (const child of byGroup.get(gid) ?? []) {
                                ids.add(child.id);
                                if (child.kind === "group") stack.push(child.id);
                            }
                        }
                    };
                    expandGroups(idSet);
                    /*
                     * ★ 2026-11-21 修一处「扩了却没用」的不一致：
                     *   expandGroups(idSet) 把成员加进来了，但下面
                     *   drag = { ids: effective } / onDragStart(effective) 用的都是**没扩的** effective。
                     *   于是 idSet 只在 moving / transient 里生效，凡走 drag.ids 的路径（连线重绘、
                     *   旧位移路径）都只认组 → 拖组时组内成员到组外的连线不跟随、
                     *   万一 transient 没提交就只剩组动。
                     *   统一成 [...idSet]，与标的 origin 集合口径一致。
                     */
                    /*
                     * ★ 2026-11-17 **修正抄错的地方**（原来这里是：
                     *   `// 源码 L64787：选中卡所属的分组也纳入移动集合（拖子卡带动整组）`
                     *   for (const id of [...idSet]) { if (owner) idSet.add(owner); }
                     *   把"选中卡所属的组"塞进了移动集合）
                     *
                     * 读标的原文才发现那是理解错了：
                     *   标的 L64787-64795 算出的那个集合 `g`，唯一用途是 L64837
                     *   `groupOutputs: ax(g)` —— **只是记录"这些组要同步下游数据"**，
                     *   并不把组放进 `origin`（真正被移动的集合）。
                     *   标的的 origin 只有两处来源：选中的卡（L64774）、
                     *   以及"被选中的组"的成员（L64784 `RE`）。
                     *
                     * 后果（用户实测）：拖一张组内卡片时整组跟着动，
                     *   于是卡片**永远出不了组框**、也**拖不进别的组框** ——
                     *   相对位置不变，命中判定永远命中原来的组。
                     *   而拖入/拖出正是用户要的核心交互。
                     */
                    const moving = all.filter((c) => idSet.has(c.id));
                    /* 吸附基准只取看得见的卡（不会贴到被折叠藏起来的成员上）*/
                    const others = optRef.current.visibleCards().filter((c) => !idSet.has(c.id));
                    const threshold = Math.max(
                        7 * origin.pointerWorldScaleX,
                        7 * origin.pointerWorldScaleY,
                    );
                    const plan = moving.length ? buildSnapPlan(moving, others, threshold) : null;
                    drag = { ids: [...idSet], origin, plan, duplicateOnDrag: e.altKey, duplicated: false };
                    /*
                     * ★ transient 会话开始（照标的 Ai L64744 那一步：收 ig 元素表）
                     * 从这里到松手，卡片位置**只通过 DOM transform 表达**，数据不动。
                     */
                    transient.begin(
                        moving.map((c) => ({ id: c.id, x: c.x, y: c.y })),
                        (id) => el.querySelector<HTMLElement>('.node[data-card-id="' + id + '"]'),
                    );
                    /* ★ 用扩过的集合（选中组 → 含全部成员），否则 dragBase 里只有组 */
                    optRef.current.onDragStart([...idSet]);
                    return;
                }
            }

            if (e.button !== 0) return;

            // 左键落空 → 框选（源码 else 分支：type: "marquee"）
            const rect = el.getBoundingClientRect();
            const local = { x: e.clientX - rect.left, y: e.clientY - rect.top };
            marquee = {
                startX: local.x,
                startY: local.y,
                // 源码 L64599：additive = shiftKey || metaKey || ctrlKey
                additive: e.shiftKey || e.metaKey || e.ctrlKey,
            };
            optRef.current.onMarquee({ x: local.x, y: local.y, w: 0, h: 0 });
            trackPointer();
            activePointer = e.pointerId;
        };

        const runMove = (e: PointerEvent) => {
            /*
             * 源码 F7 L61682 → B7 L61691：**只要鼠标在画布上移动**就刷新端口磁吸，
             * 不需要按下、也不需要拖线。这是"靠近端口 → 端口滑过来并变蓝"的效果来源。
             * 用 rAF 合并（源码同样用 requestAnimationFrame）。
             */
            /* 指针归元素自己（如卡片下方面板 / 排版画布）时不刷新磁吸：同 pointerdown 的让位判据 */
            if (!magnetFrame && !pan && !marquee && !drag && !resize && !multi && !isPointerOwnedTarget(e.target)) {
                const px = e.clientX;
                const py = e.clientY;
                magnetFrame = window.requestAnimationFrame(() => {
                    magnetFrame = 0;
                    applyPortMagnets(el, vpRef.current.scale, px, py);
                });
            }
            // 放置模式：只要没在拖拽/框选/平移，就把舞台局部坐标报给上层（画放置预览）
            if (!pan && !marquee && !drag && (isPlacementTool(toolRef.current as never) || optRef.current.placementActive?.())) {
                const rect = el.getBoundingClientRect();
                optRef.current.onPlacementMove({ x: e.clientX - rect.left, y: e.clientY - rect.top });
            }
            if (activePointer !== e.pointerId) return;
            if (pan) {
                /* 照标的：位移 >2px 才算「移动过」，否则这次手势是单击（松手时清空选中）*/
                const mvx = (e.clientX - pan.startX) * pan.pointerScaleX;
                const mvy = (e.clientY - pan.startY) * pan.pointerScaleY;
                if (Math.abs(mvx) > 2 || Math.abs(mvy) > 2) pan.moved = true;
                // 首次真正移动才加 viewport-interacting：该类的 CSS 会给 .camera-layer 设 pointer-events:none，
                // 若在 pointerdown 就加，会把双击的第二下打到 stage，导致卡片级双击（源码 yf）收不到。
                if (!el.classList.contains("viewport-interacting")) {
                    el.classList.add("viewport-interacting");
                    /* 标的 :45773 `si !== null`：平移中同样降连线 DPR */
                    optRef.current.onInteracting?.(true);
                }

                /*
                 * ★ 照标的 `K5` L45747-45757：平移每帧只写 `.camera-layer` 的**增量** transform。
                 *
                 * 为什么不是 setViewport：
                 *   setViewport 会让 React 重渲染整个舞台（所有卡片），卡片的新位置要等 commit，
                 *   而连线要等 effect 才重画 —— 两套时序，主线程一忙线就落后 = "线滞后/松动"。
                 *
                 * 标的的做法：`.camera-layer` 里同时装着两块连线画布和 `.viewport-layer > .world`（卡片），
                 *   给它一个 `translate + scale` 的增量，线和卡作为**同一层的同一个变换**一起走，
                 *   物理上不可能分离；而且平移中**画布根本不重画**（跟着被拉伸）。
                 */
                const next = panTo(pan, e.clientX, e.clientY);
                pan.pending = next;
                const cam = cameraLayerOf(el);
                if (cam) {
                    const rel = relativeViewport(vpRef.current, next);
                    cam.style.transform = `translate(${rel.x}px, ${rel.y}px) scale(${rel.scale})`;
                    optRef.current.onTransientViewport?.(next);
                } else {
                    /* 兜底：找不到 .camera-layer 时退回原来的状态驱动 */
                    setRef.current(next);
                }
                return;
            }
            if (multi) {
                const rect = el.getBoundingClientRect();
                const worldX = ((e.clientX - rect.left) - vpRef.current.x) / vpRef.current.scale;
                const worldY = ((e.clientY - rect.top) - vpRef.current.y) / vpRef.current.scale;
                optRef.current.onMultiResize(multi.corner, worldX - multi.startWorldX, worldY - multi.startWorldY);
                return;
            }
            if (resize) {
                const rect = el.getBoundingClientRect();
                const worldX = ((e.clientX - rect.left) - vpRef.current.x) / vpRef.current.scale;
                const worldY = ((e.clientY - rect.top) - vpRef.current.y) / vpRef.current.scale;
                const patch = resizeTo(resize.start, worldX - resize.start.startWorldX, worldY - resize.start.startWorldY);
                optRef.current.onResize(resize.start.id, patch);
                return;
            }
            if (drag) {
                el.classList.add("card-dragging");
                const { dx, dy } = dragDelta(drag.origin, e.clientX, e.clientY);
                // 源码 L64938：第一次"真的动了"且按着 Alt → 原地复制一份（之后拖的是副本）
                if (drag.duplicateOnDrag && !drag.duplicated && (Math.abs(dx) > 2 || Math.abs(dy) > 2)) {
                    drag.duplicated = true;
                    optRef.current.onDuplicateOnDrag?.();
                }
                const snapped = drag.plan ? applySnap(drag.plan, dx, dy) : { dx, dy };
                /*
                 * ★ 只写 DOM，不 setNodes（照标的 jP L41054-41077）
                 * 原来这里每帧 setNodes → 整树重渲染 → 连线要等 effect 才重画 → "断一下"。
                 * 现在：卡片 transform 立刻生效；连线由 EditorStage 用 transient.delta 每帧重绘。
                 */
                transient.apply(snapped.dx, snapped.dy);
                optRef.current.onDragTransient?.(drag.ids, snapped.dx, snapped.dy);
                // 参考线：applySnap 已算好对齐线世界坐标（guideX/guideY），这里只上报，不重算
                const gx = "guideX" in snapped ? snapped.guideX : null;
                const gy = "guideY" in snapped ? snapped.guideY : null;
                emitGuides(gx, gy);
                return;
            }
            if (marquee) {
                const rect = el.getBoundingClientRect();
                const local = { x: e.clientX - rect.left, y: e.clientY - rect.top };
                optRef.current.onMarquee(marqueeFrom({ x: marquee.startX, y: marquee.startY }, local));
            }
        };

        /*
         * ★ pointermove 的 rAF 节流 —— 照标的 hC（L64882-64900）。
         *
         * 标的：move 手势下只保留**最新事件**（ep），未排程才排（nr），每帧只跑一次 s0。
         * 于是 s0 里可以直接调 Qm 而不会重复绘制。
         *
         * 我们之前每个 pointermove 都全跑一遍，等于把节流交给了浏览器事件频率。
         * 注意：pan / marquee **不节流**（标的同样直接调 s0）。
         */
        let moveRaf = 0;
        let pendingMove: PointerEvent | null = null;

        /*
         * ★ 参考线上报的**去重** —— 照标的 s0 L64963-64968：
         *     if (xs.value.x !== c.guideX || xs.value.y !== c.guideY) xs.value = { ... }
         *   标的是先比较再赋值；我们原来是**每帧都 setGuide(新对象)**，
         *   等于每帧触发一次 React 重渲染 → 整块画布重排 → 拖动发涩。
         *
         *   注意 sentinel：初始状态"还没上报过"与"上报 null"要区分开。
         */
        const emitGuides = (x: number | null, y: number | null) => {
            const g = guideEmitRef.current;
            if (g.sent && g.x === x && g.y === y) return;
            g.sent = true;
            g.x = x;
            g.y = y;
            optRef.current.onGuides?.({ x, y });
        };

        /** 标的 VP（L41078-41087）：松手前把最后一帧补上，否则会丢最后一帧位移 */
        const flushPendingMove = () => {
            if (moveRaf) {
                window.cancelAnimationFrame(moveRaf);
                moveRaf = 0;
            }
            const ev = pendingMove;
            pendingMove = null;
            if (ev && drag) runMove(ev);
        };


        const onPointerMove = (e: PointerEvent) => {
            if (drag) {
                pendingMove = e;
                if (!moveRaf) {
                    moveRaf = window.requestAnimationFrame(() => {
                        moveRaf = 0;
                        const ev = pendingMove;
                        pendingMove = null;
                        if (ev) runMove(ev);
                    });
                }
                return;
            }
            runMove(e);
        };

        const endGesture = (e: PointerEvent) => {
            if (activePointer !== e.pointerId) return;
            if (multi) {
                optRef.current.onMultiResizeEnd();
                multi = null;
            } else if (resize) {
                optRef.current.onResizeEnd(resize.start.id);
                resize = null;
            } else if (drag) {
                /*
                 * ★ 照标的 Mw L65010-65012：松手时先补跑最后一帧移动
                 *   （`if (t.type === "pointerup" && rt.type === "move") s0(t)`）。
                 *   否则 rAF 里那一帧会被丢掉 → 最终位置差一帧的位移。
                 */
                flushPendingMove();
                const moved = dragMoved(drag.origin, e.clientX, e.clientY);
                /*
                 * ★ 松手才提交（照标的 EQ L35203-35220）
                 *   commits() = origin + 累计位移，一次性写进数据。
                 *   ⚠ 顺序：先提交（数据到）→ 再 clear（DOM 复位），避免中间一帧闪烁。
                 */
                if (transient.moved) {
                    const items = transient.commits();
                    optRef.current.onDragMove(drag.ids, 0, 0, items);
                }
                optRef.current.onDragEnd(drag.ids, moved);
                transient.clear();
                emitGuides(null, null);
                el.classList.remove("card-dragging");
                drag = null;
            } else if (pan) {
                /* 标的原文：[Ze.moved || (Ne.value = [])]
                   抓手态左键单击空白（没拖动）→ 清空选中 → 卡片面板消失；
                   拖动过则只平移，不动选中。中键平移同样按此规则（与标的一致）。*/
                if (!pan.moved) optRef.current.onSelection([]);
                const cam = cameraLayerOf(el);
                const finalVp = pan.pending;
                pan = null;
                /*
                 * ★ 收尾顺序照标的：
                 *   ① `gy` L45917-45924：移除交互类
                 *   ② 提交视口 —— 必须**同步**提交，否则"清掉 transform"和"新绝对位置生效"之间
                 *      会空出一帧，画面闪回旧位置。
                 *   ③ `W8` L45744：清掉 .camera-layer 的临时 transform
                 *   ④ 画布由 painter 的 effect 用新视口重画一次（平移中它没重画过，此刻恢复清晰）
                 */
                el.classList.remove("viewport-interacting");
                if (cam && finalVp) {
                    optRef.current.onInteracting?.(false);
                    flushSync(() => setRef.current(finalVp));
                    cam.style.removeProperty("transform");
                } else if (finalVp) {
                    optRef.current.onInteracting?.(false);
                    setRef.current(finalVp);
                }
            } else if (marquee) {
                const rect = el.getBoundingClientRect();
                const local = { x: e.clientX - rect.left, y: e.clientY - rect.top };
                const screenRect = marqueeFrom({ x: marquee.startX, y: marquee.startY }, local);
                const worldRect = toWorldRect(screenRect, vpRef.current);
                /* 只框看得见的卡；additive 合并的旧选中已在折叠时剪掉了隐藏成员 */
                const ids = intersectCards(optRef.current.visibleCards(), worldRect).map((c) => c.id);
                optRef.current.onSelection(mergeSelection(optRef.current.selection(), ids, marquee.additive));
                optRef.current.onMarquee(null);
                marquee = null;
            }
            activePointer = null;
            untrackPointer();
        };

        /**
         * 键盘也是交互层的一部分 → 与指针同一个 owner（不再允许别处加 key 监听）
         * 源码 L65635 起：输入框内不处理；Space→bl；Esc→取消放置/关面板；Delete→删选中
         */
        const isTypingTarget = (t: EventTarget | null) =>
            !!(t as Element | null)?.closest?.('input, textarea, select, [contenteditable="true"], [role="textbox"]');
        const onKeyDown = (e: KeyboardEvent) => {
            if (isTypingTarget(e.target)) return;
            /**
             * 表格编辑内核容器带 data-canvas-shortcuts-ignore —— 源项目
             * table-editor-view.tsx L161 的原文机制：「原生那套已经不接管这块区域，
             * 表格快捷键由表格自己做」。不认这个属性 = 表格里按 F 触发全览、
             * Delete 删掉整张卡、Esc 关掉全屏、Ctrl+Z 画布与表内双撤销
             * （2026-11-07 用户实测冲突点，逐条对上）。
             */
            if ((e.target as Element | null)?.closest?.("[data-canvas-shortcuts-ignore]")) return;
            if (e.code === "Space") {
                e.preventDefault();
                optRef.current.onSpaceHeld(true);
                return;
            }
            if (e.key === "Escape") {
                optRef.current.onEscape();
                return;
            }
            const mod = e.metaKey || e.ctrlKey;
            const key = e.key.toLowerCase();
            // 源码 CC L65616：Ctrl/Cmd+G 分组；Shift 变体解散分组
            if (mod && key === "g") {
                e.preventDefault();
                if (e.shiftKey) optRef.current.onUngroup();
                else optRef.current.onGroup();
                return;
            }
            // 源码 CC L65626：Ctrl/Cmd+Z 撤销；Shift 变体重做
            if (mod && key === "z") {
                e.preventDefault();
                if (e.shiftKey) optRef.current.onRedo();
                else optRef.current.onUndo();
                return;
            }
            // 源码 CC L65625 + sI/xC：Ctrl/Cmd+C 复制、Ctrl/Cmd+V 粘贴（有选中才拦）
            if (mod && key === "c" && optRef.current.selection().length) {
                e.preventDefault();
                optRef.current.onCopy();
                return;
            }
            if (mod && key === "v") {
                e.preventDefault();
                optRef.current.onPaste();
                return;
            }
            // 源码 CC L65643：按 f / F 全览（不区分修饰键，且 preventDefault）
            if (e.key === "f" || e.key === "F") {
                e.preventDefault();
                /* 全览要基于真实视口，先把未提交的滚轮缩放收束 */
                if (wheelVp) commitWheel();
                optRef.current.onFitView();
                return;
            }
            if ((e.key === "Delete" || e.key === "Backspace") && optRef.current.selection().length) {
                e.preventDefault();
                optRef.current.onDeleteSelection();
            }
        };
        const onKeyUp = (e: KeyboardEvent) => {
            if (e.code === "Space") optRef.current.onSpaceHeld(false);
        };
        window.addEventListener("keydown", onKeyDown);
        window.addEventListener("keyup", onKeyUp);

        el.addEventListener("wheel", onWheel, { passive: false });
        optRef.current.exposePointerDown?.(onPointerDown);
        el.addEventListener("pointerdown", onPointerDown);
        el.addEventListener("pointermove", onPointerMove);
        el.addEventListener("pointerup", endGesture);
        el.addEventListener("pointercancel", endGesture);
        // 指针离开画布：源码 OE()（L65003）清 Ui/aa → 预览消失
        const onLeave = () => optRef.current.onPlacementLeave();
        // 鼠标离开画布 → 磁吸复位（源码 Bb L61666）
        el.addEventListener("pointerleave", () => resetPortMagnets(el));
        el.addEventListener("pointerleave", onLeave);
        return () => {
            /* 卸载时丢弃未提交的滚轮缩放（组件已不在，不再 setState）*/
            if (wheelTimer) window.clearTimeout(wheelTimer);
            wheelVp = null;
            el.removeEventListener("wheel", onWheel);
            el.removeEventListener("pointerdown", onPointerDown);
            el.removeEventListener("pointermove", onPointerMove);
            el.removeEventListener("pointerup", endGesture);
            el.removeEventListener("pointercancel", endGesture);
            el.removeEventListener("pointerleave", onLeave);
            window.removeEventListener("keydown", onKeyDown);
            window.removeEventListener("keyup", onKeyUp);
        };
    }, [stageRef]);
}
