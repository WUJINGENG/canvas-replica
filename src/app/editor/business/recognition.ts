/**
 * recognition.ts —— 图片识别**整条链路**（准备 → 提交 → 按图分发 → 定稿）。
 *
 * 为什么收到一个文件（对应源项目 project.tsx 里的 handleAgentRunRecognitionBatch）：
 *   这条链路有 6 个必须同时成立的约束（见下），散在组件里就会有一处漏改：
 *     ① **一张图 = 一张核对表**（各自独立，互不影响）；
 *     ② N 张图必须合成**一个**任务提交 —— 用户级最多 3 个并发任务，拆成 N 个必撞 429；
 *     ③ 回填**只认项身份**：itemId 形如 `p|attachments/xxx.png`，与节点侧存的附件路径精确相等；
 *        认不出的项**不贴**（宁可不处理，也不贴错图）；
 *     ④ 只解析**这一张图**的 item（`rowsFromRecognition([item])`），不能把全部 items 一起解析；
 *     ⑤ 终态判据用 `rawText`（后端不解析 rows，恒为 []）；
 *     ⑥ 整批结束仍未拿到结果的表 → 明确标失败，不能一直转圈。
 *
 * 行身份：由**后端**在识别完成时发放（`items[].rowUids`，一次性 uuid），前端只读不造。
 *
 * 本文件不依赖 React：画布读写通过 `CanvasOps` 注入，便于断言与复用。
 */
import type { NodeModel } from "../nodes/nodeModel";
import type { ConnectionModel } from "../nodes/demoConnections";
import { BUSINESS_NODE_TYPES } from "./plugin";
import { businessOf, withBusiness } from "./types";
import { createCardOfRegisteredType } from "../creation";
import { businessLink } from "./relations";
import { placeRightOf, rectsOf, reviewTitleFor } from "./placement";
import { rowsFromRecognition, type ReviewRow } from "./reviewRows";

import { getBackend } from "../../platform/backend";
import { detectFromFileName } from "./dxf/name-category.js";
import { setRun } from "./run";

/** 画布读写接口（把 React 状态隔离在外面，本模块只算逻辑） */
export type CanvasOps = {
    getNodes: () => NodeModel[];
    getConnections: () => ConnectionModel[];
    patchNodes: (fn: (prev: NodeModel[]) => NodeModel[]) => void;
    patchConnections: (fn: (prev: ConnectionModel[]) => ConnectionModel[]) => void;
};

/** 一张待识别的图（由上传环节产出） */
export type RecognitionImageInput = {
    /**
     * 图片节点**对象本身**。
     * ★ 为什么传对象而不是 id：节点是刚 setNodes 进去的，React 状态在本批次内还没刷新 ——
     *   按 id 去 getNodes() 找必然找不到（实测报错"没有可识别的图片"）。
     *   调用方手里就有这个对象，直接给，**不绕状态**。
     */
    node: NodeModel;
    /** 后端附件相对路径，如 `attachments/xxx.png`（同时是 itemId 的匹配键） */
    ref: string;
    /** 材料类别（7 类闭集之一；认不出传空串，后端就不注入专属规则） */
    category: string;
};

export type RecognitionSummary = {
    /** 成功拿到结果的图数 */
    ok: number;
    /** 失败的图数 */
    failed: number;
    /** 写入的总行数 */
    rows: number;
    /** 给用户看的一句话 */
    message: string;
};

/** 每张图的处理状态（写在节点 params.business.job 上，驱动卡片上的转圈/完成/失败） */
type ReviewJob = {
    id?: string;
    status: "pending" | "running" | "done" | "failed";
    done: number;
    total: number;
    failed: number;
    error?: string;
};

/**
 * 更新某张核对表的运行态。
 * ★ 2026-11-07 定稿：写**标的原生字段 node.run**（不写 business.job）——
 *   同一件事两个字段就是第二真相；卡片渲染统一读 run（business/run.ts）。
 */
