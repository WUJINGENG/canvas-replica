/**
 * flow/queries.ts —— 卡片层用的**只读查询**（不写任何数据）。
 *
 * 为什么单独一个文件：
 *   卡片（contourNode / SheetBizNode / reviewNode ...）需要显示"我现在接到了什么"，
 *   但它们**不该自己扫连线**（那会变成第三套"取上游"）。所以统一问这里。
 *
 * 这里所有数据都来自 flow/source.collectInboundSources（唯一实现），
 * 卡片拿到的就是"数据流动层看到的同一份上游"。
 */
import type { NodeModel } from "../../nodes/nodeModel";
import { COL } from "../reviewRows";
import type { ConnectionModel } from "../../nodes/demoConnections";
import type { ReviewRow } from "../reviewRows";
import type { PartRow } from "../rowParts";
import { businessOf } from "../types";
import { filterBuckets, isExcluded, pickRows, type RowSelection } from "../layout/buckets";
import { framesKeyOf } from "../contour/frames";
import type { BusinessContourSource } from "../types";
import {
    materialKindOf,
    parseRemarkParams,
    materialDescOf,
    bucketKeyOf,
    isNestable2D,
} from "../layout/materialRules";
import {
    collectInboundSources,
    nodeTypeOf,
    sourcesAtPort,
    sourcesAtPorts,
    LAYOUT_ROW_PORTS,
    type FlowSource,
} from "./source";
import { partShapeOf, type SizeCheck } from "../contour/export/geometry";
import { rowSizeRefOf } from "../contour/row-binding";
import type { ContourData } from "../contour/algo/contourPipeline";
import { SOURCE_PRODUCERS } from "./producers";

/** 某节点当前的全部上游原始数据 */
export function sourcesOfNode(
    nodes: readonly NodeModel[],
    connections: readonly ConnectionModel[],
    nodeId: string,
): FlowSource[] {
    return collectInboundSources(nodes, connections, nodeId, SOURCE_PRODUCERS);
}

/**
 * 某节点**某个入口端口**上的全部上游数据 —— 业务读取端的标准入口（2026-11-11 第 2 步）。
 *
 * 为什么要有这一层：UI/算法不该直接 import producer 注册表（会形成循环依赖），
 * 与 sourcesOfNode 同一个理由、同一个位置。读取口径唯一实现在 flow/source.ts。
 *
 * 口径（D2）：按口取、全给；不判重、不取舍、不告警。
 */
export function sourcesAtPortOf(
    nodes: readonly NodeModel[],
    connections: readonly ConnectionModel[],
    nodeId: string,
    portId: string,
): FlowSource[] {
    return sourcesAtPort(nodes, connections, nodeId, SOURCE_PRODUCERS, portId);
}

/** 多口并集版（排版「排样数据」= rows + 旧 sheet；见 source.ts:LAYOUT_ROW_PORTS）*/
export function sourcesAtPortsOf(
    nodes: readonly NodeModel[],
    connections: readonly ConnectionModel[],
    nodeId: string,
    portIds: readonly string[],
): FlowSource[] {
    return sourcesAtPorts(nodes, connections, nodeId, SOURCE_PRODUCERS, portIds);
}

/** 一组行：同一个真身（图片/DXF/变换/表格自有行）的行 + 真身在本节点 image 口上的底图路径 */
export type RowsGroup = {
    /** 真身节点 id（FlowSource.ownerNodeId）*/
    ownerNodeId: string;
    /** 给人看的组名（真身卡片标题；没有标题退回底图文件名）*/
    title: string;
    /** 真身作为底图连进来时的路径（= 帧的 source.path）；真身不是本节点底图 → 空串 */
    imagePath: string;
    /** 这一组的行（rid 去重，保持来源顺序）；带零件身份（拆分行合件用，见 business/rowParts.ts）*/
    rows: PartRow[];
};

/**
 * 把 rows 类来源**按真身分组**（轮廓绑定下拉 / 自动配对的唯一归属判定）。
 *
 * ★ 2026-11-24 替换原 rowsContextOf（它只取"第一张带行的表"和"第一张图"，
 *   组线连 2 图 2 表时 12 行只剩 5 行，第二张图永远不配对）。
 *
 * 口径：
 *   · 全收：每个真身一组，不丢任何一张表/图。
 *   · 同一真身被多处报出（图片自己的 rows + 核对表投影 + 用料表投影）时**只取一个产出者**：
 *     优先投影表（用户在表里改过的才是要绑的那一份，与旧实现"取表的行"同口径），
 *     其次真身自己；否则同一行会以不同 rid 出现两次（用料表 rid 是 `s-<表>-<行>`）。
 *   · 底图路径只认本节点收到的 image 来源（2026-11-16 口径：底图不穿透）。
 */
