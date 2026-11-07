/**
 * ImageBizNode —— 「产品主图 / 模板图片」两张卡的**共用正文**（唯一实现）。
 *
 * 为什么共用一份（照源项目 AttachmentsImageCard 的结论）：两者存储与显示口径完全一样
 *   —— 原图在后端附件仓库、节点只存 path、都要 Bearer 取图。差别只有：
 *     · 产品主图（role=product）：**流程源头**，上传只换图（身份字段归评审报告管）；
 *     · 模板图片（role=template）：**识别输入**，上传/换图后 → 连下游核对表 → 识别。
 *
 * 【取图为什么不能直连 /uploads】`<img>` 带不了 Bearer，换过账号会 403 显示空白
 *   （标的 attachment-preview 注释点名过）。所以走 attachmentPreviewUrl（取字节 → objectURL）。
 *
 * 【上传为什么走 upload.ts】取消/失败/重入的边界统一在那里；每张卡各写一个 input
 *   就会各漏一个。
 */
import { useEffect, useMemo, useRef, useState } from "react";

import { V } from "@/shared/scopes";
import { useBodyDoc } from "../../nodes/BodyContext";
import type { NodeBodyProps } from "../../nodes/bodyRegistry";
import { BizPanelShell } from "../panel/BizPanelShell";
import { BUSINESS_NODE_TYPES } from "../plugin";
import { businessOf, withBusiness } from "../types";
import { isNodeBusy, runViewOf } from "../run";
import { attachmentPreviewUrl, pickFiles, readImageMeta } from "../upload";
import { getBackend } from "../../../platform/backend";
import { tableConfigOf } from "../../nodes/table/tableModel";

/** 图片卡的标题图标（与创建菜单同一套图形，不新造） */
const IMAGE_ICON =
    '<svg width="18" height="18" viewBox="0 0 256 256" fill="currentColor"><path d="M216,40H40A16,16,0,0,0,24,56V200a16,16,0,0,0,16,16H216a16,16,0,0,0,16-16V56A16,16,0,0,0,216,40ZM40,56H216V154.69l-41.37-41.38a16,16,0,0,0-22.63,0L92,173.37,68,149.37a16,16,0,0,0-22.63,0L40,154.69ZM40,200V175.31l16-16,35.31,35.32a8,8,0,0,0,11.32,0L164,133l52,52v15Z"/></svg>';