function patchJob(ops: CanvasOps, reviewId: string, job: ReviewJob): void {
    ops.patchNodes((prev) =>
        prev.map((n) =>
            n.id === reviewId
                ? setRun(n, {
                      status: job.status,
                      ...(job.id ? { taskId: job.id } : {}),
                      done: job.done,
                      total: job.total,
                      ...(job.error ? { error: job.error } : {}),
                      ...(job.status === "running" ? { startedAt: n.run?.startedAt || Date.now() } : {}),
                  })
                : n,
        ),
    );
}

/**
 * 图片节点自己的运行态（没有核对表可显示时用它）。
 * 与 patchJob 同一套字段（node.run），只是落在图片节点上。
 */
function patchJobOnImage(ops: CanvasOps, imageNodeId: string, job: ReviewJob): void {
    ops.patchNodes((prev) =>
        prev.map((n) =>
            n.id === imageNodeId
                ? setRun(n, {
                      status: job.status,
                      ...(job.id ? { taskId: job.id } : {}),
                      done: job.done,
                      total: job.total,
                      ...(job.error ? { error: job.error } : {}),
                  })
                : n,
        ),
    );
}

/**
 * 确保某张图片节点右侧存在「核对表」，返回它。
 *
 * 判定口径（与源项目 ensureReviewNodeFor 逐字一致）：
 *   · 已经有一条 `图片 → 核对表` 的连线 → **复用**（绝不建第二张）；
 *   · 没有 → 按统一落点规则（右侧 +96，冲突下移）建一张，并立刻连线。
 */
export function ensureReviewNodeFor(imageNode: NodeModel, ops: CanvasOps, occupancy?: NodeModel[]): NodeModel | null {
    /**
     * occupancy = 同批连续建表时的"已排布节点"（源项目同名设计）：
     * 新建的节点还没进 React 状态，getNodes() 读不到 —— 不把它算进占位，
     * 第二张表就会和第一张**原地叠在一起**。所以本批新建的节点要实时 push 进来。
     */
    const nodes = occupancy ?? ops.getNodes();
    const linked = ops.getConnections().find((c) => c.from === imageNode.id);
    const existing = linked ? nodes.find((n) => n.id === linked.to && n.nodeType === BUSINESS_NODE_TYPES.review) : null;
    if (existing) return existing;

    const size = { w: 1000, h: 560 };
    const at = placeRightOf(
        { x: imageNode.x, y: imageNode.y, w: imageNode.w ?? 340, h: imageNode.h ?? 240 },
        rectsOf(nodes),
        size,
    );
    const base = createCardOfRegisteredType(BUSINESS_NODE_TYPES.review, at.x, at.y, { x: at.x, y: at.y });
    if (!base) return null;
    const reviewNode: NodeModel = {
        ...withBusiness(base, { role: "review" } as never),
        title: reviewTitleFor(imageNode.title),
    };
    ops.patchNodes((prev) => [...prev, reviewNode]);
    // 连线：图片 → 核对表（与源项目 ensureReviewNodeFor 一致：建表当步就连上）
    ops.patchConnections((prev) => {
        if (prev.some((c) => c.from === imageNode.id && c.to === reviewNode.id)) return prev;
        return [...prev, businessLink(imageNode.id, reviewNode.id)];
    });
    occupancy?.push(reviewNode);
    return reviewNode;
}

/** 分发结果 */
export type DispatchResult = {
    /** 每张表：ok（拿到结果并写入） / failed（该项报错、模型没给内容） */
    settled: Map<string, "ok" | "failed">;
    /** 每张表写入的行数 */
    written: Record<string, number>;
};

/**
 * 把识别结果项**按身份分发**回各自的核对表（纯函数，可独立断言）。
 *
 * 三条铁律（对应源项目 handleAgentRunRecognitionBatch 的 applyItems）：
 *   ① 只认 `itemId = p|<附件路径>`：dataURL / 无身份的项**一律不贴**（宁可不处理，也不贴错图）；
 *   ② 只解析**这一张图**的 item（`rowsFromRecognition([item])`），绝不把整批一起解析；
 *   ③ 终态判据用 `rawText`（后端不解析 rows，恒为 []）—— 用 rows 判会全判失败。
 */