export function rowsGroupsOf(nodes: readonly NodeModel[], sources: readonly FlowSource[]): RowsGroup[] {
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const byOwner = new Map<string, FlowSource[]>();
    for (const s of sources) {
        if (s.sourceKind !== "rows") continue;
        const owner = String(s.ownerNodeId || s.fromNodeId);
        const list = byOwner.get(owner);
        if (list) list.push(s);
        else byOwner.set(owner, [s]);
    }
    const groups: RowsGroup[] = [];
    for (const [owner, list] of byOwner) {
        const producer = list.find((s) => s.fromNodeId !== owner)?.fromNodeId ?? owner;
        const seen = new Set<string>();
        const rows: PartRow[] = [];
        for (const s of list) {
            if (s.fromNodeId !== producer) continue;
            const payload = s.payload as { rid?: string; c?: string[]; box?: number[]; partKey?: string; partInferred?: boolean };
            const rid = String(payload.rid ?? s.identity);
            if (!rid || seen.has(rid)) continue;
            seen.add(rid);
            rows.push({
                rid,
                c: (payload.c ?? []).slice(),
                ...(Array.isArray(payload.box) && payload.box.length === 4 ? { box: payload.box as ReviewRow["box"] } : {}),
                ...(payload.partKey ? { partKey: String(payload.partKey) } : {}),
                ...(payload.partInferred ? { partInferred: true } : {}),
            });
        }
        if (!rows.length) continue;
        /*
         * ★ 2026-11-16 口径定稿（用户）：**底图只是底图，不穿透。**
         *   原来这里穿透到上游找图（baseImagePathOf），实测会把**图纸文件**当底图：
         *   dxf→review→sheet→（rows 口）→轮廓卡，于是 4 张画布各多出一个
         *   path=`….dxf`、轮廓 0 条的空壳帧，而连线表里 `dxf→轮廓卡` 是 0 条。
         *   现在只认本节点收到的 image 来源 —— 与 derivers/contour.ts 建帧的来源同一份，
         *   所以 extract.ts 按 `frame.source.path === group.imagePath` 归属必然对得上。
         * ★ 2026-11-24：多图不再"只认第一张"—— 每组找**它自己**那张底图。
         */
        const imagePath = String(sources.find((s) => s.sourceKind === "image" && s.fromNodeId === owner)?.identity ?? "");
        const title = String(byId.get(owner)?.title ?? "").trim() || imagePath.split(/[\\/]/).pop() || "行数据";
        groups.push({ ownerNodeId: owner, title, imagePath, rows });
    }
    return groups;
}

/** 轮廓卡：当前帧来源（用于展示/比对）*/
export function contourSourcesOf(sources: readonly FlowSource[], nodes: readonly NodeModel[]): BusinessContourSource[] {
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const out: BusinessContourSource[] = [];
    const seen = new Set<string>();
    for (const s of sources) {
        let source: BusinessContourSource | null = null;
        if (s.sourceKind === "image") {
            source = {
                nodeId: s.fromNodeId,
                path: s.identity,
                mimeType: String((s.payload as { mimeType?: string }).mimeType ?? "image/png"),
            };
        } else if (s.sourceKind === "rows") {
            const review = byId.get(s.fromNodeId);
            const path = String(
                (businessOf(review ?? ({} as never)) as { sync?: { fromSha?: string } } | undefined)?.sync?.fromSha ?? "",
            );
            if (path) {
                source = {
                    nodeId: s.fromNodeId,
                    path,
                    mimeType: String(
                        (businessOf(review ?? ({} as never)) as { attachment?: { mimeType?: string } } | undefined)
                            ?.attachment?.mimeType ?? "image/png",
                    ),
                };
            }
        }
        if (!source || seen.has(source.path)) continue;
        seen.add(source.path);
        out.push(source);
    }
    return out;
}

/**
 * 轮廓卡：上游换过底图、但轮廓还指着旧图 → 只提示不重跑（用户 2026-11-08 裁定）。
 * 判据：节点里记的帧来源指纹 ≠ 当前来源指纹。
 */
