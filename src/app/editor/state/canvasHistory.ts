/**
 * 撤销 / 重做 —— 源码 `LA` / `EA` + 快照栈 `Fy`/`TA`/`cf`/`Uy`（L50238–L50358）。
 *
 * 【源码语义（逐条照抄，可核对 L50238–L50358）】
 *   cf()  L50238  快照 = 深拷贝 { cards, connections, assetLibrarySources }（Vn = 深拷贝）
 *   Fy()  L50263  立即落一张快照：与上一次 Td 做 JSON 比较，不同才 push 到「撤销栈 pu」，
 *                 同时清空「重做栈 np」，再把 Td 更新为当前
 *   TA()  L50287  拖尾调度：280ms 内的连续改动静默（合并成一次）
 *   LA()  L50329  撤销：Fy() → 弹 pu 顶 → 当前快照压入 np（上限 10）→ Y6(目标快照)
 *   EA()  L50344  重做：Fy() → 弹 np 顶 → 当前快照压入 pu（上限 10）→ Y6(目标快照)
 *   Y6()  L50304  应用快照：cards/connections/assetLibrarySources 覆盖 + 选中集过滤 + 重渲染
 *                 （还会把"快照里有、当前没有"的媒体从回收站恢复 —— 需要后端，本版跳过）
 *   Uy()  L50254  清空两个栈（切画布/关画布时）
 *   栈上限：源码 **10 条**（`if (pu.length > 10) pu.shift()`）；本项目 50（见 LIMIT，用户 D8）
 *
 * 【触发】CC L65626：`(meta||ctrl) && key==="z"` → shift ? EA() : LA()；先 preventDefault
 *   前置：`Z.value === "editor"`（在编辑器）、`je.value`（可编辑）、输入框内不触发（L65612）
 *
 * 【本版边界】
 *   · 只快照 cards（复刻版有 cards 与 connections 两份状态；connections 也一起存）
 *   · 不恢复回收站里的媒体（Y6 前半段），因为没有后端
 *   · 快照含 nodeLabels 文档级标签目录（对标小云雀 transact 全文档快照；
 *     不带的话撤销"新建/改名/删标签"会只回退节点上的 labelRefs、目录不回退）
 */

export type HistorySnapshot = {
    cards: unknown[];
    connections: unknown[];
    /** 文档级标签目录（可缺省 = 只有预设） */
    nodeLabels?: unknown;
};

/** 源码 `Vn` = 深拷贝（structuredClone 等价；这里用它 + JSON 兜底） */
function deepClone<T>(value: T): T {
    try {
        return structuredClone(value);
    } catch {
        return JSON.parse(JSON.stringify(value)) as T;
    }
}

/** 源码 `K6(t)`：快照比较用的字符串 */
function signature(snapshot: HistorySnapshot | null): string {
    return snapshot ? JSON.stringify(snapshot) : "";
}

/**
 * 撤销栈上限。源码是 10（L50279 / L50338 / L50353）；★ GB-16 P6 用户 D8 提到 50 ——
 *   绑定行、排版这类操作一下午能做几十步，10 步误断一次线就回不去了。
 *   快照只含 {cards, connections}（排样中间帧不进栈，见 layout/service），50 份内存可接受。
 */
const LIMIT = 50;

export class CanvasHistory {
    /** 源码 `pu` L41105：撤销栈 */
    private undoStack: HistorySnapshot[] = [];
    /** 源码 `np` L41106：重做栈 */
    private redoStack: HistorySnapshot[] = [];
    /** 源码 `Td`：上一次快照 */
    private last: HistorySnapshot | null = null;
    /** 源码 `Js`：280ms 拖尾定时器 */
    private timer: number | 0 = 0;
    /** 源码 `sg`：应用快照期间禁止再记录 */
    private applying = false;

    /** 源码 cf() L50238 */
    snapshot(state: HistorySnapshot): HistorySnapshot {
        return deepClone({ cards: state.cards, connections: state.connections, nodeLabels: state.nodeLabels });
    }

