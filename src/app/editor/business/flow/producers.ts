/**
 * flow/producers.ts —— 「源头节点产出哪些原始数据」的唯一注册表。
 *
 * ══════════ 定义 ══════════
 *
 * 一个节点要么是**源头**（产出原始数据），要么是**接收方**（消费原始数据），
 * 少数节点两者都是（核对表：接收图片/DXF，同时把自己的行作为原始数据给用料表/轮廓）。
 *
 * 本文件只回答"源头产出什么"，不回答"接收方怎么用"（那是 derive.ts 的事）。
 *
 * 三份真实身份（全链路不变，下游就是靠它派生自己的身份）：
 *   · 图片   identity = 附件路径（`attachments/xxx.png`）
 *              —— 与后端识别 itemId `p|<路径>` 同源，所以结果能精确回到这张图
 *   · 图纸   identity = 图纸 sha256
 *              —— 同一份图纸重复解析得到同一身份，行号因此稳定
 *   · 表格行 identity = 行 rid（一行 = 一份原始数据）
 *              —— 用料表按行拼接、轮廓按行绑定，都靠它
 */
import type { NodeModel } from "../../nodes/nodeModel";
import { businessOf, type BusinessLayoutResult } from "../types";
import { rowIdOf, tableConfigOf, type TableRowCard } from "../../nodes/table/tableModel";
import type { FlowSource, LayoutUtilIssueCode, SourceProducer } from "./source";
import { nodeTypeOf } from "./source";
import { groupOrderOf } from "../groupRules";
import { utilIdentityKey } from "../layout/metrics";
import { LAYOUT_ROW_PORTS, sourcesAtPorts } from "./source";
import { buildWoodGroups, layoutWood, DEFAULT_KERF_MM } from "../layout/wood1d";
import { solveFromLedger, type UsageLedger } from "../layout/usageLedger";
import { woodPlanRowsOf } from "../layout/bucketing";
import { layoutModelFromSources, type DxfLayoutPart } from "../layout/model";
import { bucketParamsOf } from "../layout/params";
import { resultFreshnessOf, staleText } from "../layout/freshness";
import { layoutUsageOf } from "../layout/usage";
import { rowPartsOf, type RowPartInfo } from "../rowParts";

import { transformProducer } from "./transformProducer";
import { cachedDxfParts, dxfPartsFailed } from "../dxf/use-dxf-parts";
import { dxfPieceLabelOf, partIdAtIndex } from "../dxf/part-link";
import type { DxfPart } from "../dxf/parts.js";
import { dxfRowIdOf } from "../dxf/rowId";

/**
 * 模板图片：产出**两种**原始数据。
 *
 *   ① image 形态 —— 图纸本身（轮廓要它算几何）
 *   ② rows  形态 —— 识别出来的行（核对表要它铺表格）
 *
 * ★ 为什么行存在图片节点上（用户 2026-11-08 架构）：
 *   「原始数据有唯一身份，不管传到几个节点，只有一份」。
 *   识别产出的行就是"这张图的原始数据"，所以真身在**图片节点**（business.rows，与 DXF 同款位置）。
 *   核对表/用料表拿到的都是投影 —— 两张核对表连同一张图，只有一份真身，天然唯一。
 *
 * ★ 2026-12-09 拆分：本 producer 现在**只服务模板图片**。
 *   产品主图改用下面的 `productImageProducer`（只产规格数据）——
 *   因为"能产什么"必须等于"端口声明了什么"，否则会出现"有数据流却找不到口"的暗通道。
 */
const imageProducer: SourceProducer = (node) => {
    const biz = businessOf(node) as
        | {
              attachment?: { path?: string; mimeType?: string };
              rows?: { rid?: string; c?: string[]; box?: number[]; touched?: number[]; splitOf?: string }[];
          }
        | undefined;
    const out: FlowSource[] = [];

    const path = String(biz?.attachment?.path ?? "").trim();
    if (path) {
        out.push({
            fromNodeId: node.id,
            fromPort: "image",
            sourceKind: "image",
            identity: path,
            payload: { path, mimeType: String(biz?.attachment?.mimeType ?? "image/png") },
        });
    }

    /* 识别出来的行：每行一份原始数据，身份 = 行 rid（与后端 uuid 同源，稳定）*/
    const bizRows = (biz?.rows ?? []).filter((row) => String(row?.rid ?? "").trim());
    /* 零件身份（拆分行合件）在**有整表的地方**算一次随行下发 —— 下游只拿到单行，算不了 */
    const parts = rowPartsOf(bizRows.map((row) => ({ rid: String(row.rid).trim(), c: row.c ?? [], box: row.box, splitOf: row.splitOf })));
    for (const row of bizRows) {
        const rid = String(row?.rid ?? "").trim();
        out.push({
            fromNodeId: node.id,
            /* 真身 = 图片自己（核对表/用料表拿到的是投影，见 rowsProducer）*/
            ownerNodeId: node.id,
            fromPort: "rows",
            sourceKind: "rows",
            identity: rid,
            payload: {
                rid,
                c: (row.c ?? []).map((x) => String(x ?? "")),
                ...(Array.isArray(row.box) && row.box.length === 4 ? { box: row.box } : {}),
                /* ★ 手改列标记随行流动（行的一部分）：丢了它，核对表重建后手改会被材料补全覆盖 */
                ...(Array.isArray(row.touched) && row.touched.length ? { touched: row.touched } : {}),
                ...(row.splitOf ? { splitOf: row.splitOf } : {}),
                ...partFieldsOf(rid, parts.get(rid)),
            },
        });
    }

    return out;
};

