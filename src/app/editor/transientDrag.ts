/**
 * transientDrag.ts —— 拖动会话的**临时（transient）层**：只改 DOM，不改数据
 *
 * ══════════ 来源（标的源码，逐条对位）══════════
 *   标的 `13-画布应用反编译/app-deobfuscated.js`
 *     · `rt`  L41038  `let rt = null`           当前手势会话
 *     · `ig`  L41042  `let ig = []`             transient DOM 元素表
 *     · `wi`  L41041  `let wi = null`           transient 连线状态
 *     · `jP`  L41054-41077                      写 DOM transform（本文件 apply 的等价物）
 *     · `qh`  L41044-41053                      清 transient（本文件 clear 的等价物）
 *     · `EQ`  L35203-35220                      松手一次性提交（本文件 commits 的等价物）
 *
 * ══════════ 为什么必须这样（这是"线跟不上手"的根因）══════════
 *   我们原来的拖动每帧 `setNodes(...)`：
 *     ① 触发整棵 React 树重渲染
 *     ② 连线画在 canvas 上，只能等 `useEffect` 才重绘
 *   结果：卡片动了、线还停在上一帧 —— 视觉上"断一下、反应迟钝"。
 *
 *   标的的做法：拖动期间**完全不碰数据**，只给卡片 DOM 写 `transform`，
 *   松手那一瞬才把最终坐标提交进数据（`EQ`）。于是卡片和线是同一个渲染路径，零延迟。
 *
 * ══════════ 边界（不做的事）══════════
 *   · 不碰 React state（调用方负责"松手时提交"）
 *   · 不碰吸附/参考线计算（那是 useViewportInteraction 的职责，本类只负责"写"）
 *   · 不持久化、不进撤销栈（因为没改数据）
 */

/** 一个要跟着动的卡片 DOM */
export type TransientCard = {
    id: string;
    /** 卡片根元素（[data-card-id]）*/
    element: HTMLElement;
};

/** 松手时要提交的坐标（由调用方写进 nodes）*/
export type CommitItem = { id: string; x: number; y: number };

/**
 * 一次拖动会话的临时状态。
 *
 * 生命周期：
 *   new → collectElements → apply(dx,dy)* → commits() → clear()
 */
export class TransientDrag {
    /** 起点坐标快照（标的 `rt.origin` L64744 那一步建的表）*/
    private origin = new Map<string, { x: number; y: number }>();
    /** 要动的 DOM 元素（标的 `ig`）*/
    private elements: HTMLElement[] = [];
    /** 最近一次位移（标的 `rt.lastDx/lastDy`）*/
    private lastDx = 0;
    private lastDy = 0;
    /** 是否已经 apply 过（决定 clear 时要不要复位）*/
    private applied = false;
    /** 诊断：本次拖动是否已报告过 */
    private probed = false;
    /** 诊断：begin 时的卡片屏幕矩形（用于核对是否真的移动）*/
    private probeRect: DOMRect | null = null;

    /** 会话是否活跃 */
    get active(): boolean {
        return this.origin.size > 0;
    }

    /** 当前位移（连线重绘要用它算移动组的端点）*/
    get delta(): { dx: number; dy: number } {
        return { dx: this.lastDx, dy: this.lastDy };
    }

    /**
     * 开始会话：记下起点 + 收集要动的 DOM。
     *
     * @param cards   本次要移动的卡片（含 id 与起点坐标）
     * @param elementOf 由 id 取 DOM 的函数（舞台内按 [data-card-id] 查）
     */
    begin(cards: readonly { id: string; x: number; y: number }[], elementOf: (id: string) => HTMLElement | null): void {
        this.origin.clear();
        this.elements = [];
        this.lastDx = 0;
        this.lastDy = 0;
        this.applied = false;
        this.probed = false;
        this.probeRect = null;

        let missing = 0;
        for (const c of cards) {
            this.origin.set(c.id, { x: c.x, y: c.y });
            const el = elementOf(c.id);
            if (!el) missing += 1;
            if (el) {
                /* 标的 jP 依赖 will-change 提前提升图层；只在会话期间加，结束后移除 */
                el.style.setProperty("will-change", "transform");
                this.elements.push(el);
                if (!this.probeRect) this.probeRect = el.getBoundingClientRect();
            }
        }
        /*
         * 诊断：卡片元素没找到 → 这次拖动**只有连线在动、卡片不动**，
         * 表现就是"线离开了卡"。不静默失败。
         */
        if (missing) {
            console.warn(
                "[拖动诊断] " + missing + "/" + cards.length + " 张卡没找到 [data-card-id] 元素，卡片不会移动",
            );
        }
    }

