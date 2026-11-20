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

import { getBackend, subscribeRecognitionTask } from "../../platform/backend";
import { detectFromFileName } from "./dxf/name-category.js";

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

/**
 * 识别进度（**界面内存态**：不写节点、不落库）。
 *
 * 后端 SSE 推一次就更新一次；刷新后重新发起，不存在"僵尸状态"
 * （以前把进度存进 node.run 并落库，于是有了过期状态、恢复逻辑、双轨显示）。
 */
export type RecognitionProgress = {
    status: "pending" | "running" | "done" | "failed";
    done: number;
    total: number;
    failed: number;
    error?: string;
    /** 这批进度涉及哪些图片节点（界面按节点 id 显示） */
    imageNodeIds: string[];
};


/**
 * 一张图这一轮识别下来的结果（**由调用方决定怎么显示**）。
 *
 * ★ 为什么不再写 node.run：
 *   识别进度是**界面瞬时状态**（进度条），不是数据。以前把它写进节点、存进库，
 *   于是有了僵尸状态（任务早结束了界面还在转）、双轨状态（图片和核对表各写一份）、
 *   刷新恢复（前端自己维护任务生命周期）—— 全是这一个决定的连锁反应。
 *   现在：状态不落节点、不落库；进度靠后端 SSE 推、前端只放内存；
 *        结果只落 business.rows（真身）。
 */
