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
import { businessOf } from "../types";
import { ridOfTaskRow, rowIdOf, tableConfigOf, type TableRowCard } from "../../nodes/table/tableModel";
import type { FlowSource, LayoutUtilIssueCode, SourceProducer } from "./source";
import { nodeTypeOf } from "./source";
import { groupOrderOf } from "../groupRules";
import { utilIdentityKey } from "../layout/metrics";
import { LAYOUT_ROW_PORTS, sourcesAtPorts } from "./source";
import { buildWoodGroups, layoutWood, DEFAULT_KERF_MM } from "../layout/wood1d";
import { solveFromLedger, type UsageLedger } from "../layout/usageLedger";
import { materialDescOf, materialKindOf, parseRemarkParams } from "../layout/materialRules";
import { layoutUsageOf } from "../layout/usage";
import { COL } from "../reviewRows";
import { rowPartsOf, type RowPartInfo } from "../rowParts";

/** 一维排版只处理木方（源码 buildWoodGroups 同口径）*/
const WOOD_CATEGORY = "木方";
import { transformProducer } from "./transformProducer";
import { cachedDxfParts } from "../dxf/use-dxf-parts";

/**
 * 图片（产品主图 / 模板图片）：产出**两种**原始数据。
 *
 *   ① image 形态 —— 图片本身（轮廓要它算几何）
 *   ② rows  形态 —— 识别出来的行（核对表要它铺表格）
 *
 * ★ 为什么行存在图片节点上（用户 2026-11-08 架构）：
 *   「原始数据有唯一身份，不管传到几个节点，只有一份」。
 *   识别产出的行就是"这张图的原始数据"，所以真身在**图片节点**（business.rows，与 DXF 同款位置）。
 *   核对表/用料表拿到的都是投影 —— 两张核对表连同一张图，只有一份真身，天然唯一。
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
        | { dxf?: { sourceSha256?: string }; rows?: { c?: string[] }[]; attachment?: { path?: string } }
        | undefined;
    const sha = String(biz?.dxf?.sourceSha256 ?? "").trim();
    if (!sha) return []; // 还没解析 → 没有原始数据
    const out: FlowSource[] = [];

    /* ① 行：与核对表同形态（每行一份，身份 = 行 rid）*/
    (biz?.rows ?? []).forEach((r, index) => {
        const rid = ridOfTaskRow(sha, index);
        out.push({
            fromNodeId: node.id,
            /* 真身 = DXF 卡自己（行由它解析产出）*/
            ownerNodeId: node.id,
            fromPort: "rows",
            sourceKind: "rows",
            identity: rid,
            payload: { rid, c: Array.isArray(r?.c) ? r.c.map((x) => String(x ?? "")) : [] },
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
        payload: { sha256: sha, path, parts: path ? (cachedDxfParts(path) ?? []) : [] },
    });
    return out;
};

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
function partFieldsOf(rid: string, info: RowPartInfo | undefined): { partKey?: string; partInferred?: true } {
    if (!info || !info.partKey || info.partKey === rid) return {};
    return { partKey: info.partKey, ...(info.inferred ? { partInferred: true as const } : {}) };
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
     * 2026-11-14：一维/二维由**类别**路由（buildWoodGroups 内部只吃"木方"，
     * 与本文件 L32-33 的 WOOD_CATEGORY 同口径），不由端口路由 ——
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
    const woodRows = sourcesAtPorts(ctx.nodes, ctx.connections, node.id, ctx.producers, LAYOUT_ROW_PORTS)
        .filter((s) => s.sourceKind === "rows")
        .map((s) => ((s.payload as { c?: string[] }).c ?? []).slice());
    if (woodRows.length) {
        for (const r of layoutWood(buildWoodGroups(woodRows), sets, kerfMm)) {
            const name = String(r.name ?? "").trim();
            /* 反推不出（净用量 0 / 排版用量 0）→ 报原因，绝不拿 0 顶替（0% 会把用量算成 0）*/
            if (!(r.utilization > 0)) {
                pushIssue(WOOD_CATEGORY, name, String(r.desc ?? "").trim(), "notComputable", "净用量或排版用量为 0（尺寸缺长、数量为 0 或没排出料），算不出利用率");
                continue;
            }
            out.push({
                fromNodeId: node.id,
                fromPort: "usage",
                sourceKind: "layoutUtil",
                /* 身份 = 类别+名称+描述（用户 2026-11-12 定稿，与分桶键同一把尺子）。
                   一维的 desc = 组键 = 备注解析出的物料描述（woodGroupKey 同源）。 */
                identity: utilIdentityKey(WOOD_CATEGORY, name, String(r.desc ?? "")),
                payload: {
                    category: WOOD_CATEGORY,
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
        const tableRows = sourcesAtPorts(ctx.nodes, ctx.connections, node.id, ctx.producers, LAYOUT_ROW_PORTS)
            .filter((s) => s.sourceKind === "rows")
            .map((s) => {
                const p = s.payload as { rid?: string; c?: string[] };
                return { rid: String(p.rid ?? ""), c: (p.c ?? []).slice() };
            });
        /* ⚠ 不再需要材料宽：布类/革类的门幅已含在 fabricCoeff 里，板材看板长板宽（layout/usage.ts 内部取）*/
        /*
         * ★ 2026-11-15：**删掉** `const materialLengthMm = Number(layout?.params?.binLength)`。
         *   它是"用当前界面参数解释历史结果"的源头之一 —— 排版用的板长已经在结果里
         *   （costproPlateL），producer 只该读它；留着这行等于给界面值开后门。
         */
        /*
         * ★ 2026-11-24：**不再读 costproContainers**。
         *   它只有 sparrow 的最终结果带（nestfab 与中间帧都没有），牛皮皮面积一缺就静默落回
         *   "按张"算 → 单位错配（KS1315 反推出 31.35）。皮的真实面积两个引擎、两种帧都在
         *   逐张数据 costproPlates[].sheetAreaMm2 里（后端 nestStats 算，前端 buildPlateMetas 透传），
         *   layoutUsageOf 直接读它。costproContainers 仍供画布画皮框（LayoutStage），与计算无关。
         */
        for (const rawKey of bucketKeys) {
            const result = results[rawKey] as Record<string, unknown> | undefined;
            if (!result) continue;
            /*
             * ★ 2026-11-11：结果键 = **桶 key（类别|名称|描述）**。
             *   反推利用率必须取**这个桶自己的行** —— 同类别下不同名称/板规格是不同种料，
             *   混在一起算会和排样结果对不上。
             *   桶身份优先读结果里存的 name/desc（persistOutcome 写进去的）；
             *   老数据（只按类别存的）没有 name/desc → 退化为按类别匹配，保持兼容。
             */
            const bCategory = String((result.category as string | undefined) ?? rawKey).trim();
            const bName = String((result.name as string | undefined) ?? "").trim();
            const bDesc = String((result.desc as string | undefined) ?? "").trim();
            const category = bCategory;

            const bucketRows = tableRows.filter((r) => {
                const c = r.c;
                if (String(c[COL.category] ?? "").trim() !== bCategory) return false;
                if (!bName && !bDesc) return true; // 老数据：整类别都算（兼容）
                if (bName && String(c[COL.name] ?? "").trim() !== bName) return false;
                if (bDesc) {
                    const rp = parseRemarkParams(String(c[COL.remark] ?? ""), bCategory);
                    const rowDesc = materialDescOf(materialKindOf(bCategory), c, rp);
                    if (rowDesc !== bDesc) return false;
                }
                return true;
            });
            /* 该桶在核对表里没有行 → 算不出实际用量（不猜），报原因 */
            if (!bucketRows.length) {
                pushIssue(category, bName, bDesc, "noRows", "排版卡「排样数据」口上找不到这个桶的行（核对表没连，或行的类别/名称/备注改过），算不出实际用量");
                continue;
            }

            /*
             * ★ 2026-11-15 行级参与选择：**分子只算这份结果覆盖的行**。
             *
             *   判据来自落库的 `result.selectedRids`（= 那次请求实际送排的行），
             *   **不是**界面上的当前选择 ——
             *   用当前选择就等于"改了勾选没重排、反写数字跟着飘"，
             *   正是我们刚修掉的那个病根（见 check:selfcontained）。
             *
             *   老结果没有这个字段 → 当时整桶都排了 → 全量参与（如实，不是兜底猜值）。
             *   过滤后一行不剩 → 这个桶不产出（宁缺勿假），下游变换卡自然没有这条建议。
             */
            const covered = Array.isArray(result.selectedRids)
                ? new Set((result.selectedRids as readonly string[]).map(String))
                : null;
            const rowsOfBucket = covered
                ? bucketRows.filter((r) => r.rid && covered.has(r.rid))
                : bucketRows;
            if (!rowsOfBucket.length) {
                pushIssue(category, bName, bDesc, "noRows", "这次排版送排的行在表里都找不到了（行被删或重新识别过），请重排");
                continue;
            }

            /* 牛皮版本数 = 该桶各行备注括号第一个数的平均（源项目 usageRidIndex.js:104）*/
            const vers = rowsOfBucket
                .map((r) => parseRemarkParams(String(r.c[COL.remark] ?? ""), category).v1)
                .filter((v) => v > 0);
            const hideVersion = vers.length ? vers.reduce((a, b) => a + b, 0) / vers.length : 0;

            /* 逐板元数据（排版用量的"末张只算已用部分"靠它）*/
            const bucketPlates = Array.isArray(result.costproPlates)
                ? (result.costproPlates as unknown[])
                : [];

            /* 排版用量（采购单位）—— 唯一实现，不在这里另算 */
            const usage = layoutUsageOf({
                category,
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
             * 板规格一致性（只提示，不改数）：板材反推用的是**本次排版板**（账本 sheetSpec），
             *   核算/BOM 用的是**备注里写的板规格**。两者不同 → 采用后 BOM 与排版用量会差这个面积比。
             *   比较不分长宽顺序（2440*1220 与 1220*2440 是同一块板）。
             */
            const ledgerSpec = (result.usageLedger as UsageLedger | undefined)?.sheetSpec ?? null;
            const specMismatch = (() => {
                if (!ledgerSpec || materialKindOf(category) !== "board") return undefined;
                const sheet = [ledgerSpec.lengthMm, ledgerSpec.widthMm].sort((a, b) => a - b);
                const bad: number[] = [];
                let remarkSpec: [number, number] | null = null;
                rowsOfBucket.forEach((r, i) => {
                    const rp = parseRemarkParams(String(r.c[COL.remark] ?? ""), category);
                    const spec = [Number(rp.v1) || 0, Number(rp.v2) || 0].sort((a, b) => a - b) as [number, number];
                    if (!(spec[0] > 0 && spec[1] > 0)) return;
                    if (Math.abs(spec[0] - sheet[0]) > 0.5 || Math.abs(spec[1] - sheet[1]) > 0.5) {
                        bad.push(i + 1);
                        remarkSpec ??= [Number(rp.v1), Number(rp.v2)];
                    }
                });
                if (!bad.length || !remarkSpec) return undefined;
                const ratio = (sheet[0] * sheet[1]) / (remarkSpec[0] * remarkSpec[1]);
                return {
                    rows: bad,
                    remark: `${remarkSpec[0]}×${remarkSpec[1]}`,
                    sheet: `${ledgerSpec.lengthMm}×${ledgerSpec.widthMm}`,
                    /* 采用后 BOM 用量 ÷ 排版用量（>1 = BOM 偏多）*/
                    bomRatio: ratio,
                };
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
    ["product-image", imageProducer],
    ["template-image", imageProducer],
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
