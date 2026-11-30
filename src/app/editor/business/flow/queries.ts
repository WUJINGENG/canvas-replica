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
import type { ConnectionModel } from "../../nodes/demoConnections";
import type { ReviewRow } from "../reviewRows";
import type { PartRow } from "../rowParts";
import { businessOf } from "../types";
import { framesKeyOf } from "../contour/frames";
import type { BusinessContourSource } from "../types";
import {
    collectInboundSources,
    nodeTypeOf,
    sourcesAtPort,
    sourcesAtPorts,
    LAYOUT_ROW_PORTS,
    type FlowSource,
} from "./source";
import { SOURCE_PRODUCERS } from "./producers";
import { layoutModelFromSources, type LayoutModel } from "../layout/model";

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
            const payload = s.payload as { rid?: string; c?: string[]; box?: number[]; partKey?: string; partInferred?: boolean; boxBorrowed?: boolean };
            const rid = String(payload.rid ?? s.identity);
            if (!rid || seen.has(rid)) continue;
            seen.add(rid);
            rows.push({
                rid,
                c: (payload.c ?? []).slice(),
                ...(Array.isArray(payload.box) && payload.box.length === 4 ? { box: payload.box as ReviewRow["box"] } : {}),
                ...(payload.partKey ? { partKey: String(payload.partKey) } : {}),
                ...(payload.partInferred ? { partInferred: true } : {}),
                ...(payload.boxBorrowed ? { boxBorrowed: true } : {}),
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


/**
 * 排版派生模型：按口取本卡上游（行口 + 几何口），交给 layout/model.layoutModelFromSources（唯一实现）。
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
    const self = nodes.find((n) => n.id === nodeId);
    return layoutModelFromSources(rowSources, geoSources, businessOf(self ?? ({} as never))?.layout);
}
