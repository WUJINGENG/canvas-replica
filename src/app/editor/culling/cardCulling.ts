/**
 * 卡片视口裁剪（DXOS 同款）—— "哪些卡挂成 DOM" 的唯一决策者。
 *
 * 【边界】
 *   · 只决定**挂载**，不改变任何模型：选择 / 框选 / 吸附 / 连线 / 组框 / 小地图 / 整理 /
 *     撤销重做 / 复制粘贴 全部继续读完整的 nodes（模型几何），与卡片是否挂载无关。
 *   · 挂载集 = （视口 + 屏幕余量 MARGIN_PX 换算成世界坐标 内相交的卡） ∪ 钉住集。
 *     钉住集由调用方给（选中 / 正在编辑 / 面板打开 / 拖放目标 / 焦点所在 …）。
 *   · 渲染顺序不在这里决定：调用方按原 positionedNodes 顺序过滤，层叠关系不变。
 *
 * 【时序】
 *   · 视口：提交视口（React state）与交互中的临时视口（平移/滚轮每帧）都喂进来；
 *     临时视口只有在"可见区离开已覆盖区（覆盖区内缩半个余量）"时才重算，平时零开销。
 *   · 渐进挂载：新进入的卡按离视口中心由近到远排队，每帧按成本预算挂一批（DXOS 每帧 8）；
 *     离开覆盖区的卡立即卸载。钉住的卡不受预算限制、立即挂载。
 */
import { SpatialGrid, inflateRect, rectContains, rectsIntersect, type IndexedRect, type WorldRect } from "./spatialIndex";

export type CullViewport = { x: number; y: number; scale: number };
export type CullSize = { w: number; h: number };

/** 屏幕像素余量（视口四周各多挂这么宽） */
export const MARGIN_PX = 280;
/**
 * 远景（LOD）阈值：缩放比低于 ENTER 进入远景、高于 EXIT 才退出（滞回，避免在阈值附近来回切）。
 * 远景下未钉住的卡只渲染 NodeLod 占位（无端口 / 无正文），挂载成本按 LOD_COST_FACTOR 折算。
 */
export const LOD_ENTER_SCALE = 0.12;
export const LOD_EXIT_SCALE = 0.16;
/**
 * 远景还要求"屏幕附近的卡足够多"：卡少的画布（适配全览通常 0.1 左右）完整渲染成本很低，
 * 不该退成占位。进入 ≥ ENTER 张、退出 < EXIT 张（同样滞回）。
 */
export const LOD_ENTER_COUNT = 120;
export const LOD_EXIT_COUNT = 80;
export const LOD_COST_FACTOR = 0.25;

/** 远景判定（带滞回）：prev = 上一次是否处于远景 */
export function nextOverview(prev: boolean, scale: number, nearbyCards: number): boolean {
    return prev
        ? scale < LOD_EXIT_SCALE && nearbyCards >= LOD_EXIT_COUNT
        : scale < LOD_ENTER_SCALE && nearbyCards >= LOD_ENTER_COUNT;
}

/** 视口 + 余量内的卡数（世界坐标矩形相交；O(N)，只在已提交视口变化时算一次）*/
export function countNearby(items: readonly CullItem[], vp: CullViewport, size: CullSize): number {
    if (size.w <= 0 || size.h <= 0) return 0;
    const rect = inflateRect(visibleWorldRect(vp, size), MARGIN_PX / (vp.scale || 1));
    let n = 0;
    for (const it of items) if (rectsIntersect(rect, it)) n += 1;
    return n;
}

/** 连线命中层从多少条起按视口裁剪（与停手防闪"≥80 张卡"同一量级） */
export const CONN_CULL_MIN = 80;
/** 每帧挂载预算（成本单位） */
export const MOUNT_BUDGET_PER_FRAME = 16;

export type CullItem = IndexedRect & {
    /** 挂载成本（重卡大一些：图片 / LLM / 表格 / 业务卡） */
    cost: number;
};

