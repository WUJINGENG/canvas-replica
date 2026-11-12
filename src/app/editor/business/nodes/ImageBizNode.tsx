/**
 * ImageBizNode —— 「产品主图 / 模板图片」卡的**共用正文**（唯一实现）。
 *
 * 【结构照抄标的】app-deobfuscated.js L68114-68145 的 `asset-card-meta` 分支：
 *   article
 *     div.asset-card-meta        ← 头部条（绝对定位在卡上方 -28px）
 *         span.asset-meta-icon      文件类型图标
 *         input[aria-label=文件名称] ← **可直接改文件名**（标的 onFocus/onInput/onBlur 三段）
 *         small                     小字（尺寸/状态）
 *     div.业务正文                ← 图片区（有图显示图，无图显示空态提示）
 *
 * ★ 为什么不能套 BizPanelShell：那是**面板卡**骨架（标题栏+设置+按钮+内容+底部），
 *   给设置表/轮廓/DXF 那种"有参数要填"的卡用的。图片卡是**资产卡**，头部只有
 *   "图标 + 文件名 + 小字"，没有设置区/按钮区/底部 —— 套错骨架整个卡形就不对
 *   （用户实测指出：产品主图卡片长成了面板卡的样子）。
 *
 * 【上传入口】只有**卡片内的上传图标**能上传（用户 2026-11-12 对齐标的）：
 *   · 空态 → 正中的上传图标是按钮
 *   · 有图 → 右上角出现「更换图片」角标按钮（照项目 .thumb-x 的角标写法）
 *   卡体本身不响应上传、也不吞 pointerdown —— 否则点卡片选中/拖动会弹出文件框，
 *   而且从图片区拖不动卡片（标的这两样都是正常的）。
 * 【取图】走 attachmentPreviewUrl（带 Bearer 取字节），不能直连 /uploads（<img> 带不了 token）。
 */
import { useEffect, useMemo, useRef, useState } from "react";

import { V } from "@/shared/scopes";
import { useBodyDoc } from "../../nodes/BodyContext";
import type { NodeBodyProps } from "../../nodes/bodyRegistry";
import { BUSINESS_NODE_TYPES } from "../plugin";
import { businessOf, withBusiness } from "../types";
import { attachmentPreviewUrl, pickFiles, readImageMeta } from "../upload";
import { getBackend } from "../../../platform/backend";
import { isNodeBusy } from "../run";

/** 重新识别图标（循环箭头；与项目其它图标同源做法：字符串 SVG 内联） */
const RETRY_ICON =
    '<svg viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M224,128a96,96,0,1,1-28.12-67.88V32a8,8,0,0,1,16,0v48a8,8,0,0,1-8,8H156a8,8,0,0,1,0-16h27.42A80,80,0,1,0,208,128a8,8,0,0,1,16,0Z"/></svg>';

/** 资产卡头部图标（图片框 + 山，与项目既有资产图标同源） */
const ASSET_ICON =
    '<svg viewBox="0 0 256 256" fill="currentColor"><path d="M216,40H40A16,16,0,0,0,24,56V200a16,16,0,0,0,16,16H216a16,16,0,0,0,16-16V56A16,16,0,0,0,216,40ZM40,56H216V154.69l-41.37-41.38a16,16,0,0,0-22.63,0L92,173.37,68,149.37a16,16,0,0,0-22.63,0L40,154.69ZM40,200V175.31l16-16,35.31,35.32a8,8,0,0,0,11.32,0L164,133l52,52v15Z"/></svg>';

/**
 * 空态上传图标（用户截图口径 2026-11-08）：文件 + 向上箭头。
 * 只在"还没上传图片"时显示在卡片正中，配浅蓝圆角底 —— 图标本身就是"点这里上传"的提示，
 * 不再在卡里放大段说明文字（那样卡片像说明书，不像资产卡）。
 */