/**
 * ★ 2026-12-21（修复）：Agent 生图卡专属 producer，不再复用 imageProducer。
 *
 * 【为什么要拆出来】：2026-12-20 接入时的判断是“imageProducer 只读 attachment.path，天然适配”——
 *   这个判断不完整：imageProducer 其实还会读这个节点的 `biz.rows`，只要有值就会额外产出
 *   `sourceKind:"rows"`（ownerNodeId 指向生图卡自己）。`BusinessImageGen`（types.ts）根本没声明
 *   rows 字段，但 imageProducer 内部用 `as {...; rows?: ...}` 做的是宽松类型断言，不是真正的类
 *   型约束——如果节点的 business 对象上实际残留着一份 rows（常见于由已识别过的图片卡复制/
 *   转化而来，但生图卡界面从不读写这个字段），imageProducer 依然会把它广播出去，轮廓卡不需要
 *   连核对表就能摸到行数据——这正是 2026-12-21 实测复现的问题。
 *
 * 【边界】生图卡的语义永远是“产一张图”，不承载任何行数据：行的唯一合法来源是核对表/用料表
 *   （rowsProducer）或图纸（dxfProducer）。证据轮廓卡要配哪一组行靠 imagePath 匹配
 *   （rowsGroupsOf/rowsOfFrame），与生图卡是否产行无关。
 */
const imageGenProducer: SourceProducer = (node) => {
    const biz = businessOf(node) as { attachment?: { path?: string; mimeType?: string } } | undefined;
    const path = String(biz?.attachment?.path ?? "").trim();
    if (!path) return [];
    return [
        {
            fromNodeId: node.id,
            fromPort: "image",
            sourceKind: "image",
            identity: path,
            payload: { path, mimeType: String(biz?.attachment?.mimeType ?? "image/png") },
        },
    ];
};

/**
 * 产品主图：产出**两种**原始数据（对应卡片上的两个出口）。
 *
 *   ① `image`「产品主图」—— 图片本身（type media.image）→ **BOM 卡**导出嵌图
 *   ② `spec` 「产品规格」—— 规格/尺寸/米数/类别（type product.spec）→ **变换卡**做加减
 *
 * ══════════ 关键设计（2026-12-09 用户定稿） ══════════
 *
 * 【图片源里**额外带一份** spec】
 *   payload = { path, mimeType, spec }。
 *   为什么：BOM 的图片线连的就是主图卡，图片线上顺带"这图是哪个产品的信息"，
 *   于是**不接变换卡、直接用料表连 BOM** 的场合，抬头也能出值（用原始规格），
 *   不必再多拉一根规格线。图片线的消费者只有 BOM 的 image 口，不污染别处。
 *
 * 【规格源单独存在的原因】
 *   变换卡需要**单独的规格输入**（它要拿原始规格算加减），那是 `product` 入口，
 *   走 `sourceKind:"spec"`。与图片线上的副本不是"两份真相"：
 *   二者都来自本节点的 business.spec，同一时刻必然一致。
 *
 * 【身份】`spec:<主图节点id>`：一节点一份规格；图片身份仍是附件路径（内容寻址）。
 */
const productImageProducer: SourceProducer = (node) => {
    const biz = businessOf(node) as
        | { attachment?: { path?: string; mimeType?: string }; spec?: Record<string, unknown> }
        | undefined;
    const spec = biz?.spec;
    const hasSpec = !!spec && typeof spec === "object" && Object.keys(spec).length > 0;
    const out: FlowSource[] = [];

    /* ① 图片（带规格副本，供 BOM 直连场景出抬头）*/
    const path = String(biz?.attachment?.path ?? "").trim();
    if (path) {
        out.push({
            fromNodeId: node.id,
            fromPort: "image",
            sourceKind: "image",
            identity: path,
            payload: {
                path,
                mimeType: String(biz?.attachment?.mimeType ?? "image/png"),
                ...(hasSpec ? { spec } : {}),
            },
        });
    }

    /* ② 规格（供变换卡做加减）*/
    if (hasSpec) {
        out.push({
            fromNodeId: node.id,
            fromPort: "spec",
            sourceKind: "spec",
            identity: `spec:${node.id}`,
            payload: { spec },
        });
    }

    return out;
};

/**
 * 图纸 DXF：产出**两份不同语义**的原始数据（2026-11-14 拆分，用户裁定 C）。
 *
 * 【为什么原来那份要拆】
 *   原来只产一份 `sourceKind:"dxf"`，payload 里同时塞 `rows`（12 列行）和
 *   `parts`（裁片几何）—— 可节点声明明明是**两个输出口**（panelNodes.tsx:40-41
 *   「行数据」+「裁片几何」）。一份数据挂两个口的语义，后果是：
 *     · fromPort 没法标（一份数据对两个口，只能随便写一个）
 *     · 下游只能"混着取再各挑字段"：review.ts 取 payload.rows、queries.ts 取
 *       payload.parts —— 这正是审计说的"契约与数据流两套真相"
 *     · 用户把 DXF 连到哪个口，决定不了数据走哪条路
 *
 * 【拆成什么】
 *   ① 行：每行一个 source，`sourceKind:"rows"`，payload = {rid, c}
 *      与 rowsProducer（核对表/用料表）**同一套形态** → 下游不再需要 dxf 特例。
 *      identity 用 `ridOfTaskRow(sha, index)`，与核对表现有行 rid 完全一致，
 *      所以已有的行绑定、利用率反写不会因为这次拆分而失效。
 *   ② 几何：一个 source，`sourceKind:"dxf"`，payload = {sha256, path, parts}。
 *      为什么不叫 "parts"：`queries.ts:417` 的 parts 分支处理的是**轮廓**的
 *      贝塞尔几何（图片坐标、y 向下），与 DXF 的 pieceName+points 结构不同，
 *      套同一个 sourceKind 会把两条路搅在一起。
 *
 * 【关联改动（必须一起，否则中间状态会断数据）】
 *   · review.ts 的 `else if (sourceKind === "dxf")` 分支 → 删（行统一走 rows）
 *   · sheet.ts / contours.ts 里 `|| sourceKind === "dxf"` 的筛选 → 去掉
 *   · layout.ts / queries.ts 把 dxf 当几何的地方 → **不动**（几何仍是 dxf 形态）
 */
