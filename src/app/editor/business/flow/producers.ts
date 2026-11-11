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
import { tableConfigOf } from "../../nodes/table/tableModel";
import type { FlowSource, SourceProducer } from "./source";
import { nodeTypeOf } from "./source";
import { utilIdentityKey } from "../layout/metrics";
import { sourcesAtPort } from "./source";
import { buildWoodGroups, layoutWood, DEFAULT_KERF_MM } from "../layout/wood1d";
import { parseRemarkParams, polygonAreaMm2, solveUtilization2D } from "../layout/util2d";
import { layoutUsageOf } from "../layout/usage";
import { COL } from "../reviewRows";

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
        | { attachment?: { path?: string; mimeType?: string }; rows?: { rid?: string; c?: string[]; box?: number[] }[] }
        | undefined;
    const out: FlowSource[] = [];

    const path = String(biz?.attachment?.path ?? "").trim();
    if (path) {
        out.push({
            fromNodeId: node.id,
            fromPort: "",
            sourceKind: "image",
            identity: path,
            payload: { path, mimeType: String(biz?.attachment?.mimeType ?? "image/png") },
        });
    }

    /* 识别出来的行：每行一份原始数据，身份 = 行 rid（与后端 uuid 同源，稳定）*/
    for (const row of biz?.rows ?? []) {
        const rid = String(row?.rid ?? "").trim();
        if (!rid) continue; // 没有行身份的非法行不收（不猜）
        out.push({
            fromNodeId: node.id,
            fromPort: "",
            sourceKind: "rows",
            identity: rid,
            payload: {
                rid,
                c: (row.c ?? []).map((x) => String(x ?? "")),
                ...(Array.isArray(row.box) && row.box.length === 4 ? { box: row.box } : {}),
            },
        });
    }

    return out;
};

