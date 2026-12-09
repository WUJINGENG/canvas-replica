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
/**
 * 挑端口走**唯一实现** `pickLinkPorts`（business/connectionSnap.ts）。
 * 不再在本文件直接调 portCompatibility —— 那只是它的类型判据部分，
 * 少了端口契约（accepts）那一半，正是"DXF 的几何被塞进排样数据口"的来路。
 */
import { pickLinkPorts, contractOfType, upstreamPortsOf, downstreamPortsOf, upstreamTypeOf } from "./business/connectionSnap";
import { businessRoleOfType } from "./business/businessFlow";
import { isBusinessNodeType } from "./nodeDefinition";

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
    /**
     * ★ 2026-11-17：**上游节点的业务角色**（连线契约校验用）。
     *
     * 为什么要由上层注入，而不是 hook 自己算：
     *   角色有两个来源 —— 单卡查类型表；**组容器要读成员**（继承成员角色）。
     *   hook 只持有 `cardById`（单卡几何），拿不到"这个组有哪些成员"。
     *   硬在这里遍历节点，就等于让 hook 依赖画布全局数据，那是倒过来的依赖。
     *   所以按 `wouldCycle` 的同一模式：**数据在上一层，判定能力注入**。
     *
     * 不传 = 不做角色契约校验（保持 hook 可独立使用；现有调用方都已传）。
     */
    roleOf?: (cardId: string) => string | null;
    /** 画布全部节点（组穿透成员用：组卡没有自己的 pluginDefinition）*/
    allNodes?: () => readonly { id: string; groupId?: string; kind?: string; nodeType?: string; pluginDefinition?: unknown }[];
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
        //
        // ★ 2026-12-09 判据改写：原来用「卡上带定义快照」当业务标志，
        //   而快照已取消（端口定义唯一来源 = 注册表，见 nodeDefinition.ts）——
        //   继续读快照会恒为 false，业务表就会被错误地按通道改写。
        //   现在用**业务角色表**判断（与端口契约同一口径）。
        const isBusinessTable = isBusinessNodeType(to.nodeType);
        let toPort = target.portId ?? undefined;
        if (to.kind === "table" && !isBusinessTable && toPort && !parseCellPort(toPort)) {
            const channels = geoCtx.channelsOf?.(to) ?? [];
            if (channels.length && !channels.some((c) => c.id === toPort)) toPort = channels[0].id;
        } else if (to.kind === "table" && !isBusinessTable && !toPort) {
            const channels = geoCtx.channelsOf?.(to) ?? [];
            toPort = channels[0]?.id;
        }

        /**
         * 端口合法性校验（业务节点之间）—— **唯一实现是 `pickLinkPorts`**
         * （判据 = 类型兼容 `portCompatibility` AND 端口契约 `accepts` 含上游角色）。
         *
         * ★ 2026-11-17 架构修正：**校验条件从「有没有注册表定义快照」改成「能不能解析出角色」**。
         *
         * 原来的守卫是 `if (fromDef && toDef)` —— 它的本意是"只对业务插件校验，
         * 放宽对内置/老数据的约束"。但这个判据**把组卡整个漏掉了**：
         * 组卡没有 registry 定义（它的端口由成员决定，静态表装不下，见 ports.ts），
         * 于是 `fromDef === undefined` → 校验整段跳过 → **组可以连任何下游**。
         * 实测后果：模板图片组连用料表被放行，而单张模板图片连用料表是拦住的
         * （用户 2026-11-17 反馈"整个逻辑语义有点混乱"）。
         *
         * 现在改为：**只要上游能解析出业务角色，就必须过契约校验**。
         * 角色来源有两个（这是架构上必须分开的两类）：
         *   · 单卡 → `businessRoleOfType(nodeType)` 查表
         *   · 组容器 → 继承成员（读 groupId，同角色强制），见 `upstreamRoleOf`
         * 两者都汇入 `upstreamRoleOf`，它是**角色解析的唯一出口**。
         *
         * 保留的边界（照旧、有用）：**只在两侧都拿得到端口清单时才校验端口对**。
         *   组没有自己的端口清单（`fromDef` 为空）→ 端口对沿用用户拖拽的，
         *   但**角色契约仍然校验** —— 这才是"组也要守规矩"。
         */
        /**
         * ★ 2026-11-20：端口清单改走**唯一入口** `upstreamPortsOf` / `downstreamPortsOf`。
         *
         * 为什么必须换掉原来这两行：
         *   原来直接读 `from.pluginDefinition` —— 组卡是内置类型，**没有 pluginDefinition**
         *   → `fromDef` 为空 → 下面 `if (fromDef && toDef)` 整段跳过
         *   → `toPort` 恒为空 → 核对表组连轮廓时线画得出来、但挂不到 rows 口，
         *     轮廓收不到数据（用户实测：「核对表打组无法实现组线连接轮廓卡片」）。
         *   而同一件事在 roleOf / 右键建下游 / 数据流三处都做了「组穿透成员」，
         *   只有这里漏了 —— 不是组的规则没定，是这处没有遵守。
         *
         * 现在组也返回成员端口（按 id 去重），三条路径口径一致；
         * 以后新增下游节点类型，不用再为组单独想一遍。
         */
        const allNodes = args.allNodes?.() ?? [];
        const fromDef = { outputs: upstreamPortsOf(from, allNodes) };
        const toDef = { inputs: downstreamPortsOf(to) };
        /**
         * ★ 2026-11-20 **类型也必须穿透**（第一版只穿透了端口清单，实测仍失败）。
         *
         * 浏览器实测日志：角色=true、端口清单=[rows]、但 pickLinkPorts 返回 null ——
         * 因为传进去的类型是 `"builtin.group"` → `businessRoleOfType` 得 null
         * → allowed() 恒 false → 所有端口对都不合法。
         *
         * 教训：**角色、类型、端口清单是同一件事的三个投影，必须同一个入口出来**。
         */
        const effUpstreamType = upstreamTypeOf(from, allNodes as never);
        /**
         * 端口对的选择：**先按用户点的，再按兼容性自动换**。
         *
         * 为什么不再"不兼容就直接拒绝"：
         *   一个节点可以产出多种数据（图片 = 图片本身 + 识别出的行），
         *   用户拖线表达的是"谁的数据给谁"，具体走哪个端口是实现细节 ——
         *   系统应当挑一个能流过去的端口，而不是让用户自己猜该从哪个小圆点开始拖。
         */
        /**
         * 端口对的选择：**统一走 pickLinkPorts（唯一实现）**。
         *
         * ★2026-11-14 改掉这里的内联逻辑。原来它自己写了四步挑口
         *   （①双方指定 ②只指定源口 ③只指定目标口 ④都没指定就找第一对），
         *   判据只有 `portCompatibility`（类型），**不看端口契约 accepts** ——
         *   于是"目标口声明不收这个上游角色"根本拦不住：
         *   从 DXF 拖到排版卡本体时，`rows(table)→rows(table)` 类型兼容，
         *   几何就被塞进「排样数据」口，排版于是缺几何。
         *
         *   而同一件事在另外两处又是别的做法：吸附候选走 contractOfType（看契约）、
         *   右键新建下游原来直接抓 inputs[0]（什么都不看）。
         *   **三处三样 = 必然漂移**，这就是审计 P0-1「契约与数据流两套真相」的根源。
         *   现在三处共用 pickLinkPorts：判据 = 类型兼容 AND accepts 含上游角色。
         */
        let resolvedFromPort = wasDrag.fromPort;
        /*
         * ① **角色契约校验**（与有没有端口清单无关）。
         *
         * 放在端口挑选**之前**，因为这是"这个上游的数据能不能进这个下游"的根本判据；
         * 端口只是"从哪个小圆点进"。组卡没有端口清单，但**有角色（继承成员）**，
         * 所以它必须在这一步被拦住（模板图片组 → 用料表 = 非法）。
         *
         * 判据复用 `pickLinkPorts`：给它目标卡的**全部入端口**，只为看有没有一个能收
         * 这个上游角色。上游没有可枚举的出端口时喂一个占位（角色校验不依赖上游端口）。
         */
        {
            const role = args.roleOf?.(String(from.id)) ?? null;
            /* 解析不出角色（内置卡/老数据/空组）→ 不做契约拦截，交给原有磁吸（保持既有行为） */
            const inputs = toDef?.inputs ?? [];
            const targetContract = contractOfType(String(to.nodeType ?? ""));
            if (typeof console !== "undefined") {
                console.log(
                    inputs.map((i) => ({ port: i.id, accepts: targetContract.get(i.id) })),
                );
            }
            if (role && inputs.length && targetContract.size) {
                const acceptsRole = inputs.some((i) => {
                    const accepts = targetContract.get(i.id);
                    return !!accepts && (accepts as readonly string[]).includes(role);
                });
                if (typeof console !== "undefined") {
                }
                if (!acceptsRole) {
                    report("这个节点的数据不能进目标节点（它的入端口都不接收这类上游）");
                    return;
                }
            }
        }
        /*
         * ★ 2026-11-23 **混角色组：组线双向都不可用**（用户定稿）。
         *
         * 为什么必须单独判、单独提示：
         *   组 = 成员的投影，而混角色时"用哪一类"没有答案 →
         *     · upstreamTypeOf  → ""（类型不确定）
         *     · upstreamPortsOf → []（多套端口合并即错）
         *     · roleOf          → null（角色不唯一）
         *   三个投影都给出空，最终会走到下面那句"没有合法端口" —— 但那句话
         *   对用户是误导（他会去查类型兼容，而真正原因是组里混了类型）。
         *
         * 反向（上游 → 组）本来就走不通：downstreamPortsOf 对组恒返回 []（组无输入口）。
         * 所以这里只需处理"组当上游"，两侧合起来就是"组线双向都不能连"。
         *
         * ⚠ 只挡组线；**成员自己的线完全不受影响** —— 成员是独立业务节点。
         */
        if (from?.kind === "group") {
            const members = allNodes.filter((n) => n.groupId === from.id && n.kind !== "group");
            if (members.length) {
                const roles = members.map((m) => businessRoleOfType(m.nodeType)).filter(Boolean);
                const firstRole = roles[0];
                const mixed = roles.length !== members.length || roles.some((r) => r !== firstRole);
                if (mixed) {
                    report("这个组里混了不同类型，组线用不了；请拆组，或直接用组内单张卡连");
                    return;
                }
            }
        }

        /* ② 端口对挑选：只在双方都有端口清单时做（组没有，沿用用户的拖拽端口）*/
        if (fromDef && toDef) {
            /*
             * 把挑端口这一段的输入和结果都打到控制台，用户在浏览器 F12 里能看到。
             */
            if (typeof console !== "undefined") {
            }
            const chosen = pickLinkPorts(
                effUpstreamType,
                String(to.nodeType ?? ""),
                fromDef.outputs ?? [],
                toDef.inputs ?? [],
                { fromPort: wasDrag.fromPort, toPort },
            );
            if (typeof console !== "undefined") {
            }
            if (!chosen) {
                /* 用户 2026-11-14：不要静默兜底 —— 连不上必须说清为什么连不上。
                   两种原因合成一句：类型不兼容，或目标口按契约不收这类上游。 */
                report("这两个节点之间没有合法端口（类型不兼容，或目标口按契约不收这类上游）");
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