const dxfProducer: SourceProducer = (node) => {
    const biz = businessOf(node) as
        | {
              dxf?: { sourceSha256?: string };
              rows?: { rid?: string; c?: string[]; touched?: number[]; splitOf?: string }[];
              attachment?: { path?: string };
          }
        | undefined;
    const sha = String(biz?.dxf?.sourceSha256 ?? "").trim();
    if (!sha) return []; // 还没解析 → 没有原始数据
    const out: FlowSource[] = [];

    /*
     * ① 行：与核对表同形态（每行一份，身份 = 行 rid）。
     * ★ 2026-11-25 **原样转发真身 rid**（与 imageProducer 同一模型）。
     *   原来按下标现算 `ridOfTaskRow(sha, index)`、不读真身 → 真身与下游两套 rid；
     *   且真身里复制/插入/追加的行会被换成下标号，身份错位（设计文档 §2 D/E）。
     *   真身缺 rid（不应出现，迁移已补）才退回唯一生成器 dxfRowIdOf —— 不另造口径。
     */
    (biz?.rows ?? []).forEach((r, index) => {
        const rid = String(r?.rid ?? "").trim() || dxfRowIdOf(sha, index);
        out.push({
            fromNodeId: node.id,
            /* 真身 = DXF 卡自己（行由它解析产出）*/
            ownerNodeId: node.id,
            fromPort: "rows",
            sourceKind: "rows",
            identity: rid,
            payload: {
                rid,
                c: Array.isArray(r?.c) ? r.c.map((x) => String(x ?? "")) : [],
                /* 与 imageProducer 一致：手改列标记、拆分来源随行流动（写回真身后不能在下游丢失）*/
                ...(Array.isArray(r?.touched) && r.touched.length ? { touched: r.touched } : {}),
                ...(r?.splitOf ? { splitOf: r.splitOf } : {}),
            },
        });
    });

    /**
     * ② 几何：随图纸身份一起走（2026-11-09 的教训：只传 sha 的话下游拿不到点集，
     *   无法排样）。parts 从**已解析的缓存**同步取（解析在卡片挂载/上传时已做过）；
     *   取不到就是空数组 —— 不在这里触发解析（producer 是同步纯函数）。
     */
    const path = String(biz?.attachment?.path ?? "");
    out.push({
        fromNodeId: node.id,
        fromPort: "parts",
        sourceKind: "dxf",
        identity: sha,
        /* ★ 2026-11-26 几何随行身份走（见 dxfPartsByRowOf）；此刻 out 里只有 ① 的行源 */
        payload: {
            sha256: sha,
            path,
            /* ★ 2026-11-27 文件名随行：下游要几何时自己触发解析（use-dxf-parts.ensureDxfParts）*/
            fileName: String((biz?.attachment as { fileName?: string } | undefined)?.fileName ?? ""),
            parts: dxfPartsByRowOf(node, out, path ? cachedDxfParts(path) : [], !!path && dxfPartsFailed(path)),
        },
    });
    return out;
};

/**
 * ★ 2026-11-26 DXF 几何**随行身份**下发：每片带上它那一行的 rid，排版按 rid 配几何（layout/model.ts），不再按片名。
 *
 * 为什么：实际业务里 DXF 不一定有片名。按「子部件名称 = pieceName」配对时，无片名的片在排版里被直接丢掉、
 *   同名片（左右对称件）互相冲突、核对表里改个名也会断 → 排版报「缺几何 / 名称对不上 DXF」。
 *   而 DXF 的行本来就是一片一行解析出来的 —— 行身份就是这片几何的身份。
 *
 * · 行 ↔ 裁片：dxf/part-link.partIdAtIndex（与 DXF 卡选中联动同一个映射，不另写）
 * · rid：取 ① 已发出的行源（rowSources[i].identity），与行数据同一个值，不另算
 * · label：只给显示（dxfPieceLabelOf：无片名 = 卡名 #行号，卡名口径同 dxfNode 标题）
 * 对不上裁片的行（复制/插入出来的）不发几何；拆分行在排版侧靠零件身份 partKey 共用原行几何。
 */
function dxfPartsByRowOf(
    node: NodeModel,
    rowSources: readonly FlowSource[],
    parts: readonly DxfPart[] | null,
    failed: boolean,
): DxfLayoutPart[] {
    const index = (businessOf(node) as { dxf?: { partIds?: number[]; pieceKeys?: string[]; pieceDigests?: string[] } } | undefined)?.dxf;
    const cardName = String(node.title ?? "").trim() || "DXF 图纸";
    /*
     * ★ 2026-11-27 几何还没解析到（刷新后）：照「行 ↔ 裁片」的解析期对应（partIds[i]，与 partIdAtIndex 的回退同一口径）
     *   先发「加载中」的片（points = null），带上存档里的几何指纹 —— 排版结果先按指纹判新鲜，几何到了再核对。
     *   解析失败 = 真没几何，什么都不发（下游判缺几何）。
     */
    if (parts === null) {
        if (failed) return [];
        const out: DxfLayoutPart[] = [];
        rowSources.forEach((row, i) => {
            if (typeof index?.partIds?.[i] !== "number") return;
            const digest = index.pieceDigests?.[i];
            out.push({ rid: row.identity, label: dxfPieceLabelOf("", cardName, i), points: null, ...(digest ? { digest } : {}) });
        });
        return out;
    }
    if (!parts.length) return [];
    const rids = rowSources.map((row) => row.identity);
    /* 输入没变就返回同一个数组（以前这里直接是缓存里的 parts，引用稳定；下游 memo 不因此白算）*/
    const key = JSON.stringify([cardName, rids, index?.partIds ?? [], index?.pieceKeys ?? []]);
    const hit = dxfLinkCache.get(parts);
    if (hit?.key === key) return hit.value;
    const byId = new Map(parts.map((p) => [p.id, p]));
    const value: DxfLayoutPart[] = [];
    rids.forEach((rid, i) => {
        const id = partIdAtIndex(index, parts, i);
        const part = id === null ? undefined : byId.get(id);
        if (!part) return;
        value.push({ rid, pieceName: part.pieceName, label: dxfPieceLabelOf(part.pieceName, cardName, i), points: part.points });
    });
    dxfLinkCache.set(parts, { key, value });
    return value;
}
/** dxfPartsByRowOf 的结果缓存（按解析缓存里那份 parts 数组；重新解析 = 新数组，自然失效）*/
const dxfLinkCache = new WeakMap<readonly DxfPart[], { key: string; value: DxfLayoutPart[] }>();

