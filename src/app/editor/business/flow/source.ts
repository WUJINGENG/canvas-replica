/**
 * flow/source.ts —— 「原始数据」的唯一表示与唯一获取入口（数据流动层的**地基**）。
 *
 * ══════════ 定义（本文件就是定义，别处不许再定义一遍）══════════
 *
 * 【原始数据 Source】上游节点产出的、线负责搬运的东西。
 *   一份原始数据只有一个身份，从源头算起，传多远都不变：
 *     · 图片    → identity = 附件路径（`attachments/xxx.png`，与识别 itemId 同源）
 *     · 图纸DXF → identity = 图纸 sha256
 *     · 表格行  → identity = 行 rid（一行就是一份原始数据）
 *
 * 【形态由接收方解释】Source 的 payload 是**原始形态**（路径 / sha / 行内容），
 *   不预先塑形。接收方按自己的**角色**决定怎么用、怎么存、怎么呈现 ——
 *   核对表把图片/DXF/表格行都统一成 12 列表格，就是这条规则的体现。
 *
 * 【唯一性】同一来源的同一份数据，无论被几条线搬到几个节点，identity 都一样。
 *   所以下游派生数据的身份可以从它确定性算出（`s-<hash16来源>-<hash16行>` 等）。
 *
 * 【为什么必须有这个文件】
 *   以前"取上游"有三套实现（contour/upstream-source.ts 的 inboundNodes、
 *   sheet.ts 的 reviewNodesFeedingSheet、各处 connections.filter），
 *   每套对"什么算上游""哪个端口"各有各的理解 → 加一种节点要改三处。
 *   现在只有 collectInboundSources 一处。
 */
import type { NodeModel } from "../../nodes/nodeModel";
import type { ConnectionModel } from "../../nodes/demoConnections";

/**
 * 一份原始数据。
 *
 * `payload` 的类型由 sourceKind 决定，接收方按 sourceKind 解释：
 *   · "image"  → { path: string; mimeType?: string }
 *   · "dxf"    → { sha256: string; rows: readonly string[][]; path: string; parts: readonly DxfPart[] }
 *   · "rows"   → { rid: string; c: readonly string[]; box?: number[] }
 *   · "parts"  → { path: string; imageWidth?: number; imageHeight?: number; contours?: unknown[] }
 *                （轮廓节点提出来的一帧几何；像素坐标，下游按帧尺寸换 mm）
 *   · "layoutUtil" → { category: string; name?: string; desc?: string; util?: number; issue?: … }（见 LayoutUtilPayload）
 *                （排版节点算出的**某一桶**物料的材料利用率，小数 0.82 = 82%；
 *                  identity = utilIdentityKey(类别, 名称, 描述)（三段，与分桶键同一把尺子）；
 *                  老数据可能缺 name/desc → 该维度不限定。
 *                  用户 2026-11-12 定稿：它只是**上游建议**，下游展示后由用户手动采用，不自动生效。
 *                  2026-11-24：算不出时**照样产出一条**，带 issue（原因），不再静默不产出）
 */
/** 排版节点算不出某桶利用率的原因种类（producer 侧；消费侧另有 outOfRange）*/
/** ★ 2026-11-27 checking = 几何还在加载、暂时核对不了（不是过期）*/
export type LayoutUtilIssueCode = "stale" | "checking" | "needsUtilInput" | "usage" | "notComputable";

/** "layoutUtil" 的 payload：util 与 issue **二选一** */
export type LayoutUtilPayload = {
    category: string;
    name?: string;
    desc?: string;
    /** 反推利用率（小数）；有 issue 时没有 */
    util?: number;
    /** 排版用量（采购单位）*/
    usage?: number;
    /** 排版用量的单位（张 / 米 / SF / 条）*/
    usageUnit?: string;
    usageFormula?: string;
    issue?: { code: LayoutUtilIssueCode; reason: string };
    /**
     * 板材：备注里的板规格 ≠ 本次排版板规格（只提示）。
     *   rows = 桶内行号（1-based）；bomRatio = 采用后 BOM 用量 ÷ 排版用量
     */
    specMismatch?: { rows: number[]; remark: string; sheet: string; bomRatio: number };
};
/**
 * 数据形态（原始数据的"种类"）。
 *
 * ★ 抽成具名类型（2026-11-11）：端口的业务契约为每个出口声明 `sourceKind`，
 *   要引用这个联合。原先它内联在 FlowSource 里，别处想引用只能复制一遍字符串 —— 
 *   复制出去就多一处真相（拼错了编译器也不报）。
 */
export type SourceKind = "image" | "dxf" | "rows" | "parts" | "layoutUtil" | "spec";