export function dispatchRecognitionItems(args: {
    items: unknown[];
    taskId: string;
    /** 附件路径（去 /uploads/ 前缀）→ 核对表节点 id */
    reviewByPath: Map<string, string>;
    /** 附件路径（去 /uploads/ 前缀）→ 图片节点 id（写回身份 + 断线校验都要它）*/
    imageByPath: Map<string, string>;
    ops: CanvasOps;
    /** 本批总项数（只用于 job 进度展示） */
    total: number;
}): DispatchResult {
    const { items, taskId, reviewByPath, imageByPath, ops, total } = args;
    void total; // 进度总数现在由轮询侧统一写（状态只落在图片节点上）
    const settled = new Map<string, "ok" | "failed">();
    const written: Record<string, number> = {};

    for (const raw of items) {
        const item = raw as { itemId?: unknown; rawText?: unknown; error?: unknown };
        const itemId = String(item?.itemId ?? "");
        // ① 只认附件路径身份
        if (!itemId.startsWith("p|")) continue;
        const path = itemId.slice(2);
        /** 目标核对表 id：**允许为空**（单张上传时识别只归图片自己，不建表）*/
        const reviewId = String(reviewByPath.get(path) ?? "");
        /* 图片节点 id：状态只写它（生产方唯一真相），所以要在所有分支之前就拿到 */
        const imageNodeId = String(imageByPath.get(path) ?? "");
        if (!imageNodeId) continue; // 找不到图片来源 → 这份结果无处可写（不猜）

        if (item.error) {
            const detail = typeof item.error === "string" ? item.error : JSON.stringify(item.error).slice(0, 200);
            settled.set(reviewId, "failed");
            patchJobOnImage(ops, imageNodeId, { id: taskId, status: "failed", done: 1, total: 1, failed: 1, error: detail });
            continue;
        }
        // ③ 终态判据用 rawText
        if (typeof item.rawText !== "string" || !item.rawText.trim()) {
            settled.set(reviewId, "failed");
            patchJobOnImage(ops, imageNodeId, { id: taskId, status: "failed", done: 1, total: 1, failed: 1, error: "模型没有返回内容（可能是思考把 token 额度用光）" });
            continue;
        }
        /* ② 只解析这一张图 */
        const rows: ReviewRow[] = rowsFromRecognition([item], taskId);
        /**
         * ★ 写回前校验**原始数据还在**（用户口径 B）：
         *   这一份识别结果来自"某张图 → 该核对表"这条线。线已被用户断开 →
         *   那份原始数据就不在下游可用的集合里了，**结果必须丢弃**，不能写回去。
         *   （后端任务可能已经在跑完 —— 我们只负责不再把它变成派生数据。）
         */
        /**
         * 来源还在不在：
         *   · 有目标表 → 必须还有「图片 → 该表」那条线（线断了这份结果就作废，用户口径 B）
         *   · 没有目标表 → 识别归图片自己，只要图片节点还在就写（行写进图片的真身）
         */
        const imageAlive = !!imageNodeId && ops.getNodes().some((n) => n.id === imageNodeId);
        const linkedOk = reviewId ? ops.getConnections().some((c) => c.from === imageNodeId && c.to === reviewId) : true;
        if (!imageAlive || !linkedOk) {
            if (reviewId) settled.set(reviewId, "failed");
            patchJobOnImage(ops, imageNodeId, {
                id: taskId,
                status: "failed",
                done: 1,
                total: 1,
                failed: 1,
                error: linkedOk ? "图片来源已不在画布上，结果作废" : "来源线已断开，结果作废（可重新连线后再识别）",
            });
            continue;
        }
        /**
         * 写**图片节点**（真身）：这张图识别出来的行 = 它的原始数据。
         * 核对表不存行，靠 derive 投影出表格（两张表连同一张图也只有一份真身）。
         */
        ops.patchNodes((prev) =>
            prev.map((n) => (n.id === imageNodeId ? writeRecognitionRowsIntoImageNode(n, rows, { fromSha: path }) : n)),
        );
        /* 图片节点自己的状态也要收尾（否则卡片永远停在"提取中"）*/
        patchJobOnImage(ops, imageNodeId, { id: taskId, status: "done", done: 1, total: 1, failed: 0 });
        /* 核对表上继续显示"提取中/完成"（用户口径：交互留在核对表）*/
        settled.set(reviewId, "ok");
        written[reviewId] = rows.length;
        patchJobOnImage(ops, imageNodeId, { id: taskId, status: "done", done: 1, total: 1, failed: 0 });
    }
    return { settled, written };
}
/**
 * 从一个图片节点取"识别输入"（连线触发、手动触发共用这一处）。
 * 取不到（没上传/没有附件路径）返回 null —— 调用方据此跳过，不猜。
 */