/** 屏幕可见区 → 世界矩形（world = (screen − vp.xy) / scale） */
export function visibleWorldRect(vp: CullViewport, size: CullSize): WorldRect {
    const s = vp.scale > 0 && Number.isFinite(vp.scale) ? vp.scale : 1;
    return { x: -vp.x / s, y: -vp.y / s, w: size.w / s, h: size.h / s };
}

type Listener = () => void;

export class CardCullingStore {
    private listeners = new Set<Listener>();
    private mounted: ReadonlySet<string> = new Set();
    private covered: WorldRect | null = null;
    private vp: CullViewport | null = null;
    private size: CullSize = { w: 0, h: 0 };
    private items: readonly CullItem[] = [];
    private byId = new Map<string, CullItem>();
    private grid = new SpatialGrid([]);
    private pinned: ReadonlySet<string> = new Set();
    private overview = false;
    private queue: string[] = [];
    private raf = 0;
    private stampRaf = 0;
        /**
     * LLM 卡的"测量钥匙"：LLM 正文高度是 DOM 实测（onLlmMeasure → measured），它决定连线锚点与组框。
     * 卡片未挂载就量不到，所以钥匙（节点本身 + 上游内容的引用）一变，就临时钉住它挂一帧让它重新报高度，
     * 测完（stamp 与钥匙一致）再放开 —— measured 表与"全部挂载"时保持一致。
     */
    private measureKeys: ReadonlyMap<string, readonly unknown[]> = new Map();
    private stamps = new Map<string, readonly unknown[]>();

    subscribe = (fn: Listener): (() => void) => {
        this.listeners.add(fn);
        return () => this.listeners.delete(fn);
    };

    getSnapshot = (): ReadonlySet<string> => this.mounted;

    setItems(items: readonly CullItem[]): void {
        if (items === this.items) return;
        this.items = items;
        this.byId = new Map(items.map((it) => [it.id, it]));
        this.grid = new SpatialGrid(items);
        this.recompute();
    }

    setSize(size: CullSize): void {
        if (size.w === this.size.w && size.h === this.size.h) return;
        this.size = size;
        this.recompute();
    }

    setPinned(pinned: ReadonlySet<string>): void {
        if (sameSet(pinned, this.pinned)) return;
        this.pinned = pinned;
        this.recompute();
    }

    setMeasureKeys(keys: ReadonlyMap<string, readonly unknown[]>): void {
        if (keys === this.measureKeys) return;
        this.measureKeys = keys;
        for (const id of [...this.stamps.keys()]) if (!keys.has(id)) this.stamps.delete(id);
        this.recompute();
    }

    /**
     * 挂载提交之后调用（CulledCards 的 effect：子组件 LlmNode 的测量 effect 已先执行）。
     * 已挂载的 LLM 卡记下当前钥匙；下一帧（ResizeObserver 也回调过后）解除测量钉住。
     */
    stampMounted(): void {
        /* 远景下卡片只渲染 LOD 占位，LLM 正文不在 → 量不到：不记钥匙，等退出远景、正文挂上后再测 */
        if (this.overview) return;
        let changed = false;
        for (const id of this.mounted) {
            const key = this.measureKeys.get(id);
            if (key && !sameKey(this.stamps.get(id), key)) {
                this.stamps.set(id, key);
                changed = true;
            }
        }
        if (changed && !this.stampRaf) {
            this.stampRaf = requestAnimationFrame(() => {
                this.stampRaf = 0;
                this.recompute();
            });
        }
    }

    /** 远景模式：只影响挂载成本（LOD 占位很轻 → 每帧可挂更多） */
    setOverview(on: boolean): void {
        if (on === this.overview) return;
        this.overview = on;
        this.recompute();
    }

    /** transient=true：交互中的每帧视口（只在越出覆盖区时重算） */
    setViewport(vp: CullViewport, transient = false): void {
        const prev = this.vp;
        this.vp = vp;
        if (prev && prev.x === vp.x && prev.y === vp.y && prev.scale === vp.scale) return;
        if (transient && this.covered && prev && prev.scale === vp.scale) {
            const vis = visibleWorldRect(vp, this.size);
            const slack = MARGIN_PX / 2 / (vp.scale || 1);
            if (rectContains(inflateRect(this.covered, -slack), vis)) return;
        }
        this.recompute();
    }