/**
 * 轮廓：**每一帧 = 一份几何原始数据**（像素坐标 + 该帧底图尺寸）。
 *
 * 为什么按帧：轮廓点的坐标系是"这张图自己的像素"，换图坐标就变；
 *   帧上带着 imageWidth/imageHeight，下游才能换算成 mm。
 * 没有几何（还没提取）的帧不产出 —— 不猜、不传空壳。
 */
const contourProducer: SourceProducer = (node) => {
    const biz = businessOf(node) as
        | {
              contour?: {
                  frames?: Array<{
                      id?: string;
                      /** synthetic = 合成帧（没有底图，按用料表行生成矩形）*/
                      source?: { path?: string; synthetic?: { category: string } };
                      imageWidth?: number;
                      imageHeight?: number;
                      contours?: unknown[];
                      calibration?: { mmPerPx?: number } | null;
                  }>;
              };
          }
        | undefined;
    const frames = biz?.contour?.frames ?? [];
    const out: FlowSource[] = [];
    for (const frame of frames) {
        const path = String(frame?.source?.path ?? "").trim();
        /**
         * ★合成帧（S13，2026-11-13）：没有底图，`path` 是空串。
         *
         * 原判据 `!path → continue` 会把**整个合成帧的零件丢掉**，
         * 于是"按用料表生成的矩形"到不了排版，桶里永远收不到它（功能等于白做）。
         *
         * 合成帧的零件有效性不依赖图片：几何来自 `contours`，
         * 进桶靠 `partRowId` 匹配行（见 queries.ts:437），与 path 无关。
         * 所以只对"非合成帧"保留必须要有 path 的约束。
         */
        const synthetic = Boolean(frame?.source?.synthetic);
        const contours = frame?.contours;
        if ((!path && !synthetic) || !Array.isArray(contours) || contours.length === 0) continue;
        out.push({
            fromNodeId: node.id,
            fromPort: "contours",
            sourceKind: "parts",
            identity: String(frame?.id ?? path),
            payload: {
                path,
                imageWidth: Number(frame?.imageWidth) || 0,
                imageHeight: Number(frame?.imageHeight) || 0,
                /* ★ GB-16 本图手动校准（mm/px；0 = 没校准 → 下游按行尺寸定比例）*/
                mmPerPx: Number(frame?.calibration?.mmPerPx) || 0,
                contours,
            },
        });
    }
    return out;
};

/**
 * 表格（核对表 / 用料表）：**每行就是一份原始数据**。
 *
 * 为什么按行而不是按表：用料表要"一行对一行"拼接、轮廓要"哪一行绑哪个部件"，
 * 都需要行级身份。按表给就得下游自己再拆一遍，等于让每个接收方重复实现同一件事。
 */
const rowsProducer: SourceProducer = (node, ctx) => {
    const cards = tableConfigOf(node).rowCards;
    const parts = rowPartsOf(cards);
    return cards.map((card) => ({
        fromNodeId: node.id,
        /*
         * ★ 2026-11-24 真身 = 沿行卡 src 一路追到的**非表格**节点（图片 / DXF / 变换），
         *   自有行（人工/导入/复制，src 指向自己或没有 src）真身就是本表。
         *   只看一跳不够：用料表的派生行 src 指向的是**核对表**（derivers/sheet.ts:109/122），
         *   图片 → 核对表 → 用料表 → 轮廓 时一跳得到的是核对表，配不上帧。
         *   以前不带真身，下游只能"取第一个来源"猜一行属于哪张图，多图多表必然丢行
         *   （2026-11-24 KS1315：两张核对表 12 行，轮廓卡只拿到 5 行）。
         */
        ownerNodeId: rowOwnerOf(node, card, ctx?.nodes),
        fromPort: "rows",
        sourceKind: "rows" as const,
        identity: String(card.rid ?? ""),
        payload: {
            rid: String(card.rid ?? ""),
            c: card.c.slice(),
            ...(card.box ? { box: card.box } : {}),
            /* ★ 2026-11-24 拆分来源 + 零件身份（下游：用料表派生换号、轮廓合件配对、排版找几何）*/
            ...(card.splitOf ? { splitOf: card.splitOf } : {}),
            ...partFieldsOf(card.rid, parts.get(card.rid)),
        },
    }));
};

/**
 * 零件身份 → payload 字段。没拆过（partKey = 自己）就**不写**：单行的 payload 与以前逐字一致，
 * sourcesKeyOf / 下游判变化都不受影响。
 */
function partFieldsOf(rid: string, info: RowPartInfo | undefined): { partKey?: string; partInferred?: true; boxBorrowed?: true } {
    if (!info) return {};
    /* ★ 2026-11-25 借来的文字框只出现在独立零件上（partKey = 自己）→ 单独下发，不依赖 partKey 分支 */
    const borrowed = info.boxBorrowed ? { boxBorrowed: true as const } : {};
    if (!info.partKey || info.partKey === rid) return borrowed;
    return { partKey: info.partKey, ...(info.inferred ? { partInferred: true as const } : {}), ...borrowed };
}

/** 行的真身最多追几跳（图片→核对表→用料表 是 2 跳；上限只防脏数据成环）*/
const ROW_OWNER_MAX_HOPS = 8;