export function contourMismatchOf(
    node: NodeModel | null | undefined,
    nodes: readonly NodeModel[],
    connections: readonly ConnectionModel[],
    contourNodeId: string,
): { storedPath: string; currentPath: string } | null {
    const storedKey = String(businessOf(node ?? ({} as never))?.contour?.framesKey ?? "");
    if (!storedKey) return null; // 从来没连过 → 不是"换了"
    const sources = contourSourcesOf(sourcesOfNode(nodes, connections, contourNodeId), nodes);
    if (!sources.length) return null; // 线被删了走另一条路径
    const nextKey = framesKeyOf(sources);
    if (nextKey === storedKey) return null;
    return {
        /**
         * 把指纹还原成"人看的路径"。
         * 新格式是 JSON 数组（['a.png','b.png']）；旧格式是 NUL 分隔（a.png\0b.png，已废弃）。
         * 这里两种都认 —— 老画布里存的是旧格式，不能因为它显示不出来。
         */
        storedPath: (() => {
            if (!storedKey) return "";
            if (storedKey.startsWith("[")) {
                try {
                    const arr = JSON.parse(storedKey) as unknown;
                    if (Array.isArray(arr)) return arr.map((x) => String(x)).join(" + ");
                } catch {
                    /* 落到下面的旧格式 */
                }
            }
            return storedKey.split("\u0000").join(" + ");
        })(),
        currentPath: sources.map((s) => s.path).join(" + "),
    };
}

/**
 * 哪些图片节点"该去识别"（纯数据判断，界面层直接用）。
 *
 * 判据（四条同时满足）：
 *   ⓪ 它**不是产品主图**（role = "product"）—— 产品主图只是"这张产品长什么样"的参照图，
 *     它的行数据来自**评审报告解析**（后端一次解析出 7 项，含主图内嵌图），
 *     不是来自把主图再喂一遍视觉模型。用户 2026-11-12 实测指出：上传主图也触发了提取，
 *     那是多花一次模型调用、且提出来的是产品照片的"零件行"（本来就是报告里有的东西）。
 *     要识别的是**图纸**（模板图片 / DXF 那条链）。
 *   ① 它能产出 image 形态（= 带附件的图片节点，按注册表判断，不硬编码类型）
 *   ② 它还没有任何 rows 形态（= 真身里没有识别结果）
 *   ③ 它**不在调用方给的"忙碌集合"里**
 *
 * ★ 为什么第 ③ 条由调用方给（而不是读 node.run）：
 *   识别状态现在是**界面内存态**（进度条），不再写节点、不落库 ——
 *   所以"这张图正在跑 / 刚失败别自动重试"只有界面知道，判断权在它手里。
 *
 * @param skipNodeIds 界面侧认为"别再自动发起"的节点（在跑 / 排队 / 已失败等用户点重提取）
 */
export function imagesNeedingRecognition(
    nodes: readonly NodeModel[],
    skipNodeIds: ReadonlySet<string> = new Set(),
): { nodeId: string; imagePath: string }[] {
    const out: { nodeId: string; imagePath: string }[] = [];
    for (const node of nodes) {
        if (skipNodeIds.has(node.id)) continue;
        /* ⓪ 产品主图不参与识别（见上方判据）*/
        if (businessOf(node)?.role === "product") continue;
        const produce = SOURCE_PRODUCERS.get(nodeTypeOf(node));
        if (!produce) continue;
        const sources = produce(node);
        const image = sources.find((s) => s.sourceKind === "image");
        if (!image) continue; // 没附件 → 还没东西可识别
        if (sources.some((s) => s.sourceKind === "rows")) continue; // 已经有结果
        out.push({ nodeId: node.id, imagePath: image.identity });
    }
    return out;
}

/**
 * 本节点上游的"图片来源节点"id（只找 id，不读状态）。
 *
 * 用途：核对表要显示识别进度，而**进度是界面内存态、按节点 id 存**（在生产方 = 图片节点上）。
 * 这里只负责回答"我上游那张图是谁"，状态由调用方去 recognizeState 里取。
 *
 * @returns 第一个能产出 image 形态的上游节点 id；没有则 null
 */
export function upstreamImageIdOf(
    nodes: readonly NodeModel[],
    connections: readonly { from: string; to: string }[],
    nodeId: string,
): string | null {
    const byId = new Map(nodes.map((n) => [n.id, n]));
    for (const conn of connections) {
        if (conn.to !== nodeId) continue;
        const upstream = byId.get(conn.from);
        if (!upstream) continue;
        const produce = SOURCE_PRODUCERS.get(nodeTypeOf(upstream));
        if (!produce) continue;
        if (produce(upstream).some((x) => x.sourceKind === "image")) return upstream.id;
    }
    return null;
}