export type FlowSource = {
    /** 产出这份数据的节点 id（撤销/回溯/高亮都用它）*/
    fromNodeId: string;
    /**
     * ★ 2026-11-24：这份数据**真正属于哪个节点**（真身）。
     *
     * 为什么必须与 fromNodeId 分开（两个概念，不能合并）：
     *   · `fromNodeId` = 谁把它产出来的。表格卡投影上游的行时，产出者是表格卡，
     *     而真身是那张**图片** —— 用料表的派生行号 `s-<fromNodeId>-<rid>`
     *     （derivers/sheet.ts:115 sheetRowIdOf）依赖这个语义，**改了会让所有派生行重建**。
     *   · `ownerNodeId` = 这份数据的所有者。用于「一行属于哪张图」的归属判定
     *     （flow/queries.ts 的 rowsGroupsOf，唯一读取处）。
     *
     * 谁填：
     *   · 图片/DXF/轮廓/变换 → 填自己（与 fromNodeId 相同，可省略）
     *   · 核对表/用料表的投影行 → 沿行卡 src 追到的非表格节点（producers.ts rowOwnerOf，
     *     用料表要追两跳：用料表 → 核对表 → 图片）；自有行 = 表自己
     * 不填 = 与 fromNodeId 相同。
     *
     * ⚠ 不参与 identity：sourceKeyOf 只用 fromNodeId|sourceKind|identity，
     *   加它不会让同一份数据被判成两份。
     */
    ownerNodeId?: string;
    /** 从哪个端口出来的（同节点不同端口是不同语义）*/
    fromPort: string;
    /**
     * 这份数据**接在接收方的哪个入口端口**上（由 collectInboundSources 按连线的 toPort 填）。
     *
     * ★ 2026-11-11 第 2/4 步加：端口契约要能落地，源就必须知道"我落在哪个口"。
     *   有了它，读取端/派生器可以直接过滤已有快照，不必回头重扫一遍连线
     *   （重扫会和引擎传入的这份快照产生第二份事实）。
     *   源头 producer 自己不用填（它不知道会被接到哪）。
     */
    toPort?: string;
    /**
     * ★ 2026-11-17：这份数据是**从哪个分组卡展开**来的（折叠语义）。
     *   直连时没有这个字段；经组折叠时 = 组卡 id。
     *   用途：① 断言要能区分"1 条组线"和"N 条直连线"产生的数据是否等价；
     *   ② 界面提示「这 3 份来自分组 XX」；③ 将来排查"数据重复"时能一眼看出来源。
     *   ⚠ 它**不参与** identity 计算（见下方 sourceKeyOf）—— 同一张卡直连和经组连，
     *     必须是同一份原始数据，否则去重会失效、下游会收到双份。
     */
    viaGroupId?: string;
    /** 数据形态（接收方据此解释 payload）*/
    sourceKind: SourceKind;
    /**
     * 原始数据的身份 —— 由源头定义，全链路不变。
     * 这是"数据唯一性"的落点：身份相同 = 同一份原始数据。
     */
    identity: string;
    /** 原始形态的内容（不塑形）*/
    payload: unknown;
};

/** 源头节点"我能产出哪些原始数据"——每类源头实现一次（注册在 SOURCE_PRODUCERS）*/
/**
 * producer 的上下文（**可选**）。
 *
 * 为什么加：多数 producer 只需要自己这个节点（图片/DXF/表格/轮廓/排版），
 *   但「变换」必须看到**上游有哪些行**才能变换 —— 它需要 nodes + connections。
 * 用可选第二参数传递：现有 producer 不声明即忽略，零影响；
 *   不用全局变量是因为并发渲染下可能交叉读写（隐患）。
 */
export type SourceContext = {
    nodes: readonly NodeModel[];
    connections: readonly ConnectionModel[];
    /**
     * 全部 producer 的注册表。
     * 为什么要它：像「变换」这种 producer 需要**递归**读上游（上游可能还是变换），
     * 若自己 import 注册表就会与 producers.ts 形成循环依赖（顶层 undefined）。
     * 由 collectInboundSources 传进来 = 依赖单向。
     */
    producers: ReadonlyMap<string, SourceProducer>;
};

export type SourceProducer = (node: NodeModel, ctx?: SourceContext) => FlowSource[];

/** 取某节点的全部入线（唯一的"谁连到我"实现）*/
export function inboundConnections(
    connections: readonly ConnectionModel[],
    nodeId: string,
): ConnectionModel[] {
    return connections.filter((c) => c.to === nodeId);
}

