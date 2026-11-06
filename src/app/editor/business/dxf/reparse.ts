/**
 * 「重新解析」DXF 卡 —— 用卡片自己指向的原文件再解析一遍（**不重新上传**）。
 *
 * 为什么单独一个模块：
 *   ① 与上传共用 `buildDxfBusiness`（同一份解析口径，不会两处漂移）
 *   ② 画布层（EditorStage）只加一行调用，不往那个大文件里塞逻辑
 *      （EditorStage 有多个同名 `return (`，塞大函数极易插错位置 —— 实测踩过）
 *
 * 为什么写入时要带 `reparsedAt`：
 *   裁片几何是按**附件路径**缓存的（use-dxf-parts.ts）。同一份图纸重新解析后路径没变，
 *   卡片的几何 Hook 不会重读缓存 → 界面看不到新结果。这个时间戳就是让 Hook 重跑的开关。
 */
import type { NodeModel } from "../../nodes/nodeModel";
import { businessOf, withBusiness } from "../types";
import { fetchAttachmentBytes } from "../../../platform/backend";
import { buildDxfBusiness } from "./dxf-business";

/**
 * 重新解析某张 DXF 卡。
 *
 * @param target  要重解析的卡片
 * @param setNodes 画布层的节点 setter（本模块不持有文档状态）
 * @returns 新解析出的裁片数；失败/无附件返回 null
 */
export async function reparseDxfNode(
    target: NodeModel,
    setNodes: (updater: (prev: NodeModel[]) => NodeModel[]) => void,
): Promise<number | null> {
    const biz = businessOf(target);
    const path = biz?.attachment?.path;
    if (!path) return null;
    try {
        const bytes = await fetchAttachmentBytes(path);
        const parsed = await buildDxfBusiness({
            bytes,
            fileName: biz?.attachment?.fileName ?? "",
            mimeType: biz?.attachment?.mimeType,
            path,
            // 同一份图纸：指纹复用（不必再算一次 sha256），算过的空余结果保留
            sourceSha256: biz?.dxf?.sourceSha256,
            keepWaste: biz?.dxf?.waste,
        });
        setNodes((prev) =>
            prev.map((x) =>
                x.id === target.id
                    ? withBusiness(x, {
                          role: "dxf",
                          attachment: parsed.attachment,
                          rows: parsed.rows,
                          dxf: { ...parsed.dxf, reparsedAt: Date.now() },
                      })
                    : x,
            ),
        );
        return parsed.dxf.stats?.partCount ?? parsed.rows.length;
    } catch (e) {
        console.error("[重新解析] 失败", e);
        return null;
    }
}