/** 排版里的一个零件（= 核对表一行 + 匹配到的几何）*/
export type LayoutPart = {
    /** 行身份（核对表行 rid；反写利用率、画布还原都靠它）*/
    rid: string;
    /** 子部件名称（= DXF 裁片的 pieceName，几何按它匹配）*/
    name: string;
    /** 尺寸（显示用，原样字串）*/
    size: string;
    /** 数量（生产套数会再乘）*/
    qty: number;
    /** 几何（mm 点集）；null = 这行没匹配到几何（不能排）*/
    points: Array<[number, number]> | null;
    /** 几何内容身份（DXF 的 pieceKey；画布还原/去重用）*/
    pieceKey?: string;
    /**
     * ★ 2026-11-24 缺几何的原因（points 为 null 时才有）—— 给红点提示用，不参与任何计算。
     *   hidden  = 有轮廓绑着这一行，但轮廓被隐藏（隐藏的轮廓不进排样）
     *   unbound = 几何来自轮廓，但没有轮廓绑定这一行
     *   noMatch = 只有 DXF，按「子部件名称」没对上
     *   uncalibrated = ★ GB-16 绑着轮廓，但本图没校准、行里也读不出尺寸 → 不知道多大，不能排（绝不把像素当 mm）
     *   conflict = ★ GB-16 P2 匹配到多份几何、还没选用哪一份（见 conflict）
     */
    missingReason?: "hidden" | "unbound" | "noMatch" | "uncalibrated" | "conflict";
    /**
     * ★ GB-16 几何尺寸与行尺寸的核对（只有轮廓几何才有；DXF 本身就是 mm，不核对）。
     *   超出容差只**标出来**，照常按几何排（几何是尺寸唯一来源）。
     */
    sizeCheck?: SizeCheck | null;
    /**
     * ★ GB-16 P2 几何冲突（用户 D3：标冲突，我选一条）：同一个零件匹配到多份几何
     *   （几条轮廓绑同一行 / 同零件，或 DXF 里同名裁片多于一个）。
     *   picked 为空 = 还没选 → 这件**不排**（missingReason = conflict，不按数组顺序偷偷挑一条）；
     *   选择存在排版卡自己的 business.layout.geometryPick[key]。
     */
    conflict?: { key: string; options: Array<{ id: string; label: string }>; picked?: string };
};

/**
 * 一个**桶**（= 一组待排；一组一料，不同材料不混排）。
 *
 * ★ 2026-11-11 分桶键改成 **类别 + 名称 + 物料描述**（用户定稿）。
 *   只用「类别」会把不同名称/不同板规格的行混进一个桶 —— 那不是同一种料，
 *   排出来的张数和利用率都不对。物料描述由 layout/materialRules.ts 的 materialDescOf 产出
 *   （板材 = 板规格*厚度、海绵 = 2000*v1*厚、其余 = 备注解析出的描述）。
 */
export type LayoutGroup = {
    /** 桶身份（类别|名称|描述；用作 results 的键）*/
    key: string;
    /** 分类名（核对表「类别」列；空则「未分类」）*/
    category: string;
    /** 物料名称（核对表「名称」列，如 9MM / 25D）*/
    name: string;
    /** 物料描述（备注解析出的规格，见 materialDescOf）*/
    desc: string;
    parts: LayoutPart[];
    /**
     * ★ 2026-11-24：这个桶的**原始 12 列行，带行身份**（按 rid 去重；一行拆成多个 part 也只收一次）。
     *
     * 为什么要它：`parts` 只留了 rid/name/size/qty，而算用量账本要全部 12 列。
     * 为什么带 rid：账本按 rid 对应（usageLedger.ts 不变量①），也用于按本次送排的行过滤（不变量②）。
     * ⚠ 这里是**整桶**的行，不随行勾选裁剪 —— 裁剪发生在 EditorStage.startNesting 里
     *   （ledgerRequestOf(group.rows, 本次送排的 rid)），保证只有"真正送排"的行进账本。
     */
    rows: { rid: string; c: string[] }[];
    /** 总件数（含数量）*/
    totalQty: number;
    /** 缺几何的件数（>0 时这组不能直接排）*/
    missingGeo: number;
};

