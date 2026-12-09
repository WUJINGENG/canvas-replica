/**
 * reviewReport.ts —— 评审报告（.xlsx）上传的**前端消费流**（用户 2026-11-07 定，2026-12-09 拆分）。
 *
 * 后端解析器（reviewReportParser.js）一次解析出 7 项：
 *   modelNumber 型号 / supplier 供应商 / productSpec 规格 / productSize 尺寸 /
 *   category 类别(从规格推) / sizeM 米数 / image 产品主图(xlsx 内嵌、名字含「主图」)
 *
 * ══════════ 2026-12-09 拆分（用户定稿：规格下放到主图卡，靠连线传） ══════════
 *
 * 【为什么拆】原来只有一个 `applyReviewReport`，里面同时干三件事：
 *   ① 同步画布级身份（型号/供应商/revision）
 *   ② 用 `nodes.find(第一个产品主图)` 更新主图节点 —— **不看用户点的是哪张卡**
 *   ③ 自动连线
 *   多规格后 ② 必错：点【规格B】的卡上传，`find` 找到的是【规格A】→ A 被覆盖。
 *
 * 【现在怎么分】
 *   · `uploadReviewReportAndSync` —— 传后端 + 同步画布级身份（**两条入口共用**，A）
 *   · `writeSpecToProductImage`   —— 把解析结果写进**指定主图节点**的 business.spec（主图卡入口，B）
 *   · `ensureProductImageNode`    —— 画布没主图时建一张（含 spec）+ 自动连线（Agent 入口，C）
 *   · `applyReviewReport`         —— A + C，**Agent 会话附件**入囗（拖 xlsx 进对话窗）
 *   · `applyReviewReportToCard`   —— A + B，**主图卡上传按钮**入口（谁点谁更新）
 *
 * 口径（不变）：
 *   · revision 后端 +1 了，不同步下次自动保存必 409（源项目点名过的坑）
 *   · 型号定了 → 画布标题跟着型号走（源口径：会话标题=型号）
 *   · 身份冲突（报告是别的产品）→ 后端 409，CanvasApiError.message 原话直回，不改任何数据
 *   · 自动连线走 relations.ts 的 autoLinkConnections（规则唯一实现）
 */
import type { NodeModel } from "../nodes/nodeModel";
import { BUSINESS_NODE_TYPES } from "./plugin";
import { businessOf, withBusiness, type BusinessProductSpec } from "./types";
import { autoLinkConnections } from "./relations";
import { createCardOfRegisteredType } from "../creation";
import { getBackend, type ReviewReportResult } from "../../platform/backend";
import { dataUrlToFile, readImageMeta } from "./upload";
import type { CanvasOps } from "./recognition";

/** 报告上传成功后要同步的画布级信息（EditorShell 消费：revision + 身份 + 标题） */
export type ReportCanvasUpdate = {
    revision: number;
    modelNumber: string;
    supplier: string;
    meta: Record<string, unknown>;
    /** 型号确定后画布标题跟随（源口径）；没解析出型号则为空串 = 不动标题 */
    titleFromModel: string;
};

/** 一份评审报告解析结果的「规格部分」（写进主图节点的就是这个）*/
export function specFromParsed(
    parsed: ReviewReportResult["parsed"],
    reviewReport?: BusinessProductSpec["reviewReport"],
): BusinessProductSpec {
    return {
        /* 规格名默认取规格原文（用户可在卡上改）；两者为空则留空 = 未命名 */
        name: String(parsed.productSpec || "").trim(),
        productSpec: String(parsed.productSpec || ""),
        productSize: String(parsed.productSize || ""),
        sizeM: String(parsed.sizeM || ""),
        category: String(parsed.category || ""),
        ...(reviewReport ? { reviewReport } : {}),
    };
}

/** 解析结果 → 回执文案（两条入口共用一句，避免两处各拼一遍）*/
export function reportMessageOf(result: ReviewReportResult, extraNote = ""): string {
    const p = result.parsed;
    const bits = [
        p.modelNumber ? `型号 ${p.modelNumber}` : "",
        p.productSpec ? `规格 ${p.productSpec}` : "",
        p.productSize ? `尺寸 ${p.productSize}` : "",
        p.supplier ? `供应商 ${p.supplier}` : "",
        p.category ? `类别 ${p.category}` : "",
    ].filter(Boolean);
    const tail = extraNote ? `。${extraNote}` : "";
    return `评审报告已解析：${bits.join(" · ") || "（字段多为空）"}${tail}`;
}

/**
 * 【A】上传评审报告 + 同步画布级身份。
 *
 * 只做两件事：调后端、把 revision/型号/供应商/标题交给持久化 owner。
 * **不碰主图节点** —— 那是 B / C 的事。
 */