/**
 * 表格行的真身节点 id（rowsProducer 的 ownerNodeId 唯一实现）。
 *
 * 规则：行卡 src 指向别的**表格**（核对表/用料表）→ 到那张表里按 rowId 找到那张行卡继续追；
 *       指向非表格节点 → 那就是真身；指向自己 / 没有 src → 本表就是真身。
 * 边界：没有 nodes 快照（ctx 缺省的调用方）或上游节点/行已不在 → 停在已知的最远一跳，不猜。
 */
function rowOwnerOf(node: NodeModel, card: TableRowCard, nodes?: readonly NodeModel[]): string {
    let curId = node.id;
    let cur: TableRowCard | undefined = card;
    for (let hop = 0; hop < ROW_OWNER_MAX_HOPS && cur; hop++) {
        const src: TableRowCard["src"] = cur.src;
        if (!src?.nodeId || src.nodeId === curId) return curId;
        const up: NodeModel | undefined = nodes?.find((n) => n.id === src.nodeId);
        const upType = up ? nodeTypeOf(up) : "";
        if (!up || (upType !== "review" && upType !== "sheet")) return src.nodeId;
        const rowId = rowIdOf(src);
        curId = up.id;
        cur = rowId ? tableConfigOf(up).rowCards.find((c) => String(c.rid ?? "") === rowId) : undefined;
    }
    return curId;
}

/** 全项目唯一的源头注册表：节点类型短名 → 产出实现 */
/**
 * 排版节点：产出「每个物料类别的材料利用率」。
 *
 * 为什么排版要变成数据源（用户 2026-11-10 定稿）：
 *   原本"排版反写利用率到用料表"是排版直接去改用料表节点的数据 —— 那是**跨节点写**，
 *   断线不会撤销、上游被污染、也没法撤销某一类。
 *   改成「排版产出利用率 → 变换把它转成 setUtil 操作」后：
 *     · 上游用料表保持原样（变换是纯函数，不改入参）
 *     · 断线即失效（派生数据不写节点，与项目既有原则一致）
 *     · 每一类都能单独撤销（胶囊上一条一条看得见）
 *
 * ⚠ 利用率**不自己算**：调 layout/metrics.ts 的 utilizationOf（唯一 owner）。
 *   只取它的"官方口径优先"分支（nestSummary.utilization）—— 那条不依赖需求面积；
 *   拿不到官方值（=0）就**不产出这一类**，绝不拿 0 顶替（0% 会把用量算成 0）。
 */
/**
 * 排版节点 → 变换：**自动产出反推利用率**（排版算完就流下去，不等用户点）。
 *
 * ★ 2026-11-11 用户定稿（推翻上一版"排版卡点写回按钮"）：
 *   排版卡只负责排版（上设置区、下排版图）；利用率算完直接连线到变换，
 *   要不要用、改成多少由用户在**变换卡**上决定（胶囊本来就能删/改）。
 *
 * ★ 利用率是**反推**的，不是排版的装箱密度（源码 materialUsage.js:201）：
 *     利用率 = 单套净用量 ÷ 单套排版用量
 *   排版只回答"这活用掉几根料"；利用率要拿它去和用料表那些行的净用量比。
 *   算法在 layout/wood1d.ts（solveUtilization / layoutWood），这里只调用不重写。
 *
 * ⚠ 本轮只接一维（木方）。二维净用量带 @boardCoeff 等换算系数
 *   （源码 calculator.js:60-63），本仓还没有那张规则表 → **二维暂不产出**。
 *   宁可没有，也不能把"面积÷面积"的装箱密度当利用率写给下游（那是错数）。
 *
 * 参数（套数/刀口）读 business.layout.wood —— 与排版卡同一份，卡上改这里自然跟。
 */