export type LayoutModel = {
    groups: LayoutGroup[];
    /**
     * 被用户排除的桶（2026-11-14）。
     * 只给卡片渲染成"灰态可恢复"；**不参与排样、不参与反推** ——
     * 那些消费方只吃 groups。"是否参与"的判定只此一处（layoutModelOf）。
     */
    excludedGroups: LayoutGroup[];
    /**
     * ★ 2026-11-15：行勾选器专用 —— 已按桶排除过滤，但**零件未裁剪**。
     *   只有勾选 UI 能读它；任何计算（排样、反推、画布）都必须吃 `groups`。
     */
    pickerGroups: LayoutGroup[];
    /**
     * 没进二维排样的行统计（2026-11-14）。
     *   wood     —— 木方走一维，二维不排（不是丢失，是换条路）
     *   unnested —— 非排样料种（五金/杂项：螺丝、枪钉、拉手、脚…），压根不排
     * 卡片必须显示它：静默丢数据比跳过滤更糟（用户只会看到"数据变少了"）。
     */
    skippedRows: { wood: number; unnested: number };
    /**
     * ★ 2026-11-16：上游轮廓里**未绑定核对表行**的条数。
     *   口径（用户选「严」）：没有 partRowId 的轮廓不进排样 —— 它不知道自己是哪个零件，
     *   拿名称去猜会造成"看起来排了、其实身份没绑"的假成功。
     *   卡片必须显示它：静默少零件比报错难查。
     */
    unboundContours: number;
    /**
     * ★ GB-16 P2 绑的是**别的表的行**的轮廓（partRowId 非空，但不在本卡收到的行里），按轮廓卡分组。
     *   它们不参与排版；以前不计数，用户以为都进了排版。只用本卡口上收到的数据算，不穿透。
     */
    foreignContours: Array<{ nodeId: string; count: number }>;
    /** 有没有收到行数据（核对表）*/
    hasRows: boolean;
    /** 有没有收到几何（DXF 裁片 / 轮廓）*/
    hasGeometry: boolean;
    /** 几何来源类型，供卡片提示 */
    geometryFrom: "none" | "dxf" | "contour" | "mixed";
};

/**
 * ★ GB-16 P2 绑的是别的表的行的轮廓（按轮廓卡计数）。
 *   本卡没收到任何行时不算（那是「没接表」，卡上另有提示），避免把全部轮廓都报成外表。
 */
function foreignContoursOf(
    bound: ReadonlyArray<{ nodeId: string; rid: string }>,
    rowKeys: ReadonlySet<string>,
    hasRows: boolean,
): Array<{ nodeId: string; count: number }> {
    if (!hasRows) return [];
    const byNode = new Map<string, number>();
    for (const b of bound) if (!rowKeys.has(b.rid)) byNode.set(b.nodeId, (byNode.get(b.nodeId) ?? 0) + 1);
    return [...byNode].map(([nodeId, count]) => ({ nodeId, count }));
}

/**
 * 排版派生模型：**分类 → 零件列表**。
 *
 * 口径（用户 2026-11-09）：
 *   · 数据（分类/名称/尺寸/数量/行身份）来自**核对表**的行 —— 线只传数据
 *   · 几何（点集 mm）来自 **DXF 节点**（parts）或**轮廓节点**（parts）
 *   · 匹配键 = 子部件名称（DXF 的 pieceName 就是写进核对表「子部件名称」列的那个值）
 *
 * ★ 全部是派生数据，**不写节点**：断线后自然消失，不需要任何清理代码。
 */
