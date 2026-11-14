/**
 * 连线拖拽 + 磁吸 —— 按源码整块实现（规格见 canvas-decompiled/62-连线创建删除完整链.md）。
 *
 * 【状态对应】
 *   pi  ← 源码 pi.value：正向拖线 { fromId, fromPort?, x, y }（世界坐标）
 *   tr  ← 源码 tr.value：反向（从输入口往外拉）{ toId, toPort?, x, y }
 *   ka  ← 源码 ka.value：当前磁吸命中的目标卡 id（驱动 .link-target）
 *   es  ← 源码 es.value：磁吸命中的目标端口 id
 *   mu  ← 源码 mu：{ x, y, moved }（位移 > 4px 才算拖动，L61468）
 *   ng  ← 源码 ng：端口扫描表（yx 结果）
 *
 * 【磁吸（bx L61605）】
 *   候选 = yx 扫描表里的 .port-in（跳过 fromId 自己、跳过不可见）
 *   命中半径 48（屏幕像素）；baseX = rect.left + rect.width/2 - magnetX * scale
 *   取距离最小者
 *
 * 【松开三分支（vx L61481）】
 *   1) 没移动（o=true）→ 源码 j7：进入"从输出口继续拉"态（依赖 as/gx，本版未实现，见下）
 *   2) 命中目标 g      → 源码 A7 → Xi：建一条 { id, from, to, kind:"ref", fromPort, toPort }
 *   3) 空白落点        → 源码 k4：打开 quick-create-panel（属面板层，未实现）
 *
 * 【未实现（未定位/依赖其它层，不假装）】
 *   - j7 的"继续拉"态（as.value/gx/hx）
 *   - k4 的快速创建面板
 *   - 插件端口兼容校验 _7/z2、mosaic/color-restore 的媒体类型校验（Ir/kr/to）
 *   - 批量多选拖线 batchFromIds
 */
import { useCallback, useRef, useState } from "react";
import {
    acceptsInput,
    producesOutput,
    parseCellPort,
    type GeoCard,
    type GeoCtx,
} from "./connectionGeometry";
import type { PaintConnection } from "./useConnectionPainter";
import { portCompatibility } from "./portCompatibility";

/** 卡片在屏幕上的矩形（卡片级吸附用）*/
type CardRect = { cardId: string; left: number; top: number; right: number; bottom: number };

/** 源码 yx 扫描到的端口项 */
type ScannedPort = {
    element: HTMLElement;
    cardId: string;
    portId?: string;
    baseX: number;
    baseY: number;
};

export type DragState = {
    /** 正向拖线（源码 pi.value） */
    fromId: string;
    fromPort?: string;
    /** 当前指针世界坐标（源码 la） */
    x: number;
    y: number;
} | null;

export type ReverseState = {
    /** 反向拖线（源码 tr.value） */
    toId: string;
    toPort?: string;
    x: number;
    y: number;
} | null;