const nestingProducer: SourceProducer = (node, ctx) => {
    /* 要读上游行才能算净用量；没有上下文就交不出东西（绝不用空数据硬算）*/
    if (!ctx) return [];
    const layout = businessOf(node)?.layout;
    const out: FlowSource[] = [];

    /* ══════ 一维（木方）══════
     * 行数据取「排样数据」口（rows + 旧 sheet 并集）。
     * 2026-11-14：一维/二维由**类别**路由（GB-16 P3 起只在 layout/bucketing 判一次，
     * 用户给未识别料种指定成木方的也走这里），不由端口路由 ——
     * 所以表连哪个口都能出数据，口名不再要求用户理解内部规则。
     */
    /*
     * ★ 2026-11-24：某桶算不出利用率时**照样产出一条 layoutUtil**，payload 带 issue（原因），
     *   不再 `continue` 静默不产出 —— 修前变换卡只能看到"0 条建议"，不知道为什么。
     *   身份与成功时同一把尺子（utilIdentityKey），下游按身份对齐、显示原因。
     */
    const pushIssue = (category: string, name: string, desc: string, code: LayoutUtilIssueCode, reason: string) => {
        out.push({
            fromNodeId: node.id,
            fromPort: "usage",
            sourceKind: "layoutUtil",
            identity: utilIdentityKey(category, name, desc),
            payload: {
                category,
                ...(name ? { name } : {}),
                ...(desc ? { desc } : {}),
                issue: { code, reason },
            },
        });
    };
    const wood = layout?.wood;
    const sets = Math.max(1, Math.round(Number(wood?.sets) || 1));
    const kerfMm = Number(wood?.kerfMm) > 0 ? Number(wood?.kerfMm) : DEFAULT_KERF_MM;
    /*
     * ★ GB-16 P3/P4 与排版卡**同一个模型**（layout/model.layoutModelFromSources，同一组口、同一份本卡设定）：
     *   分桶、参与范围（排除 / 行勾选）、零件几何都只算一次口径 —— 以前这里自己分桶、一维不吃勾选，
     *   卡上显示的与交给变换卡的不是同一批行；P4 判结果是否过期也要「现在的零件几何」。
     */
    const model = layoutModelFromSources(
        sourcesAtPorts(ctx.nodes, ctx.connections, node.id, ctx.producers, LAYOUT_ROW_PORTS),
        sourcesAtPorts(ctx.nodes, ctx.connections, node.id, ctx.producers, ["parts"]),
        layout,
    );
    const woodPicked = model.woodGroups;
    /* 一维按类别分开算（用户给未识别料种指定成木方的，身份用它自己的类别，不并进「木方」）*/
    for (const woodCategory of [...new Set(woodPicked.map((g) => g.category))]) {
        const woodRows = woodPlanRowsOf(woodPicked.filter((g) => g.category === woodCategory));
        if (!woodRows.length) continue;
        for (const r of layoutWood(buildWoodGroups(woodRows), sets, kerfMm)) {
            const name = String(r.name ?? "").trim();
            /* 反推不出（净用量 0 / 排版用量 0）→ 报原因，绝不拿 0 顶替（0% 会把用量算成 0）*/
            if (!(r.utilization > 0)) {
                pushIssue(woodCategory, name, String(r.desc ?? "").trim(), "notComputable", "净用量或排版用量为 0（尺寸缺长、数量为 0 或没排出料），算不出利用率");
                continue;
            }
            out.push({
                fromNodeId: node.id,
                fromPort: "usage",
                sourceKind: "layoutUtil",
                /* 身份 = 类别+名称+描述（用户 2026-11-12 定稿，与分桶键同一把尺子）。
                   一维的 desc = 组键 = 备注解析出的物料描述（woodGroupKey 同源）。 */
                identity: utilIdentityKey(woodCategory, name, String(r.desc ?? "")),
                payload: {
                    category: woodCategory,
                    ...(name ? { name } : {}),
                    ...(String(r.desc ?? "").trim() ? { desc: String(r.desc).trim() } : {}),
                    util: r.utilization,
                    /*
                     * 排版用量（条）= 总根数 ÷ 套数 —— 利用率就是用它反推的（上面那行
                     * solveUtilization 的第二个参数），用户 2026-11-12 要求把它一起带出来显示，
                     * 这样下游能看到"这个百分比是从多少用量算的"，不只是一个孤立的数。
                     */
                    usage: r.layoutQtyPerSet,
                    usageUnit: "条",
                    usageFormula: `排版用量 = 总根数 ${r.stocks.length} 根 ÷ 套数 ${sets} = ${r.layoutQtyPerSet.toFixed(4)} 条`,
                },
            });
        }
    }

    /* ══════ 二维（板材 / 革 / 海绵 / 牛皮 …）══════
     * 行取自「核对表行」口；排版用量取自**已保存的排样结果**。
     * 口径：
     *   分子 Σbase（采购单位，不含利用率）= 排版时落库的用量账本（后端引擎，见 layout/usageLedger.ts）
     *   分母 排版用量（同单位）           = layout/usage.ts 的 layoutUsageOf（三口径：牛皮逐张×填充密度、
     *                                       革布按长度、其余按张+末张实排）
     *   U′ = Σbase ÷ 排版用量。两者同单位才能相除 —— 前两次算错的根子（分子面积、分母张数）。
     *
     * ⚠ 没有结果 = 还没排过 → 不产出（不猜一个"应该的"利用率）。
     */
    const results = layout?.results ?? {};
    const bucketKeys = Object.keys(results);

    if (bucketKeys.length) {
        /*
         * 二维的行取自「排样数据」口（rows + 旧 sheet 并集）—— 与分桶同源
         * （flow/queries.ts layoutModelOf 用的就是同一个口清单 LAYOUT_ROW_PORTS），
         * 两边不同源就会"排的是这批料、反推的是那批料"。
         * 这里的行只用于两件事：① 按 selectedRids 圈出这份结果覆盖的行 ② 与账本比对行内容 hash
         *   （排版后改过就要求重排）。用量本身不在前端算。
         */
        /*
         * ★ 2026-11-15：行必须**带 rid**。
         *   原来只取 `c`，于是反写时无法知道"这一行是不是这次排过的行"——
         *   行级参与选择后，分子（实际用量）必须与分母（排版用量）覆盖同一批行，
         *   否则排了 3 件却按全桶 20 件算用量 → 利用率虚高。
         *   与 useWood1D 同一个坑，这次一起补上。
         */
        for (const rawKey of bucketKeys) {
            const result = results[rawKey] as BusinessLayoutResult | undefined;
            if (!result) continue;
            /* 桶身份 = 结果键（类别|名称|描述）；name/desc 由 persistOutcome 一并存下 */
            const category = String(result.category ?? rawKey).trim();
            const bName = String(result.name ?? "").trim();
            const bDesc = String(result.desc ?? "").trim();
            const group = model.groups.find((g) => g.key === rawKey) ?? null;

            /*
             * ★ GB-16 P4（用户 D1）先判结果还算不算数（唯一判定 layout/freshness.resultFreshnessOf）：
             *   参数 / 皮张 / 零件几何 / 行内容任一和排版那一刻不同 = 过期 → 只报原因，**不反写利用率**；
             *   旧图在排版卡上保留，重排后恢复。改造前的结果没有输入记录，同样判过期。
             */
            const bp = bucketParamsOf(layout, group);
            const freshness = resultFreshnessOf(result, { params: bp.params, containers: bp.containers, group });
            /* ★ 2026-11-27 几何还在加载、老存档又没有几何指纹：先不给建议也不报过期，几何到了自动核对 */
            if (freshness.state === "checking") {
                pushIssue(category, bName, bDesc, "checking", `${freshness.reason}；核对完再给利用率建议`);
                continue;
            }
            if (freshness.state === "stale" || !group) {
                pushIssue(category, bName, bDesc, "stale", `${staleText(freshness)}。旧排版图保留；重排后才会反写利用率`);
                continue;
            }
            /*
             * ★ 2026-11-15 行级参与选择：**分子只算这份结果覆盖的行** —— 判据是落库的 `result.selectedRids`
             *   （= 那次请求实际送排的行），不是界面上的当前选择（改了勾选没重排、反写不该跟着飘）。
             *   新鲜 ⇒ 送排的零件都还在本桶（freshness 已核对），按 rid 直接取行。
             */
            const sent = new Set((result.selectedRids ?? []).map(String));
            const rowsOfBucket = group.rows.filter((r) => sent.has(r.rid));
            /* 料种 / 规格（版数 / 板规格 / 门幅）= 本桶的（分桶时同一个注册表口径给出，含 D10 指定）*/
            const kind = group.kind;
            const spec = group.spec;
            const hideVersion = spec.method === "hide" ? spec.version : 0;

            /* 逐板元数据（排版用量的"末张只算已用部分"靠它）*/
            const bucketPlates = Array.isArray(result.costproPlates)
                ? (result.costproPlates as unknown[])
                : [];

            /* 排版用量（采购单位）—— 唯一实现，不在这里另算 */
            const usage = layoutUsageOf({
                category,
                kind,
                mode: result.mode === "strip" ? "strip" : "sheets",
                stripUsedMm: Number(result.stripWidth) || 0,
                /*
                 * ★ 2026-11-15 架构定稿：板长**只读结果自带**的 costproPlateL（后端返回）。
                 *   原来写 `materialLengthMm || result.costproPlateL` —— 把界面当前值放第一位，
                 *   于是改了板材规格没重排，反写利用率跟着飘
                 *   （实测：同一份结果，界面板长 2440→1220，利用率从 69.76% 变 34.88%）。
                 *   缺这个字段就是缺，**不回退界面值**（下面用 ok=false 明确拒绝）。
                 */
                plateL: Number(result.costproPlateL) || 0,
                sheets:
                    Number(result.sheets) ||
                    Number(result.costproSheets) ||
                    bucketPlates.length,
                plates: bucketPlates as never,
                hideVersion,
                /**
                 * 套数 —— **只读结果自带**（后端回显的 `sets`），不再读界面 `params.sets`。
                 *
                 * 为什么必须除套数（用户 2026-11-13 指出的口径）：
                 *   · 发请求时件数已乘套数（params.ts `qty * sets`）→ 后端结果是 **N 套总量**
                 *   · layoutUsageOf 的约定是"三条最后都 ÷ 生产套数"（usage.ts:21）
                 *   · 传 1 就等于没除 → 反推利用率 = 单套净用量 ÷ N套用量 → **偏小 N 倍**
                 *
                 * 为什么不能读界面值（2026-11-15 定稿）：
                 *   读 `params.sets` 就是"用当前状态解释历史结果" —— 改了套数没重排，
                 *   反写跟着飘。与板长、容器面积是同一个病根，一起关掉后门。
                 *
                 * 为什么只能由后端回显、不能反推：
                 *   件数已经乘过了，后端看到 `qty=6` 时无法区分「6 件×1 套」与「2 件×3 套」，
                 *   信息在请求侧就不可逆 —— 所以请求显式带 sets，结果原样回显。
                 *   ⚠ 老结果没这个字段时按 1 处理，但**绝不回读界面值**（宁缺勿假）。
                 */
                sets: Math.max(1, Math.trunc(Number(result.sets) || 0) || 1),
            });

            /* 用量算不出（缺字段 / 模式与采购单位不符）→ 报原因，不换口径硬算 */
            if (!usage.ok) {
                pushIssue(category, bName, bDesc, "usage", usage.reason);
                continue;
            }

            /*
             * 反推利用率：U′ = Σ base ÷ 排版用量（layout/usageLedger.ts，唯一实现）。
             *   分子只来自排版时落库的用量账本（后端引擎、与核算同一入口），按 rid 对应；
             *   rowsOfBucket 已按本次送排的行（selectedRids）过滤 —— 与账本覆盖同一批行。
             */
            const solved = solveFromLedger(result.usageLedger as UsageLedger | undefined, rowsOfBucket, usage.value);
            if (!solved.ok) {
                pushIssue(category, bName, bDesc, solved.code === "needsUtilInput" ? "needsUtilInput" : "notComputable", solved.reason);
                continue;
            }
            /*
             * 规格一致性（只提示，不改数）：反推用的是**本次排版**的板 / 门幅（结果落库的 nestSpec），
             *   核算 / BOM 用的是**备注里写的**规格（桶规格）。不同 → 采用后 BOM 与排版用量差这个比例。
             *   ★ GB-16 P3 从板材扩到卷材（门幅）；同桶规格唯一，所以整桶的行一起报。
             */
            /* 老结果没有 nestSpec：板材的排版板记在用量账本 sheetSpec 里（同一次请求写下的，不是界面值）*/
            const ledgerSpec = (result.usageLedger as UsageLedger | undefined)?.sheetSpec ?? null;
            const nestSpec =
                (result.nestSpec as { mode?: string; widthMm?: number; lengthMm?: number } | undefined) ??
                (ledgerSpec ? { mode: "sheets", widthMm: ledgerSpec.widthMm, lengthMm: ledgerSpec.lengthMm } : undefined);
            const specMismatch = (() => {
                if (!nestSpec) return undefined;
                const rows = rowsOfBucket.map((_, i) => i + 1);
                if (spec.method === "sheet" && nestSpec.mode === "sheets") {
                    const sheet = [Number(nestSpec.widthMm) || 0, Number(nestSpec.lengthMm) || 0].sort((x, y) => x - y);
                    const remark = [spec.widthMm, spec.lengthMm].sort((x, y) => x - y);
                    if (!(sheet[0] > 0 && remark[0] > 0)) return undefined;
                    if (Math.abs(sheet[0] - remark[0]) <= 0.5 && Math.abs(sheet[1] - remark[1]) <= 0.5) return undefined;
                    return {
                        rows,
                        remark: `${spec.lengthMm}×${spec.widthMm}`,
                        sheet: `${nestSpec.lengthMm}×${nestSpec.widthMm}`,
                        bomRatio: (sheet[0] * sheet[1]) / (remark[0] * remark[1]),
                    };
                }
                if (spec.method === "roll" && nestSpec.mode === "strip") {
                    const w = Number(nestSpec.widthMm) || 0;
                    if (!(w > 0 && spec.widthMm > 0) || Math.abs(w - spec.widthMm) <= 0.5) return undefined;
                    return { rows, remark: `门幅 ${spec.widthMm}`, sheet: `门幅 ${w}`, bomRatio: w / spec.widthMm };
                }
                return undefined;
            })();
            out.push({
                fromNodeId: node.id,
                fromPort: "usage",
                sourceKind: "layoutUtil",
                /*
                 * 身份 = 类别 + 名称 + 描述（用户 2026-11-12 定稿）：
                 * 二维一个桶一料，同类别同名称、板规格不同（描述不同）也是不同的桶，
                 * 必须分开登记 —— 与分桶键同一把尺子。
                 * payload 与身份一致（之前 payload 丢了 name/desc → 下游去重把不同桶顶掉、
                 * 胶囊也显示不出是哪种料）。
                 */
                identity: utilIdentityKey(category, bName, bDesc),
                payload: {
                    category,
                    ...(bName ? { name: bName } : {}),
                    ...(bDesc ? { desc: bDesc } : {}),
                    util: solved.util,
                    /*
                     * 排版用量（采购单位：张 / 米 / SF，随类别口径变）+ 它的算式。
                     * 利用率就是 solveFromLedger 用它反推的，一起带给下游（用户 2026-11-12）。
                     */
                    usage: usage.value,
                    usageUnit: usage.unit,
                    ...(specMismatch ? { specMismatch } : {}),
                    usageFormula:
                        `${usage.formula}｜分子 Σbase ${solved.baseSum.toFixed(4)}（${solved.rowCount} 行）` +
                        (solved.specMissingRows ? `｜⚠ ${solved.specMissingRows} 行备注没写规格，按类别默认值算` : ""),
                },
            });
        }
    }

    return out;
};