export function imageInputOfNode(node: NodeModel): RecognitionImageInput | null {
    const biz = businessOf(node) as { attachment?: { path?: string; fileName?: string } } | undefined;
    const ref = String(biz?.attachment?.path || "");
    if (!ref) return null;
    // 类别：文件名推（7 类闭集），认不出传空 —— 后端据此决定注入哪一类专属规则
    const category = detectFromFileName(String(biz?.attachment?.fileName || node.title || "")).category;
    return { node, ref, category };
}
/**
 * 把识别出来的行写成**图片节点自己的原始数据**（business.rows）。
 *
 * ★ 为什么写在图片而不是核对表（用户 2026-11-08 架构）：
 *   「原始数据有唯一身份，不管传到几个节点，只有一份」——
 *   识别产出的行就是"这张图的原始数据"，所以真身在图片节点。
 *   核对表/用料表拿到的都是投影（derive 出来），所以两张表连同一张图也只有一份真身。
 *
 * 进度状态仍然写核对表（用户口径：识别的转圈/蚂蚁线留在核对表上）——
 *   一个说"这份数据正在产出"（核对表 run），一个说"产出的是什么"（图片 business.rows），不冲突。
 */
export function writeRecognitionRowsIntoImageNode(
    node: NodeModel,
    rows: readonly ReviewRow[],
    sync: { fromSha: string },
): NodeModel {
    const stored = rows.map((row) => ({
        rid: row.rid,
        c: row.c.map((x) => String(x ?? "")),
        ...(row.box ? { box: row.box } : {}),
    }));
    return withBusiness(node, {
        // 真身：这张图的识别结果（一份，唯一）
        rows: stored as never,
        // 记录识别自哪份附件（换图时据此判断是否要重识别）
        sync: { fromCardId: node.id, fromSha: String(sync.fromSha ?? ""), kind: "image", at: Date.now() } as never,
    });
}

/** 轮询间隔与上限：单张最长 240s（后端 attempt timeout），整批可能更久 → 给到 10 分钟 */
const POLL_INTERVAL_MS = 2000;
const POLL_MAX_TIMES = 300;

/**
 * 跑一次批量识别。**一个任务 → 按 itemId 分发回各自的核对表**。
 *
 * @returns 成功/失败张数与写入行数（给面板展示用）
 */