const UPLOAD_ICON =
    '<svg viewBox="0 0 256 256" fill="currentColor"><path d="M213.66,82.34l-56-56A8,8,0,0,0,152,24H56A16,16,0,0,0,40,40V216a16,16,0,0,0,16,16H200a16,16,0,0,0,16-16V88A8,8,0,0,0,213.66,82.34ZM160,51.31,188.69,80H160ZM200,216H56V40h88V88a8,8,0,0,0,8,8h48V216Zm-42.34-61.66a8,8,0,0,1,0,11.32L136,187.31V144a8,8,0,0,0-16,0v43.31l-21.66-21.65a8,8,0,0,1,11.32-11.32L120,164.69l10.34-10.35A8,8,0,0,1,157.66,154.34Z"/></svg>';

export function ImageBizNode({ node }: NodeBodyProps) {
    const doc = useBodyDoc();
    const editable = doc.editable(node.id);
    const biz = businessOf(node) as
        | { role?: string; attachment?: { path?: string; fileName?: string; mimeType?: string; width?: number; height?: number } }
        | undefined;
    const attachment = biz?.attachment;
    const isProduct = node.nodeType === BUSINESS_NODE_TYPES.productImage;
    const busy = isNodeBusy(node);

    const [src, setSrc] = useState("");
    const [error, setError] = useState("");
    const [uploading, setUploading] = useState(false);
    const [notice, setNotice] = useState("");
    /** 文件名就地编辑（标的：input 聚焦才可改，失焦/回车落库） */
    const [nameDraft, setNameDraft] = useState<string | null>(null);
    const objectUrlRef = useRef("");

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
     * 当前图若连着被点的核对表 → 取那一行的 box（归一化 0~1）→ 叠一个框。
     */
    /**
     * 点中某一行时，在图上亮出它的文字框。
     *
     * ★ 读**自己的行**（business.rows = 真身），不去读核对表的投影：
     *   行身份（rid）就是数据唯一身份，自己持有就自己判断，不需要知道经过了几张表。
     *   （以前读 tableConfigOf(核对表).rowCards → 跨节点耦合，且核对表行曾经丢了 box）
     */
    const highlightBox = useMemo(() => {
        const rid = doc.highlightedRid;
        if (!rid) return null;
        const own = businessOf(node)?.rows ?? [];
        const hit = own.find((r) => r.rid === rid);
        return hit?.box ?? null;
    }, [doc, node]);

    /** 上传/换图：走公共口（upload.ts）；成功后写回节点 */
    const onPick = async () => {
        if (!editable || uploading || busy) return;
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
                        ...(meta.width > 0
                            ? { h: Math.max(120, Math.round(((cur.w ?? 300) * meta.height) / meta.width) + 34) }
                            : {}),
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

    /** 文件名落库（标的 M9 的等价：失焦/回车时写 title） */
    const commitName = () => {
        const next = (nameDraft ?? "").trim();
        setNameDraft(null);
        if (!next || next === node.title) return;
        doc.updateNode(node.id, (cur) => ({ ...cur, title: next }));
    };

    /**
     * 识别状态：**读界面内存态**（doc.recognizeState，按本节点 id）。
     * 不写节点、不落库 —— 刷新后这里为空，卡片显示"就绪/未上传"，
     * 没结果的等用户点「重新识别」（不自动重试、不偷偷花钱）。
     */
    const recog = doc.recognizeState?.[node.id];
    const recognizing = recog?.status === "running" || recog?.status === "pending";
    const statusText = uploading
        ? "上传中…"
        : recognizing
          ? `识别中 ${recog?.done ?? 0}/${recog?.total ?? 0}`
          : recog?.status === "failed"
            ? "识别失败"
            : recog?.status === "done"
              ? "已识别"
              : attachment?.path
                ? "就绪"
                : "未上传";

    return (
        <>
            {/* 头部条：标的 asset-card-meta（图标 + 可改文件名 + 小字） */}
            <div className="asset-card-meta" onPointerDown={(e) => e.stopPropagation()} {...V}>
                <span className="asset-meta-icon" dangerouslySetInnerHTML={{ __html: ASSET_ICON }} {...V} />
                <input
                    aria-label="文件名称"
                    title="点击修改文件名称"
                    value={nameDraft ?? node.title ?? ""}
                    readOnly={!editable}
                    onFocus={() => setNameDraft(node.title ?? "")}
                    onChange={(e) => setNameDraft(e.target.value)}
                    onBlur={commitName}
                    onKeyDown={(e) => {
                        if (e.key === "Enter") {
                            e.preventDefault();
                            commitName();
                            (e.target as HTMLInputElement).blur();
                        }
                        if (e.key === "Escape") {
                            e.preventDefault();
                            setNameDraft(null);
                            (e.target as HTMLInputElement).blur();
                        }
                    }}
                    {...V}
                />
                {/* 识别状态 + 真实失败原因（长文案放 title，不撑破卡片）*/}
                <small
                    title={recog?.status === "failed" ? recog.error || "识别失败" : statusText}
                    style={
                        recog?.status === "failed"
                            ? { color: "var(--danger, #d4380d)" }
                            : recognizing
                              ? { color: "var(--accent, #1677ff)" }
                              : undefined
                    }
                    {...V}
                >
                    {statusText}
                </small>
                {/*
                  重新识别（用户口径：前端只需要这一个手动按钮，用轻量图标）：
                  自动发起只在"上传后第一次"发生；之后想重跑必须用户点这里。
                  状态用颜色表达：busy=强调色（识别中）/ failed=危险色（上次失败，可重试）。
                */}
                {/* 重新识别只属于图纸链：产品主图的行来自评审报告，不该重识别（用户 2026-11-12）*/}
                {attachment?.path && !isProduct && doc.reRecognize ? (
                    <button
                        type="button"
                        className={["asset-meta-retry", recognizing ? "busy" : "", recog?.status === "failed" ? "failed" : ""]
                            .filter(Boolean)
                            .join(" ")}
                        title={
                            recog?.status === "failed"
                                ? `上次识别失败：${recog.error || "未知原因"}`
                                : recognizing
                                  ? `识别中 ${recog?.done ?? 0}/${recog?.total ?? 0}`
                                  : "重新识别这张图"
                        }
                        disabled={recognizing || !editable}
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                            e.stopPropagation();
                            doc.reRecognize?.(node.id);
                        }}
                        dangerouslySetInnerHTML={{ __html: RETRY_ICON }}
                        {...V}
                    />
                ) : null}
            </div>

            {/* 图片区：有图显示图（+ 高亮框），无图显示空态并可点击上传 */}
            <div className="asset-card-body" {...V}>
                {src ? (
                    <span className="asset-card-image-wrap" {...V}>
                        <img src={src} alt={attachment?.fileName || node.title} {...V} />
                        {/* 更换图片：右上角标，hover 才显形（照项目 .thumb-x 一族的做法）*/}
                        <button
                            type="button"
                            className="asset-card-replace"
                            title="更换图片"
                            aria-label="更换图片"
                            disabled={uploading || busy || !editable}
                            onPointerDown={(e) => e.stopPropagation()}
                            onClick={(e) => {
                                e.stopPropagation();
                                void onPick();
                            }}
                            dangerouslySetInnerHTML={{ __html: UPLOAD_ICON }}
                            {...V}
                        />
                        {highlightBox ? (
                            <span
                                className="image-highlight-box"
                                style={{
                                    left: `${highlightBox[0] * 100}%`,
                                    top: `${highlightBox[1] * 100}%`,
                                    width: `${Math.max(0, highlightBox[2] - highlightBox[0]) * 100}%`,
                                    height: `${Math.max(0, highlightBox[3] - highlightBox[1]) * 100}%`,
                                }}
                                {...V}
                            />
                        ) : null}
                    </span>
                ) : (
                    /* 空态：中间一个上传图标（浅蓝圆角底），图标本身就是"点这里上传"的提示 */
                    <span className="asset-card-empty" {...V}>
                        {/* 上传入口 = 图标本身（标的口径：点图标才上传）*/}
                        <button
                            type="button"
                            className="asset-empty-icon"
                            title="上传图片"
                            aria-label="上传图片"
                            disabled={uploading || busy || !editable}
                            onPointerDown={(e) => e.stopPropagation()}
                            onClick={(e) => {
                                e.stopPropagation();
                                void onPick();
                            }}
                            dangerouslySetInnerHTML={{ __html: UPLOAD_ICON }}
                            {...V}
                        />
                        {error ? <small className="asset-empty-error" {...V}>{`取图失败：${error}`}</small> : null}
                    </span>
                )}
            </div>
            {notice ? (
                <small className="asset-card-notice" {...V}>
                    {notice}
                </small>
            ) : null}
        </>
    );
}