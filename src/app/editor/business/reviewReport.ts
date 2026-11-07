/**
 * reviewReport.ts —— 评审报告（.xlsx）上传的**前端消费流**（会话附件触发，用户 2026-11-07 定）。
 *
 * 后端解析器早已完整（reviewReportParser.js 亲读），它一次解析出 7 项：
 *   modelNumber 型号 / supplier 供应商 / productSpec 规格 / productSize 尺寸 /
 *   category 类别(从规格推) / sizeM 米数 / image 产品主图(xlsx 内嵌、名字含「主图」)
 * 本文件负责把结果**各归各位**（口径全照源项目 handleUploadReviewReport + canvasController 注释）：
 *   ① 身份三项写画布级并交回调同步 —— **revision 后端 +1 了，不同步下次自动保存必 409**（源项目点名过的坑）；
 *   ② 型号定了 → 画布标题跟着型号走（源口径：会话标题=型号）；
 *   ③ 主图 → 传附件仓 → **建/原地更新产品主图节点**：
 *        一个画布只有一张 —— 已存在就原地换图（id 不变 → 已有连线不断），绝不建第二张；
 *   ④ 建/换完调 autoLinkConnections —— 「产品主图→模板图/DXF」规则早已在 relations.ts，
 *      已存在但没连的输入节点会被自动补线（不分先后）。
 *   身份冲突（报告是别的产品）→ 后端 409，CanvasApiError.message 原话直接回给用户，不改任何数据。
 */
import type { NodeModel } from "../nodes/nodeModel";
import { BUSINESS_NODE_TYPES } from "./plugin";
import { withBusiness } from "./types";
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

export async function applyReviewReport(args: {
    file: File;
    canvasId: string;
    ops: CanvasOps;
    /** 主图节点落点（左上角）—— 调用方给（AgentPanel 的 nextPosition 同款排布） */
    position: { x: number; y: number };
    onCanvasUpdated: (u: ReportCanvasUpdate) => void;
}): Promise<{ ok: boolean; message: string; result?: ReviewReportResult }> {
    const { file, canvasId, ops, position, onCanvasUpdated } = args;

    let result: ReviewReportResult;
    try {
        result = await getBackend().uploadReviewReport(canvasId, file);
    } catch (reason) {
        // 409 = 报告身份与画布锁定身份冲突（后端原话）；其它错误同理，都直说
        const detail = reason instanceof Error ? reason.message : String(reason);
        return { ok: false, message: detail };
    }

    // ① + ② 画布级：身份 + 标题 + revision 同步（回调交给 EditorShell —— 它才是持久化唯一 owner）
    onCanvasUpdated({
        revision: Number(result.canvas.revision) || 0,
        modelNumber: String(result.canvas.model_number || ""),
        supplier: String(result.canvas.supplier || ""),
        meta: (result.canvas.meta && typeof result.canvas.meta === "object" ? result.canvas.meta : {}) as Record<string, unknown>,
        titleFromModel: String(result.canvas.model_number || ""),
    });

    // ③ 产品主图节点（有图才有这一段）
    let imageNote = "（报告里没找到「主图」内嵌图，产品主图节点未更新）";
    if (result.image?.dataUrl) {
        const mime = String(result.image.dataUrl.slice(5).split(";")[0] || "image/png");
        const upload = await getBackend().uploadAttachment(
            dataUrlToFile(result.image.dataUrl, `${result.canvas.model_number || "product-image"}.png`, mime),
        );
        const path = String(upload?.path ?? "");
        if (path) {
            const meta = await readImageMeta(result.image.dataUrl);
            const nodes = ops.getNodes();
            const existing = nodes.find((n) => n.nodeType === BUSINESS_NODE_TYPES.productImage);
            const fileName = `${result.canvas.model_number || "产品主图"} 主图.png`;
            if (existing) {
                // 原地更新：**id 不变 → 已有连线全保留**（源口径：绝不建第二张）
                const attachment = {
                    path,
                    fileName: String(upload.name || fileName),
                    mimeType: mime,
                    width: meta.width || existing.w,
                    height: meta.height || existing.h,
                    bytes: result.image.bytes,
                };
                const title = `${result.canvas.model_number || "产品主图"}（产品图）`;
                ops.patchNodes((prev) =>
                    prev.map((n) => (n.id === existing.id ? withBusiness({ ...n, title }, { role: "product", attachment } as never) : n)),
                );
            } else {
                const base = createCardOfRegisteredType(BUSINESS_NODE_TYPES.productImage, position.x, position.y, { x: position.x, y: position.y });
                if (base) {
                    const node: NodeModel = withBusiness(base, {
                        role: "product",
                        attachment: {
                            path,
                            fileName: String(upload.name || fileName),
                            mimeType: mime,
                            width: meta.width,
                            height: meta.height,
                            bytes: result.image.bytes,
                        },
                    } as never);
                    const withTitle = { ...node, title: `${result.canvas.model_number || "产品主图"}（产品图）` };
                    ops.patchNodes((prev) => [...prev, withTitle]);
                    // ④ 自动连线：把画布上已存在的模板图/DXF 挂到主图下（规则唯一实现 relations.ts）
                    ops.patchConnections((prev) => autoLinkConnections([...nodes, withTitle], prev) ?? prev);
                }
            }
            imageNote = "产品主图已建好并自动连线下游";
        }
    }

    // 会话回执文案（源口径：型号 - 规格 - 尺寸 一句报清）
    const p = result.parsed;
    const bits = [
        p.modelNumber ? `型号 ${p.modelNumber}` : "",
        p.productSpec ? `规格 ${p.productSpec}` : "",
        p.productSize ? `尺寸 ${p.productSize}` : "",
        p.supplier ? `供应商 ${p.supplier}` : "",
        p.category ? `类别 ${p.category}` : "",
    ].filter(Boolean);
    return { ok: true, message: `评审报告已解析：${bits.join(" · ") || "（字段多为空）"}。${imageNote}`, result };
}