    /**
     * 写位移（标的 `jP` L41054-41077）。
     *
     * **只改 DOM**：卡片 transform + 多选外框（若有）。绝不碰数据。
     * 传入的 dx/dy 是**相对起点**的累计位移（不是增量）—— 与标的 `lastDx/lastDy` 同口径。
     */
    apply(dx: number, dy: number): void {
        if (!this.origin.size) return;
        this.lastDx = dx;
        this.lastDy = dy;
        this.applied = true;

        /*
         * ── 诊断探针（只在本次拖动的第一帧报一次）──
         * 目的：确认"DOM transform 写下去之后，卡片在屏幕上**真的移动了**"。
         *   如果 transform 写成功但 rect 没变（或变了但比例不对），
         *   说明父层有别的变换在干扰 —— 那才会导致"线和卡脱离"。
         */
        if (!this.probed && this.elements.length) {
            this.probed = true;
            const rectBefore = this.probeRect;
            const rectNow = this.elements[0].getBoundingClientRect();
            console.warn("[拖动探针] 卡片位移核对", {
                cards: this.origin.size,
                domElements: this.elements.length,
                worldDelta: { dx: Math.round(dx), dy: Math.round(dy) },
                transform: this.elements[0].style.transform || "(空)",
                screenMovedPx: rectBefore
                    ? {
                          x: Math.round(rectNow.left - rectBefore.left),
                          y: Math.round(rectNow.top - rectBefore.top),
                      }
                    : "(无起点快照)",
            });
        }
        /* 标的 L41063：`translate3d(${e}px, ${o}px, 0)` */
        const s = `translate3d(${dx}px, ${dy}px, 0)`;
        for (const el of this.elements) el.style.transform = s;
    }

    /**
     * 松手：算出最终坐标表（标的 `EQ` L35203-35220：`origin + lastDx/lastDy`）。
     *
     * 调用方拿到它之后**一次性**写进 nodes，再调 clear()。
     */
    commits(): CommitItem[] {
        const out: CommitItem[] = [];
        for (const [id, base] of this.origin) {
            out.push({ id, x: base.x + this.lastDx, y: base.y + this.lastDy });
        }
        return out;
    }

    /**
     * 清 transient（标的 `qh` L41044-41053）：移除 transform / will-change。
     *
     * ⚠ 必须在**节点坐标已经更新之后**再调 —— 否则会出现"DOM 复位、数据还没到"的一帧闪烁。
     */
    clear(): void {
        for (const el of this.elements) {
            /* 照标的 qh L41046-41047：用 removeProperty，不是赋空串（标的原文如此）*/
            el.style.removeProperty("transform");
            el.style.removeProperty("will-change");
        }
        this.origin.clear();
        this.elements = [];
        this.lastDx = 0;
        this.lastDy = 0;
        this.applied = false;
    }

    /** 有没有真正位移过（决定要不要提交，避免"点一下没动"也发一次 setNodes）*/
    get moved(): boolean {
        return this.applied && (this.lastDx !== 0 || this.lastDy !== 0);
    }

    /** 本次参与移动的卡片 id（连线分组用：两端都在这集合里的线 = 移动组）*/
    ids(): string[] {
        return [...this.origin.keys()];
    }
}

/* ══════════ 连线分组（标的 `RQ` L35364-35378）══════════ */

/**
 * 把连线分成**静态**与**移动**两组。
 *
 * 标的原文（L35367-35369）：
 *   `if (ids.has(p.connection.from) || ids.has(p.connection.to)) movingConnections.push(p)`
 *
 * 为什么要分：拖动时只有"一端在动"的线需要每帧重画；
 *   两端都不动的线可以预先画好（标的用 `Path2D` 缓存），省掉绝大多数重绘。
 */
export function splitConnections<T extends { from: string; to: string }>(
    connections: readonly T[],
    movingIds: ReadonlySet<string>,
): { staticOnes: T[]; movingOnes: T[] } {
    const staticOnes: T[] = [];
    const movingOnes: T[] = [];
    for (const c of connections) {
        if (movingIds.has(c.from) || movingIds.has(c.to)) movingOnes.push(c);
        else staticOnes.push(c);
    }
    return { staticOnes, movingOnes };
}