    /** 强制重算（例如 LLM 测量完成后解除临时钉住） */
    refresh(): void {
        this.recompute();
    }

    /** 卸载时取消挂起的帧回调（不清订阅：StrictMode 下 effect 会重放，store 继续可用） */
    cancelFrames(): void {
        if (this.raf) cancelAnimationFrame(this.raf);
        if (this.stampRaf) cancelAnimationFrame(this.stampRaf);
        this.raf = 0;
        this.stampRaf = 0;
        if (this.queue.length) this.recompute();
    }

    private emit(next: ReadonlySet<string>): void {
        if (sameSet(next, this.mounted)) return;
        this.mounted = next;
        for (const fn of [...this.listeners]) fn();
    }

    private recompute(): void {
        const ids = new Set<string>();
        for (const id of this.pinned) if (this.byId.has(id)) ids.add(id);
        for (const [id, key] of this.measureKeys) if (this.byId.has(id) && !sameKey(this.stamps.get(id), key)) ids.add(id);
        if (!this.vp || this.size.w <= 0 || this.size.h <= 0) {
            /* 尺寸未知（首帧 ResizeObserver 还没回来）：不猜 —— 只挂钉住的卡 */
            this.covered = null;
            this.queue = [];
            this.emit(ids);
            return;
        }
        const vis = visibleWorldRect(this.vp, this.size);
        const covered = inflateRect(vis, MARGIN_PX / (this.vp.scale || 1));
        this.covered = covered;
        const target = this.grid.query(covered);
        /* 已挂且仍在覆盖区内 → 保留 */
        for (const id of this.mounted) if (target.has(id)) ids.add(id);
        /* 新进入的卡 → 按离可见区中心由近到远排队 */
        const cx = vis.x + vis.w / 2;
        const cy = vis.y + vis.h / 2;
        const pending: { id: string; d: number }[] = [];
        for (const id of target) {
            if (ids.has(id)) continue;
            const it = this.byId.get(id);
            if (!it) continue;
            pending.push({ id, d: Math.hypot(it.x + it.w / 2 - cx, it.y + it.h / 2 - cy) });
        }
        pending.sort((a, b) => a.d - b.d || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
        this.queue = pending.map((p) => p.id);
        this.drain(ids);
    }

    /** 按预算从队列挂一批；剩下的下一帧继续 */
    private drain(base: Set<string>): void {
        let budget = MOUNT_BUDGET_PER_FRAME;
        let i = 0;
        while (i < this.queue.length) {
            const it = this.byId.get(this.queue[i]);
            const cost = (it ? it.cost : 1) * (this.overview && !this.pinned.has(this.queue[i]) ? LOD_COST_FACTOR : 1);
            if (cost > budget && base.size > 0 && i > 0) break;
            if (it) base.add(it.id);
            budget -= cost;
            i += 1;
            if (budget <= 0) break;
        }
        this.queue = this.queue.slice(i);
        this.emit(base);
        if (this.queue.length && !this.raf) {
            this.raf = requestAnimationFrame(() => {
                this.raf = 0;
                if (!this.queue.length) return;
                const next = new Set(this.mounted);
                /* 排队期间卡片可能已被删除 / 移出覆盖区：只挂仍然有效的 */
                this.queue = this.queue.filter((id) => this.byId.has(id) && !next.has(id));
                this.drain(next);
            });
        }
    }
}

function sameKey(a: readonly unknown[] | undefined, b: readonly unknown[]): boolean {
    if (!a || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (!Object.is(a[i], b[i])) return false;
    return true;
}

function sameSet(a: ReadonlySet<string>, b: ReadonlySet<string>): boolean {
    if (a === b) return true;
    if (a.size !== b.size) return false;
    for (const x of a) if (!b.has(x)) return false;
    return true;
}