/**
 * ★ 2026-11-17（用户口径乙）：**组是一个普通产出者**，它产出的就是「成员的源合集」。
 *
 * 为什么这样做（而不是在读取端"穿透展开"）：
 *   用户口径：「组只是把同一个业务卡集中到一起，然后可以集中连线…
 *              组就相当于一个容器，不改变任何业务逻辑」。
 *   把"组代表成员数据"做成**组的产出**，那么：
 *     · `collectInboundSources` 不需要认识组 —— 所有 producer 一视同仁（无穿透）
 *     · 下游拿到的源与"逐条连线"时完全一样，`viaGroupId` 只作溯源标记
 *     · 加一个新的组或新的成员类型，本函数与注册表自动覆盖
 *   这是本架构里组唯一存在的地方：**产出端**。
 *
 * 三条纪律：
 *   ① 成员顺序走 `groupOrderOf`（照标的 RH 分行容差），与整理/网格同口径 ——
 *      否则同一排 y 差 10px 会被拆成两排，下游行序与画布视觉对不上。
 *   ② 每个成员用它**自己的 producer**（不在这里重写各类卡的产出逻辑）。
 *   ③ 空组产出空数组（容器里没东西 → 没有数据可流，不猜）。
 */
const groupProducer: SourceProducer = (node, ctx) => {
    /* ctx 可选（SourceProducer 签名如此）：没有上下文就无从知道成员，直接不产出，不猜 */
    if (!ctx) return [];
    const members = groupOrderOf(ctx.nodes.filter((n) => n.groupId === node.id && n.kind !== "group"));
    const out: FlowSource[] = [];
    for (const member of members) {
        const produce = ctx.producers.get(nodeTypeOf(member));
        if (!produce) continue; // 成员不产原始数据 → 与直连时一致：不出现在结果里
        for (const source of produce(member, ctx)) {
            out.push({
                ...source,
                /*
                 * fromPort 用成员自己的真实出口（成员 producer 已填）。
                 * 这里**不改**它 —— 组线没有自己的端口语义，硬塞一个会覆盖真实口，
                 * 造成"折叠时 rows、还原后 table"那种不一致（S3 踩过）。
                 */
                viaGroupId: node.id,
            });
        }
    }
    return out;
};