export function ImageBizNode({ node }: NodeBodyProps) {
    const doc = useBodyDoc();
    const editable = doc.editable(node.id);
    const biz = businessOf(node) as { role?: string; attachment?: { path?: string; fileName?: string; mimeType?: string } } | undefined;
    const attachment = biz?.attachment;
    const isProduct = node.nodeType === BUSINESS_NODE_TYPES.productImage;
    const run = runViewOf(node);
    const busy = isNodeBusy(node);

    const [src, setSrc] = useState("");
    const [error, setError] = useState("");
    const [uploading, setUploading] = useState(false);
    const [notice, setNotice] = useState("");
    const objectUrlRef = useRef("");

    /** 按 path 取图（带 Bearer）；换图/卸载时 revoke 掉旧 objectURL，防内存泄漏 */
    useEffect(() => {
        const path = String(attachment?.path || "");
        if (!path) {
            setSrc("");
            return;
        }
        let alive = true;
        setError("");
        attachmentPreviewUrl(path, attachment?.mimeType || "image/png")
            .then((url) => {
                if (!alive) {
                    URL.revokeObjectURL(url);
                    return;
                }
                if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
                objectUrlRef.current = url;
                setSrc(url);
            })
            .catch((reason: unknown) => {
                if (alive) setError(reason instanceof Error ? reason.message : String(reason));
            });
        return () => {
            alive = false;
        };
    }, [attachment?.path, attachment?.mimeType]);

    useEffect(
        () => () => {
            if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
        },
        [],
    );

    /**
     * 「点用料表行 → 模板图上亮出这一行的文字框」（用户口径 2026-11-07：必须保留）。
     * 做法：当前图若连着被点的核对表 → 从该核对表那一行取 box（归一化 0~1）→ 叠一个框。
     * 注意 box 是 [x1,y1,x2,y2] 归一化坐标（识别阶段从 text_bbox 得来）。
     */
    const highlightBox = useMemo(() => {
        const h = doc.highlightedSource;
        if (!h) return null;
        const linked = doc.connections().some((c) => c.from === node.id && c.to === h.reviewNodeId);
        if (!linked) return null;
        const review = doc.nodeById(h.reviewNodeId);
        if (!review) return null;
        const card = tableConfigOf(review).rowCards.find((r) => r.rid === h.rid);
        return card?.box ?? null;
    }, [doc, node.id]);

    /** 上传/换图：走公共口；成功后写回节点（产品主图不触发识别，模板图触发） */
    const onPick = async () => {
        if (!editable || uploading) return;
        const [file] = await pickFiles("image/*");
        if (!file) return;
        setUploading(true);
        setNotice("");
        try {
            const upload = await getBackend().uploadAttachment(file);
            const path = String(upload?.path ?? "");
            if (!path) throw new Error("上传后没拿到附件路径");
            const meta = await readImageMeta(URL.createObjectURL(file));
            doc.updateNode(node.id, (cur) =>
                withBusiness(
                    {
                        ...cur,
                        title: file.name,
                        // 图片卡按图片尺寸调整卡片高度/宽度（保持比例，宽不变）
                        ...(meta.width > 0 ? { h: Math.max(120, Math.round(((cur.w ?? 300) * meta.height) / meta.width) + 34) } : {}),
                    },
                    {
                        role: isProduct ? "product" : "template",
                        attachment: {
                            path,
                            fileName: file.name,
                            mimeType: file.type || "image/png",
                            width: meta.width,
                            height: meta.height,
                            bytes: file.size,
                        },
                    } as never,
                ),
            );
            setNotice(`已上传 ${file.name}`);
        } catch (reason) {
            setNotice(`上传失败：${reason instanceof Error ? reason.message : String(reason)}`);
        } finally {
            setUploading(false);
        }
    };

    const statusText = uploading
        ? "上传中…"
        : run.phase === "running"
          ? run.badge
          : run.phase === "failed"
            ? `失败：${run.error || "未知原因"}`
            : attachment?.path
              ? "就绪"
              : "未上传";

    return (
        <BizPanelShell
            icon={IMAGE_ICON}
            title={node.title || (isProduct ? "产品主图" : "模板图片")}
            status={statusText}
            actions={
                <button type="button" disabled={!editable || uploading || busy} onClick={() => void onPick()} {...V}>
                    <em {...V}>
                        {uploading ? "上传中…" : attachment?.path ? (isProduct ? "更换主图" : "重传图片") : "上传图片"}
                    </em>
                </button>
            }
            media={
                <div className="biz-image-media" onPointerDown={(e) => e.stopPropagation()} {...V}>
                    {src ? (
                        <div style={{ position: "relative", width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center" }} {...V}>
                            <img src={src} alt={attachment?.fileName || node.title} style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain" }} />
                            {highlightBox ? (
                                <span
                                    className="image-highlight-box"
                                    style={{
                                        position: "absolute",
                                        left: `${highlightBox[0] * 100}%`,
                                        top: `${highlightBox[1] * 100}%`,
                                        width: `${Math.max(0, highlightBox[2] - highlightBox[0]) * 100}%`,
                                        height: `${Math.max(0, highlightBox[3] - highlightBox[1]) * 100}%`,
                                        border: "2px solid var(--status-warn)",
                                        borderRadius: 2,
                                        background: "color-mix(in srgb, var(--status-warn) 18%, transparent)",
                                        pointerEvents: "none",
                                    }}
                                    {...V}
                                />
                            ) : null}
                        </div>
                    ) : (
                        <span {...V}>
                            {error
                                ? `取图失败：${error}`
                                : isProduct
                                  ? "还没有产品主图 —— 发送评审报告（xlsx），或点上方「上传图片」"
                                  : "还没有图片 —— 点上方「上传图片」选择文件"}
                        </span>
                    )}
                </div>
            }
            note={notice || (run.phase === "running" ? "识别中，完成后核对表会自动出行" : "")}
        />
    );
}