/**
 * **取一个节点的全部上游原始数据**（全项目唯一实现）。
 *
 * 纪律：
 *   · 只按**连线**取，不看顺序、不看"第一张图"—— 连几份就是几份；
 *   · 同一条线的端口原样带上（接收方自己决定这个端口收不收）；
 *   · 取不到（上游没有产出、或形态不支持）就**不出现在结果里**，不猜、不造默认值。
 *
 * ★ 2026-11-11 加 `opts.toPort`：按**目标端口**过滤（只取接在这个口上的线）。
 *   用可选参数而不是另写一个读取函数 —— 同一件事只留一份实现。
 *   不传 = 沿用旧行为（该节点所有入线），迁移期其它调用方零影响。
 *
 * ★ 2026-11-17 新增：**上游是分组卡时展开成组内每一张卡**（用户定稿「折叠语义」）。
 *   画布上只有 1 条线（组 → 下游），下游却收到组内 N 张卡的数据 ——
 *   等价于用户手动连 N 条线，但省掉了连线。
 *   对应标的：`_a(t) = wr(t).map(to).filter(non-null)`（L60591）与四处读输入的地方
 *   （L58866 / L58971 / L60634 / L60648）。
 *   我们比标的简单：标的把输入存在每张卡的 `inputs` 数组里所以要改 4 处，
 *   我们连线是文档级 `connections` + 这一个读取入口，**改一处就全链生效**。
 */
export function collectInboundSources(
    nodes: readonly NodeModel[],
    connections: readonly ConnectionModel[],
    nodeId: string,
    producers: ReadonlyMap<string, SourceProducer>,
): FlowSource[] {
    /* 把当前快照交给 producer（只有需要上下文的会用到，如 transform）*/
    const ctx: SourceContext = { nodes, connections, producers };
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const out: FlowSource[] = [];
    for (const conn of inboundConnections(connections, nodeId)) {
        const upstream = byId.get(conn.from);
        if (!upstream) continue;
        /*
         * ★ 2026-11-17（用户口径乙）**这里不再有"组"的特判**。
         *
         * 原来这里有一整段 `if (upstream.kind === "group") { 展开成员… }`，
         * 那是"读取端穿透"：只有读数据这一处知道组，其他按图遍历的地方
         * （downstreamOf / wouldCycle / 整理作用域）全都不知道 —— 同一张图
         * 出现两套可达性，于是"删掉组内卡片下游数据不变"这类现象反复出现。
         *
         * 现在组是**一个普通产出者**（producers.ts 的 groupProducer），
         * 它产出的就是成员源合集。读取端对组与对核对表/DXF 完全一样，
         * 不需要任何特判 —— "组代表成员数据"这件事只存在于产出端一处。
         */
        const produce = producers.get(nodeTypeOf(upstream));
        if (!produce) continue; // 这个上游不产出原始数据（纯展示节点）→ 不参与
        for (const source of produce(upstream, ctx)) {
            out.push({
                ...source,
                /*
                 * ★ 2026-11-24 改为**来源自己的口优先**。
                 *
                 * 原来连线优先（`conn.fromPort || source.fromPort`）：
                 *   直连时两者本来就一致，没问题；但**组线**不是 ——
                 *   组卡是容器，没有自己的端口语义，用户画一条「组 → 下游」的线时
                 *   `fromPort` 可能被标成 image（实测：组里图片产出的 rows 被标成 image，
                 *   见 2026-11-24 的 KS1315 画布诊断 `b9d00224@image`）。
                 *   于是「这份数据从哪个口出来」这个字段被污染成组线的口。
                 *
                 * 字段定义就是「从产出者哪个口出来」→ 必须由产出者说了算。
                 * 目前没有任何代码读取 FlowSource.fromPort（读 .fromPort 的地方
                 * 全是 ConnectionModel / 画线 UI），所以这个修正不改变现有行为，
                 * 只是把契约修回自洽，避免以后有人读它时被组线误导。
                 */
                fromPort: String(source.fromPort || conn.fromPort || ""),
                // 落在接收方的哪个入口（端口契约据此过滤）
                toPort: String(conn.toPort ?? ""),
            });
        }
    }
    return out;
}

/**
 * 从一份**已收集好的来源快照**里筛出"接在某个入口端口上的"（唯一判定处）。
 *
 * 为什么单独一个函数：派生器（derivers）由引擎传入手快照，不该回头重扫连线
 * （那会让"哪些源存在"出现第二份事实）。UI/算法没有快照时才用下面的 sourcesAtPort。
 */
export function sourcesOfPort(sources: readonly FlowSource[], portId: string): FlowSource[] {
    return sources.filter((s) => String(s.toPort ?? "") === portId);
}