    /** 源码 Fy() L50263：立即落快照 */
    commit(state: HistorySnapshot): void {
        if (this.timer) {
            window.clearTimeout(this.timer);
            this.timer = 0;
        }
        if (this.applying) return;
        const next = this.snapshot(state);
        if (!this.last) {
            this.last = next;
            return;
        }
        if (signature(next) !== signature(this.last)) {
            this.undoStack.push(this.last);
            if (this.undoStack.length > LIMIT) this.undoStack.shift();
            this.redoStack.splice(0);
            this.last = next;
        }
    }

    /** 源码 TA() L50287：280ms 内连续改动静默 */
    schedule(state: HistorySnapshot): void {
        if (this.applying) return;
        /* ★ 2026-12-16 Agent 一轮期间不落中间快照，只记下最新状态（resume 时一次提交）*/
        if (this.suspended) {
            this.pendingState = state;
            return;
        }
        if (this.timer) window.clearTimeout(this.timer);
        this.timer = window.setTimeout(() => this.commit(state), 280);
    }

    /* ══════ ★ 2026-12-16 画布 Agent：一轮 = 一次撤销（设计 v3 B5/F5）══════
     *
     * suspend(current)：先把"Agent 开始前"的状态立刻落一份（基线），之后的 schedule 只记最新状态；
     * resume()       ：把这一轮最后的状态 commit 一次 → 撤销栈里只多一步。
     * 可嵌套计数：中途异常没 resume 也不会永久卡住 —— 调用方必须 try/finally（AgentPanel 这样做）。
     * 不调用时与原来完全一样。
     */
    private suspended = 0;
    private pendingState: HistorySnapshot | null = null;

    suspend(current: HistorySnapshot): void {
        if (this.suspended === 0) {
            this.commit(current);
            this.pendingState = null;
        }
        this.suspended += 1;
    }

    resume(): void {
        if (this.suspended === 0) return;
        this.suspended -= 1;
        if (this.suspended > 0) return;
        const last = this.pendingState;
        this.pendingState = null;
        if (last) this.commit(last);
    }

    isSuspended(): boolean {
        return this.suspended > 0;
    }

    /** 源码 Uy() L50254：清空（切画布时调） */
    reset(state: HistorySnapshot | null): void {
        if (this.timer) {
            window.clearTimeout(this.timer);
            this.timer = 0;
        }
        this.undoStack.splice(0);
        this.redoStack.splice(0);
        this.last = state ? this.snapshot(state) : null;
    }

    /** 源码 LA() L50329：撤销。返回应用哪份快照；没有可撤销的返回 null */
    undo(state: HistorySnapshot): HistorySnapshot | null {
        if (this.timer) {
            window.clearTimeout(this.timer);
            this.timer = 0;
        }
        this.commit(state); // 源码 LA 第一句就是 Fy()
        const target = this.undoStack.pop();
        const current = this.snapshot(state);
        if (!target) return null;
        this.redoStack.push(current);
        if (this.redoStack.length > LIMIT) this.redoStack.shift();
        this.last = target;
        return target;
    }

    /** 源码 EA() L50344：重做 */
    redo(state: HistorySnapshot): HistorySnapshot | null {
        if (this.timer) {
            window.clearTimeout(this.timer);
            this.timer = 0;
        }
        this.commit(state);
        const target = this.redoStack.pop();
        const current = this.snapshot(state);
        if (!target) return null;
        this.undoStack.push(current);
        if (this.undoStack.length > LIMIT) this.undoStack.shift();
        this.last = target;
        return target;
    }

    /** 供 UI 判断可用性（源码模板里用 pu.length / np.length 禁用按钮） */
    get sizes(): { undo: number; redo: number } {
        return { undo: this.undoStack.length, redo: this.redoStack.length };
    }

    /** 应用快照期间用，避免自己触发自己（源码 sg 的作用） */
    beginApply(): void {
        this.applying = true;
    }
    endApply(): void {
        this.applying = false;
    }
}