export function layoutModelOf(
    nodes: readonly NodeModel[],
    connections: readonly ConnectionModel[],
    nodeId: string,
): LayoutModel {
    /*
     * ★ 2026-11-11 第 2 步：按**端口**取源，不再"把该节点所有入线混在一起"。
     *   二维排版的两类输入本来就在两个不同的口上：
     *     rows  口 ← 核对表（行数据，用来分桶）
     *     parts 口 ← DXF / 轮廓（几何，用来把行匹配到片名）
     *   混着取会导致"接到 parts 口上的行也被当成行数据"这种串味。
     */
    /*
     * 行数据取「排样数据」口（rows + 旧 sheet 并集，按身份去重）。
     * 2026-11-14 端口语义合并：核对表与用料表本来就是同一套 12 列行，
     * 连线落在哪个口都该出数据 —— 一维/二维由**类别**路由，不由端口路由。
     */
    const rowSources = sourcesAtPortsOf(nodes, connections, nodeId, LAYOUT_ROW_PORTS);
    const geoSources = sourcesAtPortOf(nodes, connections, nodeId, "parts");

    /* ① 几何索引：片名 → 点集（DXF 优先；轮廓的像素坐标暂不换算，见下）*/
    /** ★ GB-16 P2：同名多份都收（不再第一条胜出），多于一份 = 冲突，由用户选 */
    type DxfGeo = { id: string; label: string; points: Array<[number, number]>; pieceKey?: string };
    const geoByName = new Map<string, DxfGeo[]>();
    /**
     * ★ 行身份 → 几何（轮廓专用，2026-11-11）。
     *
     * 为什么需要第二张索引：轮廓的 label 默认是"轮廓 1/2/…"、partName 常为空，
     *   按名称匹配 100% 对不上核对表 → 全部 missingGeo。
     *   而每条轮廓都记着它绑定的**核对表行身份**（partRowId，见 contour/row-binding.ts），
     *   用它匹配才是可靠的。★ GB-16 P2：断线不再清 partRowId —— 指向本卡没有的行的轮廓记进 foreignContours。
     *   同一行身份的轮廓**全收**（不再第一条胜出），多于一条 = 冲突，由用户选。
     */
    type ContourGeo = { contour: ContourData; mmPerPx: number };
    const geoByRid = new Map<string, ContourGeo[]>();
    /** 绑了行身份的轮廓（按轮廓卡），行收齐后用来数「绑的是别的表的行」*/
    const boundContours: Array<{ nodeId: string; rid: string }> = [];
    let sawDxf = false;
    let sawContour = false;
    /** ★ 2026-11-16：未绑定行身份的轮廓条数（它们不参与排样，必须报给界面）*/
    let unboundContours = 0;
    /** ★ 2026-11-24：被**隐藏**但绑着行的轮廓的行身份（只用于说明缺几何的原因）*/
    const hiddenRids = new Set<string>();
    for (const s of geoSources) {
        if (s.sourceKind === "dxf") {
            const payload = s.payload as { parts?: Array<{ pieceName?: string; points?: Array<[number, number]> }> };
            (payload.parts ?? []).forEach((part, i) => {
                const name = String(part?.pieceName ?? "").trim();
                const points = part?.points;
                if (!name || !Array.isArray(points) || points.length < 3) return;
                const list = geoByName.get(name) ?? [];
                list.push({ id: `dxf:${s.fromNodeId}:${s.identity}:${i}`, label: `${name}（DXF 第 ${i + 1} 片）`, points });
                geoByName.set(name, list);
            });
            if ((payload.parts ?? []).length) sawDxf = true;
        } else if (s.sourceKind === "parts") {
            /*
             * ★ GB-16 轮廓 → 零件：这里**只建索引**（行身份 → 轮廓 + 本图校准），
             *   真实 mm 形状在下面按行算 —— 不校准时比例要用**这一行的尺寸**定（contour/export/geometry.partShapeOf，
             *   与导出 DXF、轮廓卡核对同一个函数；旧的 layout/contourParts 按宽缩放那套已删）。
             */
            const payload = s.payload as { mmPerPx?: number; contours?: ContourData[] };
            const mmPerPx = Number(payload.mmPerPx) || 0;
            let unboundHere = 0;
            let seen = 0;
            for (const c of payload.contours ?? []) {
                if (!c) continue;
                const rid = String(c.partRowId ?? "").trim();
                if (c.visible === false) {
                    if (rid) hiddenRids.add(rid);
                    continue; // 页面上隐藏的不参与排样
                }
                if (!Array.isArray(c.points) || c.points.length < 3) continue;
                seen += 1;
                /* 行身份索引：核对表行的 rid → 这条轮廓（唯一可靠匹配）*/
                if (rid) {
                    const list = geoByRid.get(rid) ?? [];
                    list.push({ contour: c, mmPerPx });
                    geoByRid.set(rid, list);
                    boundContours.push({ nodeId: s.fromNodeId, rid });
                }
                /*
                 * ★ 2026-11-16 口径定稿（用户选「严」）：**轮廓不按名称回退进排样。**
                 *   按名称撞上会"看起来绑好了，实际没绑"（aiRead.ts:513：改名后反查就断）。
                 *   只认行身份：没绑定 = 不参与排样，并且把条数报给界面（不静默少东西）。
                 *   ⚠ DXF 那条路仍然按 pieceName 匹配 —— DXF 裁片的 pieceName 本来就是「子部件名称」列的值。
                 */
                if (!rid) unboundHere += 1;
            }
            unboundContours += unboundHere;
            if (seen) sawContour = true;
        }
    }

    /*
     * ② 行来源 → 按 **类别 + 名称 + 物料描述** 分桶（用户 2026-11-11 定稿）。
     *
     * 为什么不是只按类别：同一类别下不同名称（9MM / 12MM）或不同板规格
     *   是**不同种料**，混在一个桶里排出来的张数与利用率都会失真。
     * 物料描述由 materialDescOf 产出（它按类别走不同规则：板材看板规格+厚度、
     *   海绵看 2000*v1*厚、其余取备注解析结果）—— 那是引擎的口径，搬自后端。
     */
    /* 本卡自己的用户设定（排除桶 / 行勾选 / ★ GB-16 P2 冲突时选用哪份几何）*/
    const self = nodes.find((n) => n.id === nodeId);
    const selfBiz = businessOf(self ?? ({} as never))?.layout;
    const geometryPick = selfBiz?.geometryPick ?? {};
    /** 本卡收到的行身份（rid ∪ partKey）—— 数「绑的是别的表的行」的轮廓用 */
    const rowKeys = new Set<string>();
    /** 按「桶键 + 行 rid」去重用的集合（见下方 group.rows 收集）*/
    const seenRowRids = new Set<string>();
    const groups = new Map<string, LayoutGroup>();
    let hasRows = false;
    /* 没进二维排样的行统计（木方走一维；其余是五金/杂项，压根不排）—— 给卡片提示用 */
    const skipped = { wood: 0, unnested: 0 };
    for (const s of rowSources) {
        if (s.sourceKind !== "rows") continue;
        hasRows = true;
        const payload = s.payload as { rid?: string; c?: string[]; partKey?: string };
        const cells = payload.c ?? [];
        const rid = String(payload.rid ?? s.identity);
        /* ★ 2026-11-24 零件身份：拆分出来的行（4+2）共用原行那条轮廓的几何，数量各算各的 */
        const partKey = String(payload.partKey ?? "").trim();
        rowKeys.add(rid);
        if (partKey) rowKeys.add(partKey);
        const category = String(cells[COL.category] ?? "").trim() || "未分类";
        const name = String(cells[COL.name] ?? "").trim();
        /* 子部件名称：用来匹配几何（DXF 的 pieceName 写在这一列）*/
        const partName = String(cells[COL.subPart] ?? "").trim();
        const size = String(cells[COL.size] ?? "").trim();
        const qty = Math.max(1, Math.round(Number(cells[COL.qty]) || 1));

        /* 物料描述：按备注解析（系数/板规格都从这条路来，必须与反推利用率同源）*/
        const remark = String(cells[COL.remark] ?? "");
        const kind = materialKindOf(category);
        /*
         * ★ 二维只用**能排的料种**（2026-11-14，白名单见 materialRules.isNestable2D）。
         *   · 木方（wood）→ 走一维（条状料按长度算），二维里只会变永缺几何的假桶
         *   · 五金/杂项（generic：螺丝、打孔枪钉、拉手、脚…）→ 压根不该进排样
         * ★但**不能静默丢**：跳过的行数要统计出来给卡片显示，
         *   否则用户只会看到"数据变少了"却不知道为什么（比不跳更糟）。
         */
        if (!isNestable2D(kind)) {
            if (kind === "wood") skipped.wood += 1;
            else skipped.unnested += 1;
            continue;
        }
        const rp = parseRemarkParams(remark, category);
        const desc = materialDescOf(kind, cells, rp);
        const key = bucketKeyOf(category, name, desc);

        /*
         * 几何匹配顺序（2026-11-11）：
         *   ① **行身份**（rid）—— 轮廓绑定的行，最可靠
         *   ①' **零件身份**（partKey）—— 拆分行：轮廓绑的是零件（原行 rid），兄弟行按它拿同一份几何
         *   ② **子部件名称**（partName）—— DXF 的 pieceName 写在这一列
         * 都没有 → 该行算缺几何（不猜）
         */
        /*
         * ★ GB-16 P2 候选几何：轮廓按 rid 与 partKey 收齐（同一条轮廓只算一次），没有轮廓才按名称找 DXF。
         *   多于一份 = 冲突：用户选过（geometryPick[零件身份]）就用选中的，没选就**不排**（不按顺序偷偷挑）。
         *   拆分行共用零件身份做键 → 选一次，同零件的几行一起生效。
         */
        const contourCands = [...(geoByRid.get(rid) ?? []), ...(partKey && partKey !== rid ? geoByRid.get(partKey) ?? [] : [])].filter(
            (g, i, arr) => arr.findIndex((x) => x.contour.id === g.contour.id) === i,
        );
        const dxfCands = contourCands.length ? [] : partName ? geoByName.get(partName) ?? [] : [];
        const options = contourCands.length
            ? contourCands.map((g) => ({ id: `contour:${g.contour.id}`, label: String(g.contour.label || g.contour.partName || g.contour.id) }))
            : dxfCands.map((g) => ({ id: g.id, label: g.label }));
        const pickKey = partKey || rid;
        const pickedId = options.length > 1 ? options.find((o) => o.id === geometryPick[pickKey])?.id : options[0]?.id;
        const conflict = options.length > 1 ? { key: pickKey, options, ...(pickedId ? { picked: pickedId } : {}) } : undefined;
        const byRid = contourCands.find((g) => `contour:${g.contour.id}` === pickedId);
        const byName = dxfCands.find((g) => g.id === pickedId);
        /* 轮廓 → 真实形状：本图校准优先，否则按**这一行**的尺寸长边定比例，再核对短边 */
        const shaped = byRid ? partShapeOf(byRid.contour, { mmPerPx: byRid.mmPerPx, ref: rowSizeRefOf(cells) }) : null;
        const hit: { points: Array<[number, number]>; pieceKey?: string } | undefined = shaped
            ? shaped.ok
                ? { points: shaped.shape.outer.map((p) => [p.x, p.y] as [number, number]) }
                : undefined
            : byName;

        let group = groups.get(key);
        if (!group) {
            group = { key, category, name, desc, parts: [], rows: [], totalQty: 0, missingGeo: 0 };
            groups.set(key, group);
        }
        /* ★ 2026-11-24：收原始 12 列行（按 rid 去重；一行因拆分展开成多个 part 时只收一次）*/
        if (!seenRowRids.has(`${key}\u0000${rid}`)) {
            seenRowRids.add(`${key}\u0000${rid}`);
            group.rows.push({ rid, c: cells.slice() });
        }
        group.parts.push({
            rid,
            name,
            size,
            qty,
            points: hit ? hit.points : null,
            ...(hit?.pieceKey ? { pieceKey: hit.pieceKey } : {}),
            ...(shaped?.ok ? { sizeCheck: shaped.shape.check } : {}),
            ...(conflict ? { conflict } : {}),
            ...(hit
                ? {}
                : {
                      missingReason:
                          conflict && !conflict.picked
                            ? ("conflict" as const)
                            : shaped && !shaped.ok && shaped.reason === "uncalibrated"
                            ? ("uncalibrated" as const)
                            : hiddenRids.has(rid) || (partKey && hiddenRids.has(partKey))
                              ? ("hidden" as const)
                              : sawContour
                                ? ("unbound" as const)
                                : ("noMatch" as const),
                  }),
        });
        group.totalQty += qty;
        if (!hit) group.missingGeo += 1;
    }

    const geometryFrom: LayoutModel["geometryFrom"] =
        sawDxf && sawContour ? "mixed" : sawDxf ? "dxf" : sawContour ? "contour" : "none";

    /*
     * 用户排除的桶（2026-11-14）：在**唯一 owner** 这里分两份返回。
     *   groups         = 参与排样/反推的桶（执行方只吃这份）
     *   excludedGroups = 只给卡片画灰态、供恢复
     * 这样"排除"的判定只存在这一处，消费方不需要各自判名单。
     *
     * ★ 2026-11-15 行级参与选择（用户定稿「选甲」）：紧接着再裁一层零件。
     *   顺序固定：先按桶排除（整桶不要）→ 再按行选择（桶里留哪几件）。
     *   ⚠ 过滤只在这里做一次；排样请求、桶条、画布全都吃 groups → 自动一致。
     *   ⚠ 一维木方**不经过这里**（useWood1D 自己读 rows），所以那条路单独调
     *     filterRowsBySelection —— 同一个判据，别处不许再解释一遍。
     */
    const allGroups = [...groups.values()].sort((a, b) => a.category.localeCompare(b.category, "zh-CN"));
    /* 排除名单存在本节点自己的 business.layout 上（用户设定，落库；见 types.BusinessLayout）*/
    const excludedKeys = selfBiz?.excludedBuckets;
    const rowSelection = selfBiz?.rowSelection as RowSelection | undefined;
    /* 桶级排除后的全部桶（**行未裁剪**）：勾选器要用它列出所有候选行，
       否则未参与的行会从列表里消失，用户没法再勾回来。 */
    const visibleGroups = filterBuckets(allGroups, excludedKeys);

    return {
        groups: pickRows(visibleGroups, rowSelection),
        /**
         * ★ 2026-11-15：给"行勾选器"用的桶 —— 已按桶排除过滤，但**行没裁**。
         *   与 excludedGroups 同一个道理：UI 需要看见全貌，执行只吃 groups。
         *   ⚠ 除了勾选器，任何计算都不许消费这个字段（否则行级选择形同虚设）。
         */
        pickerGroups: visibleGroups,
        excludedGroups: allGroups.filter((g) => isExcluded(excludedKeys, g.key)),
        skippedRows: skipped,
        unboundContours,
        foreignContours: foreignContoursOf(boundContours, rowKeys, hasRows),
        hasRows,
        hasGeometry: sawDxf || sawContour,
        geometryFrom,
    };
}