export async function runBatchRecognition(args: {
    images: RecognitionImageInput[];
    ops: CanvasOps;
    canvasId: string;
    /** 型号：画布级（可空 —— 识别任务已用 canvasId 定位，型号只作文档标签） */
    modelNumber?: string;
    /** 逐图备注（用户补充要求，可选） */
    notes?: Record<string, string>;
    /**
     * **目标表**（由"线"决定：接收方 derive 声明的生产请求里带着它）。
     *   给了 → **严格按它写**：不建表、不猜表、不多建（用户把线连到哪张就写哪张）。
     *   没给 → 才走"一图一表"的自动兜底（会话批量上传入口）。
     *
     * ★ 为什么必须能显式给（2026-11-07 修）：此前执行体内部用 ensureReviewNodeFor 猜
     *   「图片的出线指向谁」，一旦用户删线重连（那一瞬没有出线）就判定"没表"→ 又建一张，
     *   于是画布上冒出多余的核对表。线是唯一真相，执行体不该自己推断。
     */
    targets?: { imageNodeId: string; reviewNodeId: string }[];
    /**
     * 没有 targets 时，要不要"一图一表"自动建核对表。
     *   · 会话批量入口 → true（保留原有便利）
     *   · 单张上传识别 → **false**（识别是图片自己的生产行为，不擅自建表）
     */
    autoCreateReview?: boolean;
}): Promise<RecognitionSummary> {
    const { images, ops, canvasId, modelNumber = "", notes = {}, targets, autoCreateReview = true } = args;
    if (!images.length) return { ok: 0, failed: 0, rows: 0, message: "没有可识别的图片" };

    // ── 1) 建立「附件路径 → 核对表」映射 ──
    //   · 有 targets（线决定的）→ **严格按它**：不建表、不猜表、不加表；
    //   · 无 targets（会话批量入口）→ 才走"一图一表"自动建表。
    const occupancy: NodeModel[] = [...ops.getNodes(), ...images.map((img) => img.node)];
    const targetByImage = new Map((targets ?? []).map((t) => [t.imageNodeId, t.reviewNodeId]));
    const pairs: { reviewId: string; imageNodeId: string; source: { ref: string; kind: "path"; category?: string; note?: string } }[] = [];
    for (const img of images) {
        // 目标表：优先用线给的；没有才自动建（自动入口）
        const targetId = targetByImage.get(img.node.id);
        /* 目标表：线给的优先；没有 targets 时只有"允许自动建表"才建（单张上传不建）*/
        const review = targetId
            ? ops.getNodes().find((n) => n.id === targetId) ?? null
            : autoCreateReview
              ? ensureReviewNodeFor(img.node, ops, occupancy)
              : null;
        /**
         * 没有目标表时（单张上传）：识别只针对"图片节点"跑，行写进图片节点的真身。
         * 状态没地方显示（没有核对表）—— 就用图片自己的 run 状态，
         * 等用户连表之后，核对表 derive 会把行投影出来。
         */
        if (!review) {
            pairs.push({
                reviewId: "",
                imageNodeId: img.node.id,
                source: {
                    ref: img.ref,
                    kind: "path",
                    ...(img.category ? { category: img.category } : {}),
                    ...(notes[img.ref] ? { note: notes[img.ref] } : {}),
                },
            });
            patchJobOnImage(ops, img.node.id, { status: "pending", done: 0, total: 1, failed: 0 });
            continue;
        }
        pairs.push({
            reviewId: review.id,
            imageNodeId: img.node.id,
            source: {
                ref: img.ref,
                kind: "path",
                ...(img.category ? { category: img.category } : {}),
                ...(notes[img.ref] ? { note: notes[img.ref] } : {}),
            },
        });
        patchJobOnImage(ops, img.node.id, { status: "pending", done: 0, total: 1, failed: 0 });
    }
    if (!pairs.length) return { ok: 0, failed: 0, rows: 0, message: "没有可识别的图片（图片节点或核对表创建失败）" };

    /** 只认附件路径（dataURL 不参与匹配：宁可不贴，也不贴错） */
    const reviewByPath = new Map<string, string>();
    for (const p of pairs) reviewByPath.set(String(p.source.ref).replace(/^\/uploads\//, ""), p.reviewId);

    // ── 2) 一次提交（N 张图合成一个任务：拆开必撞"用户级 3 个任务"上限） ──
    let taskId = "";
    try {
        const task = await getBackend().startRecognition({
            modelNumber,
            images: pairs.map((p) => p.source),
            canvasId,
        });
        taskId = String(task.id || "");
        if (!taskId) throw new Error("后端没有返回识别任务 id");
        for (const p of pairs) {
            /* 图片节点也要记 taskId：否则刷新后"恢复轮询"认不出它 → 永远停在提取中 */
            patchJobOnImage(ops, p.imageNodeId, { id: taskId, status: "running", done: 0, total: pairs.length, failed: 0 });
        }
    } catch (reason) {
        const detail = reason instanceof Error ? reason.message : String(reason);
        for (const p of pairs) patchJobOnImage(ops, p.imageNodeId, { status: "failed", done: 0, total: 1, failed: 1, error: detail });
        return { ok: 0, failed: pairs.length, rows: 0, message: detail };
    }

    // ── 3) 轮询 + 按项分发（与"刷新恢复"共用同一实现） ──
    return pollRecognitionUntilDone({
        taskId,
        pairs: pairs.map((p) => ({ reviewId: p.reviewId, path: String(p.source.ref).replace(/^\/uploads\//, ""), imageNodeId: p.imageNodeId })),
        ops,
    });
}

/** 轮询所需的最小对：某张表 ← 某个附件路径（恢复时靠连线重建） */
type PollPair = { reviewId: string; path: string; imageNodeId: string };

/**
 * 轮询一个已在跑的任务，把结果**按项身份分发**回各自的核对表，直到终态。
 *
 * 为什么单独抽出来：**新提交**和**刷新恢复**必须走同一套（否则恢复路径会变成第二套实现，
 * 两边的"没匹配到就标失败""整批结束仍未定稿"规则慢慢就不一致了）。
 */
async function pollRecognitionUntilDone(args: {
    taskId: string;
    pairs: PollPair[];
    ops: CanvasOps;
}): Promise<RecognitionSummary> {
    const { taskId, pairs, ops } = args;
    const reviewByPath = new Map<string, string>();
    const imageByPath = new Map<string, string>();
    for (const p of pairs) {
        reviewByPath.set(p.path, p.reviewId);
        if (p.imageNodeId) imageByPath.set(p.path, p.imageNodeId);
    }

    const settled = new Map<string, "ok" | "failed">();
    const written: Record<string, number> = {};
    let rowTotal = 0;

    const applyItems = (items: unknown[]) => {
        const res = dispatchRecognitionItems({ items, taskId, reviewByPath, imageByPath, ops, total: pairs.length });
        for (const [rid, state] of res.settled) settled.set(rid, state);
        Object.assign(written, res.written);
        rowTotal = Object.values(written).reduce((a, b) => a + b, 0);
    };

    /** 整批进度：还没定稿的表保持运行中；整批结束后仍未定稿 → 明确失败（不能一直转圈） */
    const applyProgress = (status: string, done: number, total: number, failed: number, batchOver: boolean) => {
        /**
         * 失败原因兜底（真因优先）：
         *   ① 节点上已经有具体原因（dispatch 写的"模型没有返回内容"等）→ 保留
         *   ② 否则按这一批的实际结果给可操作的提示（而不是干巴巴"识别失败"）
         */
        const keepError = String(ops.getNodes().find((n) => n.id === pairs[0]?.reviewId)?.run?.error ?? "");
        const fallbackError =
            keepError ||
            (failed > 0
                ? "识别未完成：模型没有返回可用内容（常见原因：思考把 token 额度用光，可调大 max_tokens 或换模型）"
                : "识别失败（后端未给出原因）");
        for (const p of pairs) {
            const state = settled.get(p.reviewId);
            if (state) {
                patchJob(ops, p.reviewId, {
                    id: taskId,
                    status: state === "ok" ? "done" : "failed",
                    done,
                    total,
                    failed,
                    /**
             * ★ 不覆盖已有的具体原因（"模型没有返回内容" / "来源线已断开" 等）。
             *   以前这里硬写"识别失败"，把真因盖掉 → 用户只看到四个字的静默失败。
             */
            ...(state === "failed" ? { error: fallbackError } : {}),
                });
                continue;
            }
            if (!batchOver) {
                patchJobOnImage(ops, p.imageNodeId, { id: taskId, status: status === "pending" ? "pending" : "running", done, total, failed });
                continue;
            }
            settled.set(p.reviewId, "failed");
            patchJobOnImage(ops, p.imageNodeId, { id: taskId, status: "failed", done, total, failed, error: "没匹配到结果（项身份不一致）" });
        }
    };

    for (let i = 0; i < POLL_MAX_TIMES; i += 1) {
        await new Promise((r) => setTimeout(r, POLL_INTERVAL_MS));
        let task: { status?: string; items?: unknown[]; done?: number; total?: number; failed?: number; error?: string };
        try {
            task = await getBackend().getRecognitionTask(taskId);
        } catch {
            continue; // 单次查询失败不终止（后端还在跑）
        }
        const items = Array.isArray(task.items) ? task.items : [];
        if (items.length) applyItems(items);
        const status = String(task.status || "running");
        const over = ["done", "failed", "cancelled"].includes(status);
        applyProgress(status, Number(task.done ?? 0), Number(task.total ?? pairs.length), Number(task.failed ?? 0), over);
        if (!over) continue;
        if (status !== "done") {
            const detail = task.error ? `：${task.error}` : "";
            return {
                ok: pairs.filter((p) => settled.get(p.reviewId) === "ok").length,
                failed: pairs.length - pairs.filter((p) => settled.get(p.reviewId) === "ok").length,
                rows: rowTotal,
                message: `识别${status === "failed" ? "失败" : "已取消"}${detail}`,
            };
        }
        return {
            ok: pairs.filter((p) => settled.get(p.reviewId) === "ok").length,
            failed: pairs.filter((p) => settled.get(p.reviewId) !== "ok").length,
            rows: rowTotal,
            message: `识别完成：${pairs.length} 张图纸，共 ${rowTotal} 行。`,
        };
    }
    return { ok: settled.size, failed: pairs.length - settled.size, rows: rowTotal, message: "识别任务仍在后台运行，稍后可在画布上查看结果。" };
}

/**
 * **刷新/切页回来后恢复轮询**（否则界面永远停在"提取中"）。
 *
 * 两条边界（源项目 L3032-3063 亲读，照抄）：
 *   · 任务必须**属于本画布**（比对后端 recognition_tasks.canvas_id）——
 *     复制画布带过来的旧 taskId 会让两个画布抢同一个任务，数据串台；
 *   · 任务查不到（已清理/换账号）→ 标失败，交给用户删线重连，**不猜、不空转**。
 */
export async function resumeRunningRecognitions(ops: CanvasOps, canvasId: string): Promise<void> {
    const running = ops
        .getNodes()
        .filter((n) => {
            const status = String(n.run?.status || "");
            return Boolean(n.run?.taskId) && (status === "pending" || status === "running");
        });
    if (!running.length) return;

    // 按 taskId 分组（一个任务可能对应多张表：会话一次批量识别）
    const byTask = new Map<string, NodeModel[]>();
    for (const node of running) {
        const taskId = String(node.run?.taskId || "");
        byTask.set(taskId, [...(byTask.get(taskId) ?? []), node]);
    }

    for (const [taskId, reviewNodes] of byTask) {
        try {
            const task = (await getBackend().getRecognitionTask(taskId)) as { canvasId?: string; canvas_id?: string; status?: string };
            const owner = String(task?.canvasId ?? task?.canvas_id ?? "");
            if (owner && owner !== canvasId) {
                // 属于别的画布（复制画布带来的旧 taskId）→ 不续，标失败让人重连
                for (const n of reviewNodes) {
                    patchJob(ops, n.id, { id: taskId, status: "failed", done: 0, total: reviewNodes.length, failed: 1, error: "这个识别任务属于别的画布" });
                }
                continue;
            }
            // 重建 pairs：每张表 ← 它连着的图片节点（附件路径）
            const nodes = ops.getNodes();
            const conns = ops.getConnections();
            const pairs: PollPair[] = [];
            for (const review of reviewNodes) {
                const link = conns.find((c) => c.to === review.id);
                const upstream = link ? nodes.find((n) => n.id === link.from) : null;
                const input = upstream ? imageInputOfNode(upstream) : null;
                if (input && upstream) pairs.push({ reviewId: review.id, path: input.ref.replace(/^\/uploads\//, ""), imageNodeId: upstream.id });
            }
            if (!pairs.length) continue;
            for (const p of pairs) patchJobOnImage(ops, p.imageNodeId, { id: taskId, status: "running", done: 0, total: pairs.length, failed: 0 });
            void pollRecognitionUntilDone({ taskId, pairs, ops });
        } catch {
            // 任务取不到 → 不续（否则永远停在这一页的"提取中"）
            for (const n of reviewNodes) {
                patchJob(ops, n.id, { id: taskId, status: "failed", done: 0, total: reviewNodes.length, failed: 1, error: "识别任务已不存在，删线重连可重新提取" });
            }
        }
    }
}
