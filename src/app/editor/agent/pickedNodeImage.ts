/**
 * 框选节点在 Agent 输入框胶囊里的「预览图来源」—— 唯一判定口径。
 *
 * 【为什么不直接用 lodImageOf（卡片远景取图）】
 *   lodImageOf 是给远景占位用的：它会把 node.inputs 里的 url 也当成这张卡的图。
 *   但业务表格卡（核对表/用料表）的 inputs 是 deriveTableInputs 从上游抄来的「上游输出」，
 *   里面的 url 是上游模板图导入时生成的 blob: 地址（agent/tools/import.ts 把本地 objectURL
 *   写进了模板图的 result.url）。blob: 地址只在创建它的那次页面会话里有效，存进画布文档后
 *   刷新即失效 → <img> 加载失败 → 浏览器破图图标。核对表本身并没有图。
 *   同理，模板图/产品主图自己的 result.url 也可能是这种过期 blob:，而真正可靠的原图在
 *   business.attachment.path，要带 Bearer 取字节（<img> 直连 /uploads 带不了 token，会 403）。
 *
 * 【口径】按卡的业务角色判断「这张卡自己有没有图」：
 *   · 产品主图 / 模板图片：有附件 → 走附件（attachmentPreviewUrl）；没有附件才看自身 result / 生成输出
 *   · 其它业务卡（核对表、用料表、DXF、轮廓、排版、变换、BOM）→ 没有图，只显示名字
 *   · 非业务卡：自身 result（图片）→ 生成输出（图片）→ 图片类卡自己的 inputs 图栈
 *   · 地址形态：只接受 data:image/、blob:、http(s):、站内绝对路径；最终是否真能显示由渲染层 onLoad/onError 兜底
 */
import type { NodeModel } from "../nodes/nodeModel";
import { businessOf } from "../business/types";
import { businessRoleOfType } from "../business/businessFlow";

export type PickedImageSource = { kind: "attachment"; path: string; mimeType: string } | { kind: "url"; url: string };

type Img = { url?: string; thumbnail?: string; thumbnailUrl?: string; kind?: string };

/** 能交给 <img> 的地址形态；其它（如 DXF 文本、附件相对路径）一律不算 */
export function isDisplayableImageUrl(u: unknown): u is string {
    if (typeof u !== "string") return false;
    const s = u.trim();
    if (!s) return false;
    if (/^data:/i.test(s)) return /^data:image\//i.test(s);
    return /^(blob:|https?:\/\/|\/)/i.test(s);
}

const imageUrlOf = (x: Img | null | undefined): string => {
    if (!x || (x.kind && x.kind !== "image")) return "";
    const u = x.thumbnail || x.thumbnailUrl || x.url;
    return isDisplayableImageUrl(u) ? u.trim() : "";
};

/** 图片类的非业务卡：只有它们的 inputs 才是「自己的图」（标的 ImageNode 图栈） */
function isImageCard(n: NodeModel): boolean {
    return n.kind === "image" || n.nodeType === "builtin.image-asset";
}

function ownImageUrl(n: NodeModel, allowInputs: boolean): string {
    const own = imageUrlOf(n.result as Img | null | undefined);
    if (own) return own;
    const outs = (n.data as { generationOutputs?: Img[] } | undefined)?.generationOutputs;
    for (const o of Array.isArray(outs) ? outs : []) {
        const u = imageUrlOf(o);
        if (u) return u;
    }
    if (allowInputs) {
        for (const input of (n.inputs ?? []) as Img[]) {
            if (input?.kind && input.kind !== "image") continue;
            const u = imageUrlOf(input);
            if (u) return u;
        }
    }
    return "";
}

export function pickedImageSourceOf(n: NodeModel): PickedImageSource | null {
    const biz = businessOf(n);
    const role = biz?.role ?? businessRoleOfType(n.nodeType ?? null);
    if (role === "product" || role === "template") {
        const att = biz?.attachment;
        const path = String(att?.path ?? "").trim();
        const mime = String(att?.mimeType ?? "");
        if (path && !/\.dxf$/i.test(path) && (!mime || mime.startsWith("image/"))) {
            return { kind: "attachment", path, mimeType: mime || "image/png" };
        }
        const u = ownImageUrl(n, false);
        return u ? { kind: "url", url: u } : null;
    }
    if (role) return null; // 其它业务卡：inputs 是上游数据，不是这张卡的图
    const u = ownImageUrl(n, isImageCard(n));
    return u ? { kind: "url", url: u } : null;
}

/** 来源的稳定标识（用于缓存键与失败记录） */
export function pickedImageSourceKey(s: PickedImageSource | null): string {
    if (!s) return "";
    return s.kind === "attachment" ? `att:${s.path}|${s.mimeType}` : `url:${s.url}`;
}