export async function uploadReviewReportAndSync(args: {
    file: File;
    canvasId: string;
    onCanvasUpdated: (u: ReportCanvasUpdate) => void;
}): Promise<{ ok: boolean; message: string; result?: ReviewReportResult }> {
    const { file, canvasId, onCanvasUpdated } = args;

    let result: ReviewReportResult;
    try {
        result = await getBackend().uploadReviewReport(canvasId, file);
    } catch (reason) {
        // 409 = 报告身份与画布锁定身份冲突（后端原话）；其它错误同理，都直说
        const detail = reason instanceof Error ? reason.message : String(reason);
        return { ok: false, message: detail };
    }

    /* 画布级：身份 + 标题 + revision 同步（回调交给 EditorShell —— 它才是持久化唯一 owner）*/
    onCanvasUpdated({
        revision: Number(result.canvas.revision) || 0,
        modelNumber: String(result.canvas.model_number || ""),
        supplier: String(result.canvas.supplier || ""),
        meta: (result.canvas.meta && typeof result.canvas.meta === "object" ? result.canvas.meta : {}) as Record<string, unknown>,
        titleFromModel: String(result.canvas.model_number || ""),
    });

    return { ok: true, message: reportMessageOf(result), result };
}

/**
 * 【B】把评审报告写进**指定的**产品主图节点（主图卡入口）。
 *
 * 与旧实现的关键差别：**不找"哪张主图"** —— 用调用方给的 `productImageId`。
 *   谁点的上传按钮就写谁（一卡一规格），天然不会串。
 *
 * 同时把报告里的内嵌主图传附件仓并更新该卡的 attachment（换图，id 不变 → 连线不断）。
 */
export async function writeSpecToProductImage(args: {
    ops: CanvasOps;
    productImageId: string;
    result: ReviewReportResult;
}): Promise<{ ok: boolean; message: string }> {
    const { ops, productImageId, result } = args;
    const target = ops.getNodes().find((n) => n.id === productImageId);
    if (!target) {
        return { ok: false, message: "找不到要更新的产品主图卡（可能已被删除）" };
    }
    if (target.nodeType !== BUSINESS_NODE_TYPES.productImage) {
        return { ok: false, message: "该卡不是产品主图卡，评审报告只能写进产品主图" };
    }

    const reviewReport = {
        fileName: String(result.canvas.meta && (result.canvas.meta as Record<string, unknown>).reviewReport
            ? ((result.canvas.meta as Record<string, unknown>).reviewReport as Record<string, unknown>).fileName ?? ""
            : ""),
        size: Number(
            (result.canvas.meta as Record<string, unknown> | undefined)?.reviewReport
                ? Number(((result.canvas.meta as Record<string, unknown>).reviewReport as Record<string, unknown>).size ?? 0)
                : 0,
        ),
        uploadedAt: String(
            (result.canvas.meta as Record<string, unknown> | undefined)?.reviewReport
                ? ((result.canvas.meta as Record<string, unknown>).reviewReport as Record<string, unknown>).uploadedAt ?? ""
                : "",
        ),
        modelNumberInReport: String(result.parsed.modelNumber || ""),
    };
    const spec = specFromParsed(result.parsed, reviewReport);

    /* 图片：有内嵌图才换（报告里没图就保留原图，不把已有图清掉）*/
    let attachment: Record<string, unknown> | null = null;
    let imageNote = "报告里没有内嵌主图，本卡图片保持不变";
    if (result.image?.dataUrl) {
        const mime = String(result.image.dataUrl.slice(5).split(";")[0] || "image/png");
        const upload = await getBackend().uploadAttachment(
            dataUrlToFile(result.image.dataUrl, `${result.canvas.model_number || "product-image"}.png`, mime),
        );
        const path = String(upload?.path ?? "");
        if (path) {
            const imgMeta = await readImageMeta(result.image.dataUrl);
            attachment = {
                path,
                fileName: String(upload.name || `${result.canvas.model_number || "产品主图"} 主图.png`),
                mimeType: mime,
                width: imgMeta.width || target.w,
                height: imgMeta.height || target.h,
                bytes: result.image.bytes,
            };
            imageNote = "本卡主图已更新";
        }
    }

    ops.patchNodes((prev) =>
        prev.map((n) => {
            if (n.id !== productImageId) return n;
            const base = businessOf(n) ?? ({ role: "product" } as never);
            return withBusiness(n, {
                ...base,
                role: "product",
                ...(attachment ? { attachment } : {}),
                spec,
            } as never);
        }),
    );

    return { ok: true, message: reportMessageOf(result, imageNote) };
}

/**
 * 【C】画布没有产品主图时建一张（含 spec）+ 自动连线下游。
 *
 * 只给 **Agent 会话附件** 入口用（拖 xlsx 进对话窗，画布上可能还没有主图卡）。
 * 卡片入口不走这里 —— 有卡就写那张卡（B），不需要"猜该建/该更新哪张"。
 */