export const SOURCE_PRODUCERS: ReadonlyMap<string, SourceProducer> = new Map<string, SourceProducer>([
    /* ★ 2026-12-09 产品主图只产规格数据（它只有一个出口）；模板图片产图片 + 行 */
    ["product-image", productImageProducer],
    ["template-image", imageProducer],
    /** ★ 2026-12-21 修复：换成专属的 imageGenProducer，不再复用 imageProducer——
     *  后者会一并读 biz.rows 对外广播成 sourceKind:"rows"，生图卡不该有这条能力（见上面注释）。*/
    ["image-generate", imageGenProducer],
    ["dxf", dxfProducer],
    ["review", rowsProducer],
    ["sheet", rowsProducer],
    ["contour", contourProducer],
    /* 排版：产出每类物料的利用率（用户 2026-11-10 定稿，接入变换）*/
    ["nesting", nestingProducer],
    /*
     * 变换：产出「变换后的用料表行」（用料表 → 变换 → BOM 的唯一通路）。
     * 用户 2026-11-11 定稿：变换只作用在用料表上，输出仍是用料表 → BOM 调引擎。
     */
    ["transform", transformProducer],
    /* ★ 2026-11-17：组 —— 产出成员源合集（唯一存在组的地方，见 groupProducer 注释）*/
    ["group", groupProducer],
]);

/** 这个节点会不会产出原始数据（= 能不能当上游）*/
export function isSourceNode(node: NodeModel): boolean {
    return SOURCE_PRODUCERS.has(nodeTypeOf(node));
}