export function useConnectionDrag(args: {
    stageEl: () => HTMLElement | null;
    viewport: () => { x: number; y: number; scale: number };
    cardById: (id: string) => GeoCard | null;
    geoCtx: GeoCtx;
    canEdit: () => boolean;
    /** 建线唯一入口（源码 Xi 的 push） */
    addConnection: (c: PaintConnection) => void;
    /**
     * 轻提示（用户 2026-11-14 口径：**不要静默兜底**）。
     *
     * 原来连线失败只有 `console.warn` —— 用户拖了半天没连上，界面一个字都不说，
     * 只能猜。现在一律走这里告知（EditorStage 把它接到 Toast）。
     * 不传就退化成 console.warn（保持 hook 可独立使用），但**不许默默 return**。
     */
    notify?: (message: string) => void;
    /**
     * 加一条 `from → to` 的线会不会形成环（2026-11-14 审计 P2-2）。
     *
     * 为什么要挡：数据流引擎是**单向派生**（上游产出 → 下游 deriver 写回）。
     *   成环时结果依赖遍历顺序，而现在只有 `engine.ts:176 guard<64`、
     *   `engine.ts:216 round<8` 这种"默默截断"的兜底 —— 用户看到的是
     *   "数据算出来了但不对"，没有任何地方说"因为成环了"。
     *   所以按用户口径（不要静默兜底）：**在建线时就挡掉并说清原因**。
     *
     * 由上层实现（它才持有 connections）；不传 = 不检查（保持 hook 可独立使用）。
     */
    wouldCycle?: (fromId: string, toId: string) => boolean;
    /** 源码 Ve.value = [目标]：建线后选中目标卡 */
    onSelectCard?: (id: string) => void;
    /** 源码 cs(e.id)：按下端口先选中源卡 */
    onSelectCardAtStart?: (id: string) => void;
    /**
     * 源码 `k4`（L53134）：拉线松手在**空白处** —— 打开快速创建面板，并记住连线来源。
     *
     * 标的的 k4 做四件事：记方向 ks、记来源 Dc={cardId,portId}、定位=鼠标+8、`Qn=true` 开面板。
     * 本参数只把「来源 + 松手坐标」报给上层（定位与开面板归视图层 EditorStage）。
     * 两个调用点（L61462 / L61507）分别对应反向拉（输入口）与正向拉（输出口）。
     */
    onEmptyDrop?: (info: { dir: "input" | "output"; cardId: string; portId?: string; clientX: number; clientY: number }) => void;
}) {
    const { stageEl, viewport, cardById, geoCtx, canEdit, addConnection, notify, wouldCycle, onSelectCard, onSelectCardAtStart, onEmptyDrop } =
        args;
    /**
     * 连线相关的失败**一律走这里**（不许静默）。
     * 上层没接 Toast 时退化成 console.warn，但仍然是一条明确记录，不会"什么都不说就 return"。
     */
    const report = (message: string) => {
        if (notify) notify(message);
        else console.warn(`[连线] ${message}`);
    };

    const [drag, setDrag] = useState<DragState>(null);
    const [reverse, setReverse] = useState<ReverseState>(null);
    /** 磁吸命中（源码 ka/es） */
    const [linkTarget, setLinkTarget] = useState<{ cardId: string | null; portId: string | null }>({ cardId: null, portId: null });

    const ref = useRef({
        drag,
        reverse,
        linkTarget,
        ports: [] as ScannedPort[],
        cardRects: [] as CardRect[],
        start: { x: 0, y: 0 },
        moved: false,
    });
    ref.current.drag = drag;
    ref.current.reverse = reverse;
    ref.current.linkTarget = linkTarget;

    /** 屏幕 → 世界（源码 ri()） */
    const toWorld = useCallback(
        (clientX: number, clientY: number) => {
            const el = stageEl();
            const vp = viewport();
            const r = el?.getBoundingClientRect();
            const x = clientX - (r?.left ?? 0);
            const y = clientY - (r?.top ?? 0);
            return { x: (x - vp.x) / vp.scale, y: (y - vp.y) / vp.scale };
        },
        [stageEl, viewport],
    );

    /** 源码 yx L61563：扫描端口表（只取可见的；表格格口做滚动裁剪） */
    const scanPorts = useCallback((fromId: string): ScannedPort[] => {
        // 源码 yx 收下 fromId 但不做过滤（跳过自身在 bx 里做）
        void fromId;
        const el = stageEl();
        if (!el) return [];
        const vp = viewport();
        const e = Math.max(0.001, vp.scale * (el.getBoundingClientRect().width && el.offsetWidth ? el.getBoundingClientRect().width / el.offsetWidth : 1));
        const ports: ScannedPort[] = [];
        for (const c of el.querySelectorAll<HTMLElement>(".node-port, .table-cell-port")) {
            const cardId = c.dataset.cardId || "";
            if (!cardId || c.offsetParent === null) continue;
            const mx = Number(c.dataset.magnetX || 0);
            const my = Number(c.dataset.magnetY || 0);
            const r = c.getBoundingClientRect();
            if (c.classList.contains("table-cell-port")) {
                const grid = c.closest(".table-node-grid")?.getBoundingClientRect();
                if (grid && (r.top < grid.top || r.bottom > grid.bottom || r.left < grid.left || r.right > grid.right)) continue;
            }
            ports.push({
                element: c,
                cardId,
                ...(c.dataset.inputPort ? { portId: c.dataset.inputPort } : {}),
                baseX: r.left + r.width / 2 - mx * e,
                baseY: r.top + r.height / 2 - my * e,
            });
        }
        /* ★ 2026-11-11：顺带收集**卡片矩形**（卡片级吸附用）。
           同一次 DOM 遍历里做完，不额外扫一遍。 */
        const cards: CardRect[] = [];
        for (const el2 of el.querySelectorAll<HTMLElement>("[data-card-id]")) {
            const id = el2.dataset.cardId || "";
            if (!id || el2.offsetParent === null) continue;
            if (el2.classList.contains("node-port")) continue;
            const r = el2.getBoundingClientRect();
            if (r.width < 8 || r.height < 8) continue;
            cards.push({ cardId: id, left: r.left, top: r.top, right: r.right, bottom: r.bottom });
        }
        ref.current.cardRects = cards;
        return ports;
    }, [stageEl, viewport]);

    /**
     * 源码 bx L61605：48px 内取最近的 .port-in，跳过自己。
     *
     * ★ 2026-11-11 增加**卡片级吸附**（用户：「不要让我去对准」）：
     *   指针落在卡片矩形内即可命中该卡（portId 留空）；
     *   具体落到哪个入口端口，交给下面 onUp 里既有的"按端口契约/兼容性自动挑端口"逻辑
     *   （useConnectionDrag.ts 的 ①②③④ 分支，它本来就在，只是以前必须精确命中端口才走得到）。
     *
     * 优先级不变：**精确端口命中 > 卡片矩形命中** —— 用户明确对准某个口时不该被"智能"改掉。
     */
    const magnetHit = useCallback(
        (clientX: number, clientY: number, fromId: string) => {
            let best: { cardId: string; portId?: string; distance: number } | null = null;
            for (const u of ref.current.ports) {
                if (u.cardId === fromId) continue;
                if (!u.element.classList.contains("port-in")) continue;
                const d = Math.hypot(clientX - u.baseX, clientY - u.baseY);
                if (d <= 48 && (!best || d < best.distance)) best = { cardId: u.cardId, ...(u.portId ? { portId: u.portId } : {}), distance: d };
            }
            if (best) return best;

            /* 端口没命中 → 看指针是否落在某张卡的矩形里（取面积最小的那张，即最上层/最内层）*/
            let cardBest: { cardId: string; area: number } | null = null;
            for (const r of ref.current.cardRects) {
                if (r.cardId === fromId) continue;
                if (clientX < r.left || clientX > r.right || clientY < r.top || clientY > r.bottom) continue;
                const area = (r.right - r.left) * (r.bottom - r.top);
                if (!cardBest || area < cardBest.area) cardBest = { cardId: r.cardId, area };
            }
            if (cardBest) return { cardId: cardBest.cardId, distance: 0 };
            return null;
        },
        [],
    );

    /** 源码 Bb：松开后磁吸复位 */
    const resetMagnets = useCallback(() => {
        const el = stageEl();
        if (!el) return;
        for (const p of el.querySelectorAll<HTMLElement>(".node-port")) {
            p.dataset.magnetX = "0";
            p.dataset.magnetY = "0";
            p.style.setProperty("--port-magnet-x", "0px");
            p.style.setProperty("--port-magnet-y", "0px");
            p.classList.remove("magnet-active");
        }
    }, [stageEl]);

    const cleanup = useCallback(() => {
        window.removeEventListener("pointermove", onMoveRef.current);
        window.removeEventListener("pointerup", onUpRef.current);
        window.removeEventListener("pointercancel", onUpRef.current);
    }, []);

    const onMoveRef = useRef<(e: PointerEvent) => void>(() => {});
    const onUpRef = useRef<(e: PointerEvent) => void>(() => {});

    /** 源码 Ub L61468 + vx L61481 */
    onMoveRef.current = (e: PointerEvent) => {
        const st = ref.current;
        if (!st.drag && !st.reverse) return;
        if (Math.hypot(e.clientX - st.start.x, e.clientY - st.start.y) > 4) st.moved = true;
        const w = toWorld(e.clientX, e.clientY);
        const fromId = st.drag?.fromId ?? "";
        const hit = magnetHit(e.clientX, e.clientY, fromId);
        setLinkTarget({ cardId: hit?.cardId ?? null, portId: hit?.portId ?? null });
        if (st.drag) setDrag({ ...st.drag, x: w.x, y: w.y });
        if (st.reverse) setReverse({ ...st.reverse, x: w.x, y: w.y });
    };

    onUpRef.current = (e: PointerEvent) => {
        const st = ref.current;
        const wasDrag = st.drag;
        const moved = st.moved;
        // 源码 vx L61481：先取 ka_value，再用松开坐标做一次 bx（c），g = ka_value || c?.id
        const kaValue = st.linkTarget;
        const fromId = wasDrag?.fromId ?? "";
        const c = wasDrag ? magnetHit(e.clientX, e.clientY, fromId) : null;
        const target = kaValue.cardId ? kaValue : c ? { cardId: c.cardId, portId: c.portId ?? null } : { cardId: null, portId: null };
        cleanup();
        resetMagnets();
        setDrag(null);
        setReverse(null);
        setLinkTarget({ cardId: null, portId: null });
        // 反向拉线（从输入口往回拖）也要走到下面的「空白落点」分支（源码 k4 两个调用点），
        // 所以这里放行；它命中目标时仍会在下面 return（不建线，与改动前一致）。
        if (!wasDrag && !st.reverse) return;

        // 源码 vx 三分支
        if (!moved) {
            // 1) 未移动 → j7（继续拉态，依赖 as/gx，未实现）：这里只清态，不建线
            return;
        }
        const toId = target.cardId;
        if (!toId) {
            // 3) 空白落点 → 源码 k4（L53134）：打开快速创建面板，并记住连线来源。
            //    方向：正向拉线（拖出输出口）= "output"；反向拉线（从输入口往回拖）= "input"。
            onEmptyDrop?.({
                dir: wasDrag ? "output" : "input",
                cardId: wasDrag?.fromId ?? st.reverse?.toId ?? "",
                portId: wasDrag?.fromPort ?? st.reverse?.toPort,
                clientX: e.clientX,
                clientY: e.clientY,
            });
            return;
        }
        // 反向拉线（从输入口往回拖）不在这里建线 —— 与改动前一致，只在空白落点开面板
        if (!wasDrag) return;
        // 2) 命中目标 → A7 → Xi
        const from = cardById(wasDrag.fromId);
        const to = cardById(toId);
        if (!from || !to) return;
        if (!canEdit()) return;
        // 源码 Xi 前置：t===e、Lp(源)、II(目标)
        /**
         * ★自连拦截**只有这一处**（源码 Xi 的 `t===e` 前置，位置在真正建线之前）。
         *
         * 2026-11-14 审计时我一度以为"没有防自连"——那是**不完整的结论**：
         *   这里一直有 `fromId === toId` 的拦截，只是**静默 return**，
         *   所以从代码看像"没挡"，从用户看就是"拖了没反应、也没话说"。
         *   我补第二处检查时才发现重复 —— 于是改成：**保留这一处（位置最对），补上提示**。
         *
         * 为什么自连必须挡（P2-1 的真实风险）：
         *   `source.ts:101-106` 的 inboundConnections 只按 `c.to === nodeId` 取线，
         *   **不排除自己** → 自连时节点会把自己当上游读；
         *   而核对表/用料表自己就产 `rows`（rowsProducer），等于"把自己的行再算一遍"，
         *   与"自有行永不删除"（sheet.ts:74）相互冲突，行为未定义。
         */
        if (wasDrag.fromId === toId) {
            report("不能把节点连到自己（会把自己当成上游重复计算）");
            return;
        }
        /**
         * ★环拦截（2026-11-14 审计 P2-2，用户裁定：拒绝 + 提示，不做静默兜底）。
         *   判据：若从目标出发沿现有连线能走回源，则这条新线会成环。
         */
        if (wouldCycle?.(wasDrag.fromId, toId)) {
            report("这样连会形成闭环（A→B→…→A），数据流是单向派生，环上的结果不可信");
            return;
        }
        /**
         * 源卡不产出数据 / 目标卡不接收数据 → 明确说清是哪一侧的问题。
         * 原来这里也是静默 return（用户 2026-11-14：不要静默兜底）。
         * 只读态（canEdit 为假）不提示：那是权限状态，不是"连线失败"。
         *
         * ⚠ 提示里不写卡名：GeoCard 只有 nodeType（connectionGeometry.d.ts:7-19），
         *   没有 title 字段 —— 硬要显示就得再引一层规格表，不值得；
         *   说清"哪一侧、为什么"已经足够定位。
         */
        const shortType = (t?: string) => String(t ?? "").split(".").pop() || "未知节点";
        if (!producesOutput(from) && !acceptsInput(to)) {
            report("这两个节点都不参与数据流（上游不产出、下游也不接收）");
            return;
        }
        if (!producesOutput(from)) {
            report(`「${shortType(from.nodeType)}」不产出数据，不能作为连线起点`);
            return;
        }
        if (!acceptsInput(to)) {
            report(`「${shortType(to.nodeType)}」不接收数据，不能作为连线终点`);
            return;
        }

        // 源码 Xi 第 8 步：目标是表格时，toPort 落到通道（非法/缺省 → 第一个通道）
        //
        // ⚠ 业务表（核对表/用料表）例外：它们走的是**插件端口**（如 `rows`），
        //   不是「每个通道一列」那套。若仍按通道改写，`rows` 会被换成 `input-1`，
        //   连线记录到错误端口 → 数据永远流不过去（实测：连上但表里 0 行）。
        //   判据 = 卡上带注册表定义快照（只有 infinite-canvas.* 业务节点带）。
        const isBusinessTable = !!(to as { pluginDefinition?: unknown }).pluginDefinition;
        let toPort = target.portId ?? undefined;
        if (to.kind === "table" && !isBusinessTable && toPort && !parseCellPort(toPort)) {
            const channels = geoCtx.channelsOf?.(to) ?? [];
            if (channels.length && !channels.some((c) => c.id === toPort)) toPort = channels[0].id;
        } else if (to.kind === "table" && !isBusinessTable && !toPort) {
            const channels = geoCtx.channelsOf?.(to) ?? [];
            toPort = channels[0]?.id;
        }

        /**
         * 端口类型校验（业务插件之间）—— 连线合法性的**唯一判据**是 `portCompatibility`。
         *
         * 作用范围：**只校验「双方都带注册表定义快照」的业务节点**。
         * 为什么不回填校验所有连线：画布上已有连线（含 demo 数据）若被判非法会凭空消失 ——
         * 那是把「修类型」变成「丢数据」。老连线保持原样，只拦新连线。
         */
        const fromDef = (from as { pluginDefinition?: { id?: string; outputs?: { id: string; title?: string; type?: string }[] } | null }).pluginDefinition;
        const toDef = (to as { pluginDefinition?: { inputs?: { id: string; title?: string; type?: string }[] } | null }).pluginDefinition;
        /**
         * 端口对的选择：**先按用户点的，再按兼容性自动换**。
         *
         * 为什么不再"不兼容就直接拒绝"：
         *   一个节点可以产出多种数据（图片 = 图片本身 + 识别出的行），
         *   用户拖线表达的是"谁的数据给谁"，具体走哪个端口是实现细节 ——
         *   系统应当挑一个能流过去的端口，而不是让用户自己猜该从哪个小圆点开始拖。
         */
        let resolvedFromPort = wasDrag.fromPort;
        if (fromDef && toDef) {
            const outs = fromDef.outputs ?? [];
            const ins = toDef.inputs ?? [];
            const compatible = (o: { id: string; type?: string }, i: { id: string; type?: string }) =>
                portCompatibility(o as never, i as never).ok;

            let chosen: { fromPort: string; toPort: string } | null = null;
            const wantFrom = wasDrag.fromPort ? outs.find((p) => p.id === wasDrag.fromPort) : undefined;
            const wantTo = toPort ? ins.find((p) => p.id === toPort) : undefined;

            /* ① 双方都指定且兼容 → 尊重用户 */
            if (wantFrom && wantTo && compatible(wantFrom, wantTo)) {
                chosen = { fromPort: wantFrom.id, toPort: wantTo.id };
            }
            /* ② 用户指定了源端口但不兼容 → 换一个能收的目标端口 */
            if (!chosen && wantFrom) {
                const pick = ins.find((i) => compatible(wantFrom, i));
                if (pick) chosen = { fromPort: wantFrom.id, toPort: pick.id };
            }
            /* ③ 用户指定了目标端口但不兼容 → 换一个能发的源端口 */
            if (!chosen && wantTo) {
                const pick = outs.find((o) => compatible(o, wantTo));
                if (pick) chosen = { fromPort: pick.id, toPort: wantTo.id };
            }
            /* ④ 都没指定（从卡片本体拖出来）→ 找第一对兼容的 */
            if (!chosen) {
                outer: for (const o of outs) {
                    for (const i of ins) {
                        if (compatible(o, i)) {
                            chosen = { fromPort: o.id, toPort: i.id };
                            break outer;
                        }
                    }
                }
            }
            if (!chosen) {
                /* 用户 2026-11-14：不要静默兜底 —— 连不上必须说清为什么连不上 */
                report("这两个节点之间没有能流通的端口（类型都不兼容）");
                return;
            }
            resolvedFromPort = chosen.fromPort;
            toPort = chosen.toPort;
        }

        /**
         * 自连已在前面拦掉（源码 Xi 前置 `t===e` 那一处，唯一 owner）。
         * 这里不再重复检查 —— 同一件事两处判必然漂移（本项目明令禁止）。
         */
        const id = (globalThis.crypto?.randomUUID?.() as string) || `conn_${Date.now()}`;
        addConnection({
            id,
            from: wasDrag.fromId,
            to: toId,
            kind: "ref",
            ...(resolvedFromPort ? { fromPort: resolvedFromPort } : {}),
            ...(toPort ? { toPort } : {}),
        });
        // 源码 Xi 第 11 步：Ve.value = [目标]
        onSelectCard?.(toId);
    };

    /** 源码 mx L61372：按下输出口 */
    const startFromOutput = useCallback(
        (cardId: string, portId: string | undefined, e: React.PointerEvent | PointerEvent) => {
            if (!canEdit()) return;
            const card = cardById(cardId);
            if (!card || !producesOutput(card)) return;
            e.stopPropagation();
            e.preventDefault();
            onSelectCardAtStart?.(cardId);
            const w = toWorld(e.clientX, e.clientY);
            ref.current.ports = scanPorts(cardId);
            ref.current.start = { x: e.clientX, y: e.clientY };
            ref.current.moved = false;
            setDrag({ fromId: cardId, ...(portId ? { fromPort: portId } : {}), x: w.x, y: w.y });
            setLinkTarget({ cardId: null, portId: null });
            cleanup();
            window.addEventListener("pointermove", onMoveRef.current);
            window.addEventListener("pointerup", onUpRef.current, { once: true });
            window.addEventListener("pointercancel", onUpRef.current, { once: true });
        },
        [canEdit, cardById, onSelectCardAtStart, scanPorts, toWorld, cleanup],
    );

    /** 源码 Hf L61411：按下输入口（反向拉） */
    const startFromInput = useCallback(
        (cardId: string, portId: string | undefined, e: React.PointerEvent | PointerEvent) => {
            if (!canEdit()) return;
            e.stopPropagation();
            onSelectCardAtStart?.(cardId);
            const w = toWorld(e.clientX, e.clientY);
            ref.current.ports = scanPorts(cardId);
            ref.current.start = { x: e.clientX, y: e.clientY };
            ref.current.moved = false;
            setReverse({ toId: cardId, ...(portId ? { toPort: portId } : {}), x: w.x, y: w.y });
            cleanup();
            window.addEventListener("pointermove", onMoveRef.current);
            window.addEventListener("pointerup", onUpRef.current, { once: true });
            window.addEventListener("pointercancel", onUpRef.current, { once: true });
        },
        [canEdit, onSelectCardAtStart, scanPorts, toWorld, cleanup],
    );

    return { drag, reverse, linkTarget, startFromOutput, startFromInput };
}