/**
 * **取接在某个入口端口上的全部上游数据** —— 读取端标准入口（2026-11-11 第 2 步）。
 *
 * 用户口径（D2 定稿）：「上游是数据源，下游只接上游数据、按自己角色规则处理数据，然后交给下游，
 * **不做其他判断**（是否重复、是否有其他问题）。」
 *
 * 所以这里只做一件事：**按口取，全给**。不去重、不取舍、不告警。
 */
export function sourcesAtPort(
    nodes: readonly NodeModel[],
    connections: readonly ConnectionModel[],
    nodeId: string,
    producers: ReadonlyMap<string, SourceProducer>,
    portId: string,
): FlowSource[] {
    return sourcesOfPort(collectInboundSources(nodes, connections, nodeId, producers), portId);
}

/**
 * **同一语义数据的多个入口口，合并取数**（2026-11-14 端口语义合并的第 1 步）。
 *
 * 背景（用户实测暴露的混乱）：排版卡曾按"来源节点类型"分口
 * （rows←核对表、sheet←用料表），但两种表本来就是**同一套 12 列行**
 * （flow/derivers/sheet.ts:17 原话），口名把内部路由（一维/二维）泄露成了
 * 用户必须理解的连线规则 —— 连错口就没数据。
 *
 * 目标形态是合成一个「排样数据」口；过渡期老画布的连线 toPort 还写着 "sheet"，
 * 所以所有读取方统一走这里：**取几个口的并集，按来源身份去重**。
 * 去重键不含 toPort —— 同一张表同时连两个口时只算一次（否则会重复计件数）。
 *
 * ⚠ 这是过渡机制：第 2 步（摘掉 sheet 口、UI 只留 rows）完成后仍要保留本函数，
 *   因为老画布数据里的 toPort:"sheet" 不会自己消失。
 */
export function sourcesOfPorts(sources: readonly FlowSource[], portIds: readonly string[]): FlowSource[] {
    const wanted = new Set(portIds);
    const seen = new Set<string>();
    const out: FlowSource[] = [];
    for (const s of sources) {
        if (!wanted.has(String(s.toPort ?? ""))) continue;
        /**
         * ★身份键**不含 fromPort**（2026-11-14）。
         *   原来这里含 fromPort，而注释只声明了"不含 toPort" —— 一旦 producer 填上真实
         *   fromPort（本轮同时在做），"同一张表从不同输出口连过来"就不再合并，
         *   后果正是本函数当初要避免的事：**重复计件数**。
         *   原则：来源身份 = 哪个节点的哪条线的哪种数据，**与走哪个口无关**。
         */
        const key = `${s.fromNodeId}|${s.sourceKind}|${s.identity}`;
        if (seen.has(key)) continue;
        seen.add(key);
        out.push(s);
    }
    return out;
}

/** 合并版的直接取数入口（与 sourcesAtPort 同构，只是多口并集）*/
export function sourcesAtPorts(
    nodes: readonly NodeModel[],
    connections: readonly ConnectionModel[],
    nodeId: string,
    producers: ReadonlyMap<string, SourceProducer>,
    portIds: readonly string[],
): FlowSource[] {
    return sourcesOfPorts(collectInboundSources(nodes, connections, nodeId, producers), portIds);
}

/**
 * 排版卡的「排样数据」口清单：rows（新，唯一正门）+ sheet（旧，仅为老画布兼容）。
 * 所有排版读取方都用这一个常量 —— 将来摘口时只改这一处。
 */
export const LAYOUT_ROW_PORTS = ["rows", "sheet"] as const;

/** 节点类型（`infinite-canvas.review` → `review`）*/
export function nodeTypeOf(node: NodeModel): string {
    return String(node.nodeType || "").split(".").pop() ?? "";
}

/**
 * 两份来源集合是否等价（按"来源节点 + 种类 + 身份"比较，顺序无关）
 *
 * ★2026-11-14：键里去掉 fromPort —— 与 sourcesOfPorts 同一原则：
 *   **端口不是身份**。否则同一份数据换个口连过来会被判成"来源变了"，
 *   引发无意义的重算（还会让"来源没变"这件事在两处判得不一致）。
 */
export function sameSourceSet(a: readonly FlowSource[], b: readonly FlowSource[]): boolean {
    if (a.length !== b.length) return false;
    const key = (s: FlowSource) => `${s.fromNodeId}|${s.sourceKind}|${s.identity}`;
    const setA = new Set(a.map(key));
    return b.every((s) => setA.has(key(s)));
}

/** 来源指纹（纯比较用；同一集合永远同一串）—— 同样不含端口 */
export function sourcesKeyOf(sources: readonly FlowSource[]): string {
    return sources
        .map((s) => `${s.fromNodeId}|${s.sourceKind}|${s.identity}`)
        .sort()
        .join("\n");
}