export async function ensureProductImageNode(args: {
    ops: CanvasOps;
    position: { x: number; y: number };
    result: ReviewReportResult;
}): Promise<{ ok: boolean; message: string }> {
    const { ops, position, result } = args;
    const nodes = ops.getNodes();

    /* 已有主图（哪怕是别的规格）→ 原地更新**第一张**：Agent 入口没有"用户点了哪张"的信息，
       沿用历史口径（一个画布一张主图时行为完全不变）*/
    const existing = nodes.find((n) => n.nodeType === BUSINESS_NODE_TYPES.productImage);
    const reviewReport = {
        fileName: String(
            ((result.canvas.meta as Record<string, unknown> | undefined)?.reviewReport as Record<string, unknown> | undefined)?.fileName ?? "",
        ),
        size: Number(
            ((result.canvas.meta as Record<string, unknown> | undefined)?.reviewReport as Record<string, unknown> | undefined)?.size ?? 0,
        ),
        uploadedAt: String(
            ((result.canvas.meta as Record<string, unknown> | undefined)?.reviewReport as Record<string, unknown> | undefined)?.uploadedAt ?? "",
        ),
        modelNumberInReport: String(result.parsed.modelNumber || ""),
    };
    const spec = specFromParsed(result.parsed, reviewReport);

    let attachment: Record<string, unknown> | null = null;
    let imageNote = "（报告里没找到「主图」内嵌图，产品主图节点未更新）";
    if (result.image?.dataUrl) {
        const mime = String(result.image.dataUrl.slice(5).split(";")[0] || "image/png");
        const upload = await getBackend().uploadAttachment(
            dataUrlToFile(result.image.dataUrl, `${result.canvas.model_number || "product-image"}.png`, mime),
        );
        const path = String(upload?.path ?? "");
        if (path) {
            const imgMeta = await readImageMeta(result.image.dataUrl);
            attachment = {
                path,
                fileName: String(upload.name || `${result.canvas.model_number || "产品主图"} 主图.png`),
                mimeType: mime,
                width: imgMeta.width,
                height: imgMeta.height,
                bytes: result.image.bytes,
            };
            imageNote = "产品主图已建好并自动连线下游";
        }
    }

    if (existing) {
        // 原地更新：**id 不变 → 已有连线全保留**（源口径：绝不建第二张）
        const title = `${result.canvas.model_number || "产品主图"}（产品图）`;
        ops.patchNodes((prev) =>
            prev.map((n) => {
                if (n.id !== existing.id) return n;
                const base = businessOf(n) ?? ({ role: "product" } as never);
                return withBusiness(
                    { ...n, title },
                    { ...base, role: "product", ...(attachment ? { attachment } : {}), spec } as never,
                );
            }),
        );
    } else if (attachment) {
        const base = createCardOfRegisteredType(BUSINESS_NODE_TYPES.productImage, position.x, position.y, {
            x: position.x,
            y: position.y,
        });
        if (base) {
            const node: NodeModel = withBusiness(base, {
                role: "product",
                attachment,
                spec,
            } as never);
            const withTitle = { ...node, title: `${result.canvas.model_number || "产品主图"}（产品图）` };
            ops.patchNodes((prev) => [...prev, withTitle]);
            // 自动连线：把画布上已存在的模板图/DXF 挂到主图下（规则唯一实现 relations.ts）
            ops.patchConnections((prev) => autoLinkConnections([...nodes, withTitle], prev) ?? prev);
        }
    }

    return { ok: true, message: reportMessageOf(result, imageNote) };
}

/**
 * Agent 会话附件入口（拖 xlsx 进对话窗）：A + C。
 *
 * 保留这个名字是因为 AgentPanel 与历史调用都在用它；
 * 语义已收窄为"同步画布身份 + 确保画布有一张带规格的主图"。
 */
export async function applyReviewReport(args: {
    file: File;
    canvasId: string;
    ops: CanvasOps;
    /** 主图节点落点（左上角）—— 调用方给（AgentPanel 的 nextPosition 同款排布） */
    position: { x: number; y: number };
    onCanvasUpdated: (u: ReportCanvasUpdate) => void;
}): Promise<{ ok: boolean; message: string; result?: ReviewReportResult }> {
    const { file, canvasId, ops, position, onCanvasUpdated } = args;
    const synced = await uploadReviewReportAndSync({ file, canvasId, onCanvasUpdated });
    if (!synced.ok || !synced.result) return synced;

    const ensured = await ensureProductImageNode({ ops, position, result: synced.result });
    if (!ensured.ok) return { ok: false, message: ensured.message };
    return { ok: true, message: ensured.message, result: synced.result };
}

/**
 * 主图卡上传按钮入口：A + B（**谁点谁更新**，不猜"该更新哪张"）。
 */
export async function applyReviewReportToCard(args: {
    file: File;
    canvasId: string;
    ops: CanvasOps;
    /** 用户点的那张产品主图卡 id */
    productImageId: string;
    onCanvasUpdated: (u: ReportCanvasUpdate) => void;
}): Promise<{ ok: boolean; message: string }> {
    const { file, canvasId, ops, productImageId, onCanvasUpdated } = args;
    const synced = await uploadReviewReportAndSync({ file, canvasId, onCanvasUpdated });
    if (!synced.ok || !synced.result) return { ok: synced.ok, message: synced.message };

    return writeSpecToProductImage({ ops, productImageId, result: synced.result });
}
