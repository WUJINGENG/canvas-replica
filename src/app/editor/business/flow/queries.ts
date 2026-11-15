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
import { contoursToParts } from "../layout/contourParts";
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

/** 把 rows 类来源解析成"行 + 行所属的底图路径"（轮廓绑定/配对用）*/
export function rowsContextOf(
    nodes: readonly NodeModel[],
    connections: readonly { from: string; to: string }[],
    sources: readonly FlowSource[],
): { reviewNodeId: string; rows: ReviewRow[]; imagePath: string } | null {
    const byId = new Map(nodes.map((n) => [n.id, n]));
    // 取第一张带来行的核对表（与既有实现同口径：一行属于一张图）
    const rowSource = sources.find((s) => s.sourceKind === "rows");
    if (!rowSource) return null;
    const rows: ReviewRow[] = sources
        .filter((s) => s.sourceKind === "rows" && s.fromNodeId === rowSource.fromNodeId)
        .map((s) => {
            const payload = s.payload as { rid?: string; c?: string[]; box?: number[] };
            return {
                rid: String(payload.rid ?? s.identity),
                c: (payload.c ?? []).slice(),
                ...(Array.isArray(payload.box) && payload.box.length === 4 ? { box: payload.box as ReviewRow["box"] } : {}),
            };
        });
    void byId;
    /**
     * 底图走**统一来源**：穿透到上游那张图片（baseImagePathOf）。
     * 不能读核对表自己的 business.sync.fromSha —— 识别改写真身后它不再被写，永远空，
     * 于是轮廓卡会一直显示"还没有底图"（实测踩过）。
     */
    const imagePath = baseImagePathOf(nodes, connections, rowSource.fromNodeId);
    return { reviewNodeId: rowSource.fromNodeId, rows, imagePath };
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
 * 某节点对应的**底图路径**（识别/提取用的那张图）。
 *
 * 判定顺序：
 *   ① 自己或**任一祖先**有附件 → 就是它（就近优先）
 *   ② 兜底：节点 business.sync.fromSha（兼容历史数据）
 *
 * ★ 为什么需要：识别结果现在存图片节点（真身），核对表只存投影，
 *   它自己的 business.sync.fromSha 不再由图片识别写入
 *   （只剩 DXF 同步会写，值是图纸哈希）→ 读它会永远拿到空。
 *
 * ★ 2026-11-14 修：原来是**只穿一层**（只查 `conn.to === nodeId` 的直接上游），
 *   而业务链路是 **图片 → 核对表 → 用料表 → 轮廓卡**（表可以套表）：
 *     · 轮廓卡连核对表 → 直接上游就是图片 ✅
 *     · 轮廓卡连用料表 → 直接上游是核对表（表格节点没有 attachment）→ 返回空
 *       → 帧建不出来 → withSources 把帧清空 → 表现为"用料表连过来没有轮廓了"
 *   现在改成**向上多跳穿透**（广度优先、就近优先、带环检测），
 *   两跳、三跳都能找到最初那张底图。
 *
 * @returns 去掉 /uploads/ 前缀的路径；找不到返回空串
 */
export function baseImagePathOf(
    nodes: readonly NodeModel[],
    connections: readonly { from: string; to: string }[],
    nodeId: string,
): string {
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const attachmentPathOf = (target: NodeModel | undefined): string => {
        const biz = businessOf(target ?? ({} as never)) as { attachment?: { path?: string } } | undefined;
        return String(biz?.attachment?.path ?? "").replace(/^\/uploads\//, "");
    };
    const node = byId.get(nodeId);
    if (!node) return "";

    /*
     * 向上穿透：BFS，**就近优先**（层数越少越可能是用户想的那张图）。
     * `seen` 同时兼作环检测 —— 画布允许互相连线，没有它可能死循环。
     */
    const seen = new Set<string>();
    const queue: string[] = [nodeId];
    while (queue.length) {
        const current = queue.shift() as string;
        if (seen.has(current)) continue;
        seen.add(current);
        const target = byId.get(current);
        if (!target) continue;
        const own = attachmentPathOf(target);
        if (own) return own;
        for (const conn of connections) {
            if (conn.to !== current) continue;
            if (!seen.has(conn.from)) queue.push(conn.from);
        }
    }

    const biz = businessOf(node) as { sync?: { fromSha?: string } } | undefined;
    return String(biz?.sync?.fromSha ?? "").replace(/^\/uploads\//, "");
}

/* ════════════════ 排版派生模型（排版节点用；纯函数，不写节点）════════════════ */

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
    /** 有没有收到行数据（核对表）*/
    hasRows: boolean;
    /** 有没有收到几何（DXF 裁片 / 轮廓）*/
    hasGeometry: boolean;
    /** 几何来源类型，供卡片提示 */
    geometryFrom: "none" | "dxf" | "contour" | "mixed";
};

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
    const geoByName = new Map<string, { points: Array<[number, number]>; pieceKey?: string }>();
    /**
     * ★ 行身份 → 几何（轮廓专用，2026-11-11）。
     *
     * 为什么需要第二张索引：轮廓的 label 默认是"轮廓 1/2/…"、partName 常为空，
     *   按名称匹配 100% 对不上核对表 → 全部 missingGeo。
     *   而每条轮廓都记着它绑定的**核对表行身份**（partRowId，见 contour/row-binding.ts），
     *   用它匹配才是可靠的（而且断线时 deriver 会清掉 partRowId，天然的失效机制）。
     */
    const geoByRid = new Map<string, { points: Array<[number, number]>; pieceKey?: string }>();
    let sawDxf = false;
    let sawContour = false;
    for (const s of geoSources) {
        if (s.sourceKind === "dxf") {
            const payload = s.payload as { parts?: Array<{ pieceName?: string; points?: Array<[number, number]> }> };
            for (const part of payload.parts ?? []) {
                const name = String(part?.pieceName ?? "").trim();
                const points = part?.points;
                if (!name || !Array.isArray(points) || points.length < 3) continue;
                if (!geoByName.has(name)) geoByName.set(name, { points });
            }
            if ((payload.parts ?? []).length) sawDxf = true;
        } else if (s.sourceKind === "parts") {
            /*
             * ★ 2026-11-11 补齐（用户：「轮廓节点到排版节点」这条链原来是断的）。
             *
             * 轮廓的几何是**贝塞尔锚点 + 图片坐标(y 向下) + 像素**，
             * 排样要的是**折线 + 数学坐标(y 向上) + mm**。
             * 三步换算逐条搬源项目 wood-layout/contourParts.js（见 layout/contourParts.ts）：
             *   ① 贝塞尔离散 ② y 翻转 ③ 按 physicalWidth 缩放
             * 换算好之后按**零件名**（partName ↔ 核对表「子部件名称」列）进索引，
             * 与 DXF 那条路同一个键，于是"轮廓也能真的排出来"。
             */
            const payload = s.payload as {
                contours?: Array<{
                    id?: string;
                    label?: string;
                    points?: unknown[];
                    physicalWidth?: number;
                    physicalHeight?: number;
                    copyCount?: number;
                    partName?: string;
                    partCategory?: string;
                    sizeText?: string;
                    visible?: boolean;
                }>;
            };
            const parts = contoursToParts(payload.contours as never);
            for (const part of parts) {
                if (part.points.length < 3) continue;
                /* 行身份索引：核对表行的 rid → 这条轮廓的几何（最可靠的匹配）*/
                const rid = String(part.partRowId ?? "").trim();
                if (rid && !geoByRid.has(rid)) geoByRid.set(rid, { points: part.points });
                /* 名称索引：没有 rid 时的回退（用户手填了 partName 的情况）*/
                const name = String(part.pieceName ?? "").trim();
                if (name && !geoByName.has(name)) geoByName.set(name, { points: part.points });
            }
            if (parts.length) sawContour = true;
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
    const groups = new Map<string, LayoutGroup>();
    let hasRows = false;
    /* 没进二维排样的行统计（木方走一维；其余是五金/杂项，压根不排）—— 给卡片提示用 */
    const skipped = { wood: 0, unnested: 0 };
    for (const s of rowSources) {
        if (s.sourceKind !== "rows") continue;
        hasRows = true;
        const payload = s.payload as { rid?: string; c?: string[] };
        const cells = payload.c ?? [];
        const rid = String(payload.rid ?? s.identity);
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
         *   ② **子部件名称**（partName）—— DXF 的 pieceName 写在这一列
         * 两者都没有 → 该行算缺几何（不猜）
         */
        const hit = geoByRid.get(rid) ?? (partName ? geoByName.get(partName) : undefined);

        let group = groups.get(key);
        if (!group) {
            group = { key, category, name, desc, parts: [], totalQty: 0, missingGeo: 0 };
            groups.set(key, group);
        }
        group.parts.push({
            rid,
            name,
            size,
            qty,
            points: hit ? hit.points : null,
            ...(hit?.pieceKey ? { pieceKey: hit.pieceKey } : {}),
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
    const self = nodes.find((n) => n.id === nodeId);
    const selfBiz = businessOf(self ?? ({} as never))?.layout;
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
        hasRows,
        hasGeometry: sawDxf || sawContour,
        geometryFrom,
    };
}