/** 图纸 DXF：一份原始数据 = 一份图纸（rows 是解析出来的行，随身份一起走）*/
const dxfProducer: SourceProducer = (node) => {
    const biz = businessOf(node) as
        | { dxf?: { sourceSha256?: string }; rows?: { c?: string[] }[]; attachment?: { path?: string } }
        | undefined;
    const sha = String(biz?.dxf?.sourceSha256 ?? "").trim();
    if (!sha) return []; // 还没解析 → 没有原始数据
    const rows = (biz?.rows ?? []).map((r) => (Array.isArray(r?.c) ? r.c.map((x) => String(x ?? "")) : []));
    /**
     * ★ 几何随身份一起走（2026-11-09 补）。
     *   以前只传 {sha256, rows}：下游（排版）拿不到点集，无法排样。
     *   parts 从**已解析的缓存**同步取（解析在卡片挂载/上传时已经做过），
     *   取不到就是 null —— 不在这里触发解析（producer 是同步纯函数）。
     */
    const path = String(biz?.attachment?.path ?? "");
    const parts = path ? cachedDxfParts(path) : null;
    return [
        {
            fromNodeId: node.id,
            fromPort: "",
            sourceKind: "dxf",
            identity: sha,
            payload: { sha256: sha, rows, path, parts: parts ?? [] },
        },
    ];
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
                      source?: { path?: string };
                      imageWidth?: number;
                      imageHeight?: number;
                      contours?: unknown[];
                  }>;
              };
          }
        | undefined;
    const frames = biz?.contour?.frames ?? [];
    const out: FlowSource[] = [];
    for (const frame of frames) {
        const path = String(frame?.source?.path ?? "").trim();
        const contours = frame?.contours;
        if (!path || !Array.isArray(contours) || contours.length === 0) continue;
        out.push({
            fromNodeId: node.id,
            fromPort: "",
            sourceKind: "parts",
            identity: String(frame?.id ?? path),
            payload: {
                path,
                imageWidth: Number(frame?.imageWidth) || 0,
                imageHeight: Number(frame?.imageHeight) || 0,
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
const rowsProducer: SourceProducer = (node) => {
    const cards = tableConfigOf(node).rowCards;
    return cards.map((card) => ({
        fromNodeId: node.id,
        fromPort: "",
        sourceKind: "rows" as const,
        identity: String(card.rid ?? ""),
        payload: { rid: String(card.rid ?? ""), c: card.c.slice(), ...(card.box ? { box: card.box } : {}) },
    }));
};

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
 * 排版节点 → 变换：**只产出用户手动写回过的利用率**。
 *
 * ★ 2026-11-11 用户定稿（反写从自动改手动）：
 *   以前排版一算完就把利用率塞给变换 —— 但排出来的数只是**建议值**
 *   （套数、刀口、余料策略一变它就变），自动生效等于替用户做决定。
 *   现在必须用户在排版卡点过「写回利用率」→ 登记进 business.layout.utilWritten → 这里才产出。
 *   重排后数字变了**不自动跟**：排版卡显示「已写回 X%（当前 Y%，点击更新）」，
 *   用户再点一次才更新 —— 每次变化都过用户的手。
 *
 * 利用率算法不在这里：读登记里的快照值就行。
 *   "从一份排版结果算利用率"的唯一 owner = layout/metrics.ts 的 resultUtilizationDecimal
 *   （排版卡写回那一刻调用它，把结果存进登记）。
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
     * 只读「用料表行」口（第 3 步：一维专用口）；反推算法在 layout/wood1d.ts。
     */
    const wood = layout?.wood;
    const sets = Math.max(1, Math.round(Number(wood?.sets) || 1));
    const kerfMm = Number(wood?.kerfMm) > 0 ? Number(wood?.kerfMm) : DEFAULT_KERF_MM;
    const woodRows = sourcesAtPort(ctx.nodes, ctx.connections, node.id, ctx.producers, "sheet")
        .filter((s) => s.sourceKind === "rows")
        .map((s) => ((s.payload as { c?: string[] }).c ?? []).slice());
    if (woodRows.length) {
        for (const r of layoutWood(buildWoodGroups(woodRows), sets, kerfMm)) {
            /* 反推不出（净用量 0 / 排版用量 0）→ 不产出，绝不拿 0 顶替（0% 会把用量算成 0）*/
            if (!(r.utilization > 0)) continue;
            const name = String(r.name ?? "").trim();
            out.push({
                fromNodeId: node.id,
                fromPort: "",
                sourceKind: "layoutUtil",
                /* 身份 = 类别+规格名：一维同类别多个原料规格要分开对齐 */
                identity: utilIdentityKey(WOOD_CATEGORY, name),
                payload: { category: WOOD_CATEGORY, ...(name ? { name } : {}), util: r.utilization },
            });
        }
    }

    /* ══════ 二维（板材 / 革 / 海绵 / 牛皮 …）══════
     * 行取自「核对表行」口；排版用量取自**已保存的排样结果**。
     * 口径**完全照源项目**：
     *   Σ实际用量（采购单位）= Σ(净用量 ÷ 系数 ÷ 该行利用率)，系数按每行备注解析
     *   排版用量（同单位）   = layout/usage.ts 的 layoutUsageOf（三口径：牛皮逐张×填充密度、
     *                          革布按长度、其余按张+末张实排）
     * 两者同单位才能相除 —— 这是前两次算错的根子（分子面积、分母张数）。
     *
     * ⚠ 没有结果 = 还没排过 → 不产出（不猜一个"应该的"利用率）。
     */
    const results = layout?.results ?? {};
    const bucketKeys = Object.keys(results);

    /* 【临时诊断】每次产出都打一行摘要 —— 即使 results 为空也能定位 */
    {
        const rowsAtRowsPort = sourcesAtPort(ctx.nodes, ctx.connections, node.id, ctx.producers, "rows")
            .filter((x) => x.sourceKind === "rows").length;
        const rowsAtSheetPort = sourcesAtPort(ctx.nodes, ctx.connections, node.id, ctx.producers, "sheet")
            .filter((x) => x.sourceKind === "rows").length;
        const first = bucketKeys.length ? (results[bucketKeys[0]] as Record<string, unknown>) : null;
        const plates = first ? (first.costproPlates as unknown[] | undefined) : undefined;
        console.warn("[排版利用率] 本次产出", {
            一维木方条数: out.length,
            二维结果桶: bucketKeys,
            核对表行数: rowsAtRowsPort,
            用料表行数: rowsAtSheetPort,
            参数: layout?.params
                ? { binLength: (layout.params as { binLength?: number }).binLength, binWidth: (layout.params as { binWidth?: number }).binWidth }
                : null,
            首桶: first
                ? {
                      mode: first.mode,
                      sheets: first.sheets,
                      costproSheets: first.costproSheets,
                      costproPlateL: first.costproPlateL,
                      有costproPlates: Array.isArray(plates) ? plates.length : 0,
                  }
                : null,
        });
    }

    if (bucketKeys.length) {
        /*
         * 二维的行取自**核对表**（rows 口）—— 用户 2026-11-11 确认：
         * 「核对表也用这些数据，只是刚才没有填」。
         *   反推利用率需要的 备注（解析板规格→系数）与 利用率列，核对表里**本来就有**，
         *   只是要用户填；没填时按类别默认系数、利用率按 1 兜底（引擎同款兜底）。
         */
        const tableRows = sourcesAtPort(ctx.nodes, ctx.connections, node.id, ctx.producers, "rows")
            .filter((s) => s.sourceKind === "rows")
            .map((s) => ((s.payload as { c?: string[] }).c ?? []).slice());
        /* ⚠ 不再需要材料宽：布类/革类的门幅已含在 fabricCoeff 里，板材看板长板宽（layout/usage.ts 内部取）*/
        const materialLengthMm = Number(layout?.params?.binLength) || 0;
        /* 容器轮廓真实面积（m²，牛皮口径要它；鞋带公式，不是外接框）*/
        const containerAreasM2 = (layout?.containers ?? []).map(
            (c) => polygonAreaMm2((c?.points ?? []) as ReadonlyArray<readonly [number, number]>) / 1e6,
        );

        for (const rawKey of bucketKeys) {
            const result = results[rawKey];
            if (!result) continue;
            /* 桶键目前 = 类别（分桶键改造见 layout/queries 的 bucketKeyOf）*/
            const category = rawKey.trim();
            const rowsOfBucket = tableRows.filter(
                (r) => String(r[COL.category] ?? "").trim() === category,
            );
            /* 【临时诊断】桶有结果但匹配不到行 → 说明"上游行"没到这个口或类别名不一致 */
            if (!rowsOfBucket.length) {
                console.warn(
                    "[排版利用率] 桶「" + category + "」跳过：没有匹配的行",
                    {
                        结果键: rawKey,
                        上游行数: tableRows.length,
                        上行类别样例: [...new Set(tableRows.map((r) => String(r[COL.category] ?? "").trim()))].slice(0, 8),
                    },
                );
                continue;
            }

            /* 牛皮版本数 = 该桶各行备注括号第一个数的平均（源项目 usageRidIndex.js:104）*/
            const vers = rowsOfBucket
                .map((r) => parseRemarkParams(String(r[COL.remark] ?? ""), category).v1)
                .filter((v) => v > 0);
            const hideVersion = vers.length ? vers.reduce((a, b) => a + b, 0) / vers.length : 0;

            /* 排版用量（采购单位）—— 唯一实现，不在这里另算 */
            const usage = layoutUsageOf({
                category,
                mode: result.mode === "strip" ? "strip" : "sheets",
                stripUsedMm: Number(result.stripWidth) || 0,
                plateL: materialLengthMm || Number(result.costproPlateL) || 0,
                sheets:
                    Number(result.sheets) ||
                    Number(result.costproSheets) ||
                    (result.costproPlates?.length ?? 0),
                plates: (result.costproPlates ?? []) as never,
                ...(containerAreasM2.length ? { containersAreaM2: containerAreasM2 } : {}),
                hideVersion,
                sets: 1,
            });

            const solved = solveUtilization2D({ category, rows: rowsOfBucket, usage });
            /* 反推不出（净用量 0 / 排版用量 0）→ 不产出，绝不拿 0 顶替 */
            /* 【临时诊断】把跳过原因和关键输入打出来 */
            if (!solved.ok || !(solved.util! > 0)) {
                console.warn("[排版利用率] 桶「" + category + "」算出失败", {
                    原因: solved.reason,
                    Σ实际用量: solved.actualSum,
                    排版用量: usage.value,
                    排版口径: usage.formula,
                    行数: rowsOfBucket.length,
                    板长: materialLengthMm || result.costproPlateL,
                    sheets: result.sheets,
                    costproSheets: result.costproSheets,
                    有costproPlates: Array.isArray(result.costproPlates) ? result.costproPlates.length : 0,
                    mode: result.mode,
                });
                continue;
            }
            out.push({
                fromNodeId: node.id,
                fromPort: "",
                sourceKind: "layoutUtil",
                /* 二维按类别整体（name 留空 = 整类别，见 utilIdentityKey 注释）*/
                identity: utilIdentityKey(category),
                payload: { category, util: solved.util! },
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
]);

/** 这个节点会不会产出原始数据（= 能不能当上游）*/
export function isSourceNode(node: NodeModel): boolean {
    return SOURCE_PRODUCERS.has(nodeTypeOf(node));
}