export type RecognitionImageResult = {
    /** 这张图的识别是否成功（拿到可用内容） */
    ok: boolean;
    /** 这次写入了多少行（成功时） */
    rows: number;
    /** 失败原因（成功时无） */
    error?: string;
};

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
    /** 本批总项数（只用于日志/统计） */
    total: number;
    /**
     * 每张图处理完就上报一次（**由调用方决定怎么显示**：内存态进度、卡片提示…）。
     * 本函数不再往节点上写任何运行态 —— 状态是界面瞬时状态，不是数据。
     */
    onImageResult?: (imageNodeId: string, result: RecognitionImageResult) => void;
}): DispatchResult {
    const { items, taskId, reviewByPath, imageByPath, ops, total, onImageResult } = args;
    void total;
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
            onImageResult?.(imageNodeId, { ok: false, rows: 0, error: detail });
            continue;
        }
        // ③ 终态判据用 rawText
        if (typeof item.rawText !== "string" || !item.rawText.trim()) {
            settled.set(reviewId, "failed");
            onImageResult?.(imageNodeId, {
                ok: false,
                rows: 0,
                error: "模型没有返回内容（可能是思考把 token 额度用光；可调大 max_tokens 或换模型）",
            });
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
            onImageResult?.(imageNodeId, {
                ok: false,
                rows: 0,
                error: linkedOk ? "图片来源已不在画布上，结果作废" : "来源线已断开，结果作废（重新连线后再识别）",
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
        settled.set(reviewId, "ok");
        written[reviewId] = rows.length;
        onImageResult?.(imageNodeId, { ok: true, rows: rows.length });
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
    /*
     * ★ 2026-11-20：整条拷贝（只深拷 c），不再挑字段 ——
     *   `touched`（手改列）与 `box` 同属"行的一部分"，挑字段就会丢。
     */
    const stored = rows.map((row) => ({
        ...row,
        c: row.c.map((x) => String(x ?? "")),
    }));
    return withBusiness(node, {
        // 真身：这张图的识别结果（一份，唯一）
        rows: stored as never,
        // 记录识别自哪份附件（换图时据此判断是否要重识别）
        sync: { fromCardId: node.id, fromSha: String(sync.fromSha ?? ""), kind: "image", at: Date.now() } as never,
    });
}

/**
 * 跑一次批量识别。**一个任务 → 按 itemId 分发回各自的核对表**。
 *
 * @returns 成功/失败张数与写入行数（给面板展示用）
 */
/**
 * ★ 2026-11-19 **边出边写**：把后端"已完成的轻量条目"立刻分发写回节点。
 *
 * 大白话：整批跑完才写回的话，跑到 16/17 时节点里一条结果都没有，
 *   此时刷新 = 17 张全被判"需要识别" = 从第 1 张重跑（用户实测痛点）。
 *   所以每完成一张就取一次、写一次。
 *
 * 复用而不是另写一套：
 *   · 取数据 —— 后端既有 ?partial=1（每张完成 append 轻量条目，不含 image）
 *   · 写回   —— dispatchRecognitionItems（唯一写回实现，覆盖写所以幂等）
 * 所以这里只做"取 + 转交"，不含任何新的解析/写回逻辑。
 */
async function pullPartialResults(
    taskId: string,
    args: {
        reviewByPath: Map<string, string>;
        imageByPath: Map<string, string>;
        ops: CanvasOps;
        total: number;
        onImageResult?: (imageNodeId: string, r: RecognitionImageResult) => void;
    },
): Promise<void> {
    try {
        const task = await getBackend().getRecognitionTaskPartial(taskId);
        const items = Array.isArray(task.items) ? task.items : [];
        if (!items.length) return;
        dispatchRecognitionItems({
            items,
            taskId,
            reviewByPath: args.reviewByPath,
            imageByPath: args.imageByPath,
            ops: args.ops,
            total: args.total,
            onImageResult: args.onImageResult,
        });
    } catch {
        /* 拉取失败不影响主流程：终态还会再写一次；这里静默重试的代价比打断更大 */
    }
}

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
     * 进度回调（**界面内存态**：不写节点、不落库）。
     * 进度是瞬时 UI，刷新后重新算 —— 存下来就会变成"僵尸状态"。
     */
    onProgress?: (progress: RecognitionProgress) => void;
    /** 每张图出结果就回调一次（成功/失败都上报，由界面决定怎么显示） */
    onImageResult?: (imageNodeId: string, result: RecognitionImageResult) => void;
    /** 中止订阅（刷新/切页/用户取消时用） */
    signal?: AbortSignal;
}): Promise<RecognitionSummary> {
    const { images, ops, canvasId, modelNumber = "", notes = {}, targets, onProgress, onImageResult, signal } = args;
    if (!images.length) return { ok: 0, failed: 0, rows: 0, message: "没有可识别的图片" };

    // ── 1) 建立「附件路径 → 核对表」映射 ──
    //   · 有 targets（线决定的）→ **严格按它**：不建表、不猜表、不加表；
    //   · 无 targets（会话批量入口）→ 才走"一图一表"自动建表。
    const targetByImage = new Map((targets ?? []).map((t) => [t.imageNodeId, t.reviewNodeId]));
    const pairs: { reviewId: string; imageNodeId: string; source: { ref: string; kind: "path"; category?: string; note?: string } }[] = [];
    for (const img of images) {
        /**
         * 目标表：**只认用户画的线**（targets）。
         *
         * ★ 不再自动建表、也不自动连线（用户 2026-11-08）：
         *   系统替用户建表+拉线 = 隐式绑定，删了线就"再连不上"、数据也传不到别的表。
         *   线是数据归属的唯一声明，必须用户自己画。
         *   没有连线 → 识别结果只落在图片节点（真身），用户之后连哪张表，数据就流向哪张。
         */
        const targetId = targetByImage.get(img.node.id);
        const review = targetId ? ops.getNodes().find((n) => n.id === targetId) ?? null : null;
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
    }
    if (!pairs.length) return { ok: 0, failed: 0, rows: 0, message: "没有可识别的图片（图片节点或核对表创建失败）" };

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
        /* 状态不写节点：进度交给订阅回调（内存态）*/
    } catch (reason) {
        const detail = reason instanceof Error ? reason.message : String(reason);
        for (const p of pairs) onImageResult?.(p.imageNodeId, { ok: false, rows: 0, error: detail });
        return { ok: 0, failed: pairs.length, rows: 0, message: detail };
    }

    // ── 3) 订阅后端推送（SSE）：进度 → 回调；终态 → 按项分发写回真身 ──
    const reviewByPath = new Map<string, string>();
    const imageByPath = new Map<string, string>();
    for (const p of pairs) {
        reviewByPath.set(String(p.source.ref).replace(/^\/uploads\//, ""), p.reviewId);
        imageByPath.set(String(p.source.ref).replace(/^\/uploads\//, ""), p.imageNodeId);
    }
    const imageNodeIds = pairs.map((p) => p.imageNodeId);
    const settled = new Map<string, "ok" | "failed">();
    let rowTotal = 0;
    /*
     * 边出边写（2026-11-19）：
     *   · handled      —— 已经拿到结果的图（边出边写与终态共用，避免重复上报）
     *   · lastPartialDone —— 上次拉部分结果时的 done，只在"完成数变了"才拉，避免每个心跳都请求
     */
    const handled = new Set<string>();
    let lastPartialDone = 0;
    const emit = (
        status: RecognitionProgress["status"],
        done: number,
        total: number,
        failed: number,
        error?: string,
    ) => onProgress?.({ status, done, total, failed, ...(error ? { error } : {}), imageNodeIds });

    emit("running", 0, pairs.length, 0);
    try {
        await subscribeRecognitionTask(
            taskId,
            (event) => {
                if (event.type === "progress") {
                    emit(
                        event.status === "pending" ? "pending" : "running",
                        event.done,
                        event.total,
                        event.failed,
                        event.error || undefined,
                    );
                    /*
                     * ★ 2026-11-19 **边出边写**（用户口径：跑到 16/17 刷新不该从第 1 张重跑）。
                     *
                     * 后端每完成一张就把轻量条目 append 进 items（?partial=1 可读）。
                     * 这里趁进度变化去取一次，把**已经出结果的图立刻写回节点**。
                     * 效果：跑到 16/17 时节点里已有 16 张的 rows →
                     *   刷新后判据「没有 rows」对它们不成立 → 不会从头重跑。
                     *
                     * 为什么不会重复写：writeRecognitionRowsIntoImageNode 是**覆盖写**
                     *   （withBusiness({rows})），同一张写两次结果相同。
                     * 为什么用 done 做闸门：只在"完成数变了"时拉一次，避免每个心跳都请求。
                     */
                    if (event.done > lastPartialDone) {
                        lastPartialDone = event.done;
                        void pullPartialResults(taskId, {
                            reviewByPath,
                            imageByPath,
                            ops,
                            total: pairs.length,
                            onImageResult: (imageNodeId, result) => {
                                handled.add(imageNodeId);
                                rowTotal += result.rows;
                                onImageResult?.(imageNodeId, result);
                            },
                        });
                    }
                    return;
                }
                if (event.type === "error") {
                    emit("failed", 0, pairs.length, pairs.length, event.message);
                    return;
                }
                /* 终态：把结果按项身份分发，写进各自图片节点的真身 */
                /* 终态：把结果按项身份分发，写进各自图片节点的真身（handled 在上面已声明，与边出边写共用）*/
                const res = dispatchRecognitionItems({
                    items: event.items,
                    taskId,
                    reviewByPath,
                    imageByPath,
                    ops,
                    total: pairs.length,
                    onImageResult: (imageNodeId, result) => {
                        handled.add(imageNodeId);
                        rowTotal += result.rows;
                        onImageResult?.(imageNodeId, result);
                    },
                });
                for (const [rid, state] of res.settled) settled.set(rid, state);
                /**
                 * 整批结束但某张图没拿到结果 → 明确失败（不能一直"提取中"）。
                 * 真因优先用后端给的 error，否则给可操作提示。
                 */
                for (const p of pairs) {
                    if (handled.has(p.imageNodeId)) continue;
                    onImageResult?.(p.imageNodeId, {
                        ok: false,
                        rows: 0,
                        error:
                            event.error ||
                            "识别未完成：模型没有返回可用内容（常见原因：思考把 token 额度用光，可调大 max_tokens 或换模型）",
                    });
                }
                emit(
                    event.status === "done" ? "done" : "failed",
                    event.done,
                    event.total,
                    event.failed,
                    event.status === "done" ? undefined : event.error || undefined,
                );
            },
            signal,
        );
    } catch (reason) {
        const detail = reason instanceof Error ? reason.message : String(reason);
        emit("failed", 0, pairs.length, pairs.length, detail);
        return { ok: 0, failed: pairs.length, rows: rowTotal, message: detail };
    }

    const okCount = [...settled.values()].filter((x) => x === "ok").length;
    return {
        ok: okCount,
        failed: pairs.length - okCount,
        rows: rowTotal,
        message: okCount === pairs.length ? `识别完成：${pairs.length} 张图，共 ${rowTotal} 行。` : `识别完成：${okCount}/${pairs.length} 张成功，共 ${rowTotal} 行。`,
    };
}
