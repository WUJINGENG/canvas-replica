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
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

import { V } from "@/shared/scopes";
import { useBodyDoc } from "../../nodes/BodyContext";
import type { NodeBodyProps } from "../../nodes/bodyRegistry";
import { BUSINESS_NODE_TYPES } from "../plugin";
import { businessOf, withBusiness } from "../types";
import { attachmentPreviewUrl, kindOfPicked, pickFiles, readImageMeta, REPORT_ACCEPT } from "../upload";
import { getBackend } from "../../../platform/backend";
import { isNodeBusy } from "../run";
import { LensWindow } from "./LensWindow";
import {
    DEFAULT_ZOOM,
    boxToRect,
    imageDisplayRect,
    lensPosAtSide,
    lensSizeOf,
    pickLensSide,
    rectToBox,
    sideFromDrag,
    stepZoom,
    type LensSide,
} from "./lensGeometry";

/** 重新识别图标（循环箭头；与项目其它图标同源做法：字符串 SVG 内联） */
const RETRY_ICON =
    '<svg viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M224,128a96,96,0,1,1-28.12-67.88V32a8,8,0,0,1,16,0v48a8,8,0,0,1-8,8H156a8,8,0,0,1,0-16h27.42A80,80,0,1,0,208,128a8,8,0,0,1,16,0Z"/></svg>';

/** 资产卡头部图标（图片框 + 山，与项目既有资产图标同源） */
const ASSET_ICON =
    '<svg viewBox="0 0 256 256" fill="currentColor"><path d="M216,40H40A16,16,0,0,0,24,56V200a16,16,0,0,0,16,16H216a16,16,0,0,0,16-16V56A16,16,0,0,0,216,40ZM40,56H216V154.69l-41.37-41.38a16,16,0,0,0-22.63,0L92,173.37,68,149.37a16,16,0,0,0-22.63,0L40,154.69ZM40,200V175.31l16-16,35.31,35.32a8,8,0,0,0,11.32,0L164,133l52,52v15Z"/></svg>';

/**
 * 上传图标 = 标的常量 `pv`（app-deobfuscated.js L70288 的 `image-node-empty` 分支用的就是它，
 * 逐字照抄，含 xmlns）。
 *
 * 查证过程（都写过脚本、读过原文，不是猜）：
 *   · 标的"文件"形状的图标常量只有三个：pv / $Q / Ka
 *   · $Q → "导入完整画布包"按钮（L67130），不是资产卡
 *   · Ka → 文件类占位（canvas-node-overview-placeholder 等）
 *   · pv  → **image-node-empty**（图片卡空态）← 就是本卡该用的这个
 */
const UPLOAD_ICON =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" fill="currentColor"><path d="M213.66,82.34l-56-56A8,8,0,0,0,152,24H56A16,16,0,0,0,40,40V216a16,16,0,0,0,16,16H200a16,16,0,0,0,16-16V88A8,8,0,0,0,213.66,82.34ZM160,51.31,188.69,80H160ZM200,216H56V40h88V88a8,8,0,0,0,8,8h48V216Zm-42.34-77.66a8,8,0,0,1-11.32,11.32L136,139.31V184a8,8,0,0,1-16,0V139.31l-10.34,10.35a8,8,0,0,1-11.32-11.32l24-24a8,8,0,0,1,11.32,0Z"/></svg>';

export function ImageBizNode({ node }: NodeBodyProps) {
    const doc = useBodyDoc();
    /*
     * ★ 2026-11-20 判据分工（用户实测"按钮要放大才能点"查出）：
     *   本卡没有"格内编辑"，下面全部是**操作**（改标题 / 识别 / 上传 / 换图）——
     *   按标的结构走：按钮/操作用**权限**（doc.canEdit = 标的 je），不看缩放。
     *   标的图片卡上传按钮（L70277）连 disabled 都没有。
     *   缩放门（doc.editable）只留给表格格内编辑。
     */
    const editable = doc.canEdit;
    const biz = businessOf(node) as
        | { role?: string; attachment?: { path?: string; fileName?: string; mimeType?: string; width?: number; height?: number } }
        | undefined;
    const attachment = biz?.attachment;
    const isProduct = node.nodeType === BUSINESS_NODE_TYPES.productImage;
    const busy = isNodeBusy(node);
    /**
     * 这一个上传入口能不能收评审报告：只有产品主图卡能（报告里带着主图，是它的正路来源）。
     * 模板图卡收了报告没有意义，所以它的入口只收图片。
     */
    const canReport = isProduct && Boolean(doc.uploadReviewReport);

    const [src, setSrc] = useState("");
    const [uploading, setUploading] = useState(false);
    const [notice, setNotice] = useState("");
    /** 报告解析中（后端解析 + 建/更新主图节点，期间入口禁用，避免连点建两张）*/
    const [reportBusy, setReportBusy] = useState(false);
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
                /* 取图失败写到 notice（标的没有单独的取图错误位，避免造第二个提示区）*/
                if (alive) setNotice(`取图失败：${reason instanceof Error ? reason.message : String(reason)}`);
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

    /*
     * ══════════ 电商放大镜（2026-11-19，用户口径：完全对标淘宝）══════════
     *
     * 淘宝是**两个东西**：
     *   ① 图片上一块细微玻璃框（选取器）—— 就是原来的高亮框，改成淘宝样式
     *   ② 框旁边弹出一个放大窗（fixed，独立于卡片，不受 overflow 裁剪）
     *
     * 交互（用户定：方案甲）：
     *   · 鼠标移到图片上 → 框跟随鼠标、放大窗出现（淘宝体验）
     *   · 点表格行 → 框吸附到该行文字位置；鼠标一动就解锁回到跟随
     *   · 拖动框 → 手动微调
     *   · 滚轮 → 调放大倍数
     *
     * 为什么放大窗不能放进卡片：.asset-card-body 是 overflow:hidden，
     *   窗口超出边界会被裁掉一半（实测过）。
     */

    /** 容器（图片显示区）尺寸 */
    const wrapRef = useRef<HTMLSpanElement | null>(null);
    const [wrapSize, setWrapSize] = useState({ w: 0, h: 0 });
    useLayoutEffect(() => {
        const el = wrapRef.current;
        if (!el) return;
        const update = () => setWrapSize({ w: el.clientWidth, h: el.clientHeight });
        update();
        if (typeof ResizeObserver === "undefined") return;
        const ro = new ResizeObserver(update);
        ro.observe(el);
        return () => ro.disconnect();
    }, [src]);

    /** 鼠标悬停位置（容器像素）；null = 没在图上 */
    const [hoverAt, setHoverAt] = useState<{ x: number; y: number } | null>(null);
    /** 拖动后的框（归一化）；null = 用 AI 的位置 */
    const [draftBox, setDraftBox] = useState<[number, number, number, number] | null>(null);
    /** 放大倍数 */
    const [lensZoom, setLensZoom] = useState(DEFAULT_ZOOM);

    /* 换行/换图 → 清掉临时状态（否则框停在上一次的拖动位置）*/
    useEffect(() => {
        setDraftBox(null);
        setHoverAt(null);
    }, [doc.highlightedRid, attachment?.path]);

    /** 图片在容器里的实际显示区（补偿 object-fit:contain 的留白）*/
    const displayRect = useMemo(
        () =>
            imageDisplayRect({
                containerW: wrapSize.w,
                containerH: wrapSize.h,
                naturalW: attachment?.width || 0,
                naturalH: attachment?.height || 0,
            }),
        [wrapSize.w, wrapSize.h, attachment?.width, attachment?.height],
    );

    /** 框边长：AI 给的框太大/太小时夹一下 */
    const marqueeSize = useMemo(() => {
        const base = highlightBox ? boxToRect(highlightBox, displayRect) : null;
        return {
            /* 用户口径：框"稍微大点"*/
            w: Math.min(360, Math.max(80, base ? base.w * 1.35 : 130)),
            h: Math.min(360, Math.max(60, base ? base.h * 1.35 : 100)),
        };
    }, [highlightBox, displayRect]);

    /**
     * 框在容器内的矩形。优先级：**悬停 > 拖过 > AI 位置**
     *
     * 悬停优先 = 淘宝体验；点行后鼠标未动时 hoverAt 为 null → 停在 AI 位置（吸附）。
     */
    const marqueeRect = useMemo(() => {
        if (hoverAt && displayRect.w > 0) {
            const { w, h } = marqueeSize;
            const x = Math.min(Math.max(displayRect.x, hoverAt.x - w / 2), displayRect.x + displayRect.w - w);
            const y = Math.min(Math.max(displayRect.y, hoverAt.y - h / 2), displayRect.y + displayRect.h - h);
            return { x, y, w, h };
        }
        if (draftBox) return boxToRect(draftBox, displayRect);
        if (highlightBox) return boxToRect(highlightBox, displayRect);
        return { x: 0, y: 0, w: 0, h: 0 };
    }, [hoverAt, draftBox, highlightBox, marqueeSize, displayRect]);

    /** 框对应的归一化 box（放大窗取图用）*/
    const activeBox = useMemo<[number, number, number, number] | null>(() => {
        if (!(displayRect.w > 0 && displayRect.h > 0) || !(marqueeRect.w > 0)) return null;
        return rectToBox(marqueeRect, displayRect);
    }, [marqueeRect, displayRect]);

    /** 放大窗位置（视口坐标，fixed）*/
    const [winPos, setWinPos] = useState<{ x: number; y: number } | null>(null);

    /**
     * ★ 2026-11-20 放大窗的方位偏好（用户定方案 A：记方位不记坐标）。
     * 存在本节点的 business 上：换图仍是同一套偏好，且随画布持久化。
     * side=null 表示用户没拖过 → 走自动避让。
     */
    const lensPref = useMemo<{ side: LensSide | null; offset: number }>(() => {
        const p = (businessOf(node) as { lensSide?: unknown; lensOffset?: unknown } | null) ?? null;
        const s = String(p?.lensSide ?? "");
        const side = s === "right" || s === "left" || s === "top" || s === "bottom" ? (s as LensSide) : null;
        const off = Number(p?.lensOffset);
        return { side, offset: Number.isFinite(off) ? off : 0 };
    }, [node]);

    /**
     * 别的卡片在视口里的矩形 —— 自动避让用（不能压住核对表等）。
     *
     * ★ 2026-11-20 修正两处（第一版写错，整张卡当场渲染崩溃）：
     *   ① 选择器属性名写错：卡片根元素用的是 **data-card-id**（NodeCard L237），
     *      我写成了 data-node-id —— 那属性根本不存在，`querySelector` 遇到非法
     *      选择器直接抛错 → 整张卡渲染失败（用户截图那个红框报错）。
     *   ② 没做异常兜底：布局避让是**锦上添花**，它失败绝不能拖垮卡片渲染。
     *      现在整体 try/catch：查不到/抛错就当"没有其他卡片"，退化成默认右侧。
     */
    const otherCards = useCallback((): { x: number; y: number; w: number; h: number }[] => {
        const out: { x: number; y: number; w: number; h: number }[] = [];
        try {
            for (const n of doc.allNodes()) {
                if (n.id === node.id) continue;
                const el = document.querySelector(`[data-card-id="${n.id}"]`);
                if (!(el instanceof HTMLElement)) continue;
                const r = el.getBoundingClientRect();
                if (r.width > 0 && r.height > 0) out.push({ x: r.left, y: r.top, w: r.width, h: r.height });
            }
        } catch {
            /* 布局查询失败 → 当作没有遮挡（宁可窗放默认位置，也不能让卡片崩）*/
            return [];
        }
        return out;
    }, [doc, node.id]);

    /**
     * 放大窗位置（视口坐标，fixed）。
     *
     * ★ 2026-11-20 改为「锚定卡片 + 方位记忆 + 自动避让」（用户定方案 A）。
     *
     * 【为什么不再跟着框跑】
     *   原来 = 框位置 + 14px。框跟着鼠标满图跑 → 窗满屏乱跑 →
     *   用户实测「放大弹窗位置不固定，核对时候挡住表格编辑」。
     *   淘宝的窗其实是固定占位（图片右侧预留区），它旁边没有要紧内容；
     *   我们画布上图片右边紧挨核对表 → 照搬必然挡。
     *
     * 【现在】
     *   · 只看**卡片**在视口的位置 + 记住的方位 → 框在图片内怎么动，窗都不动
     *   · 首次自动避让：按 right→left→top→bottom 挑第一个不压别的卡的
     *   · 用户拖动窗 → 换算出方位+偏移存起来（存方位不存坐标，换图/缩放不跑偏）
     */
    useLayoutEffect(() => {
        const el = wrapRef.current;
        if (!activeBox || !el) {
            setWinPos(null);
            return;
        }
        /*
         * ★ 取**整张卡片**的位置（窗要贴着卡，不是贴着图片显示区）。
         *   用 [data-card-id] 而不是 ".node"：卡片根元素的 class 由 node.classes 决定，
         *   不是固定的 "node" —— 我第一版按 .node 找，根本找不到（会退化成图片区）。
         *   data-card-id 是 NodeCard L237 写死的唯一标识，最可靠。
         */
        const cardEl = el.closest("[data-card-id]") as HTMLElement | null;
        const target = cardEl ?? el;
        const r = target.getBoundingClientRect();
        const size = lensSizeOf(lensZoom);
        const card = { x: r.left, y: r.top, w: r.width, h: r.height };
        const viewportW = window.innerWidth;
        const viewportH = window.innerHeight;

        /* 默认方位；用户拖过就用记下的（同一次会话内所有图片共享）*/
        let side = lensPref.side;
        if (!side) {
            /*
             * 自动避让失败绝不能拖垮卡片渲染（布局避让是锦上添花）。
             * 第一版这里抛错导致整张卡变成红色报错框（用户截图）——
             * 现在兜底：查不到别的卡就用默认右侧。
             */
            try {
                side = pickLensSide({ card, size, others: otherCards(), viewportW, viewportH });
            } catch {
                side = "right";
            }
        }
        const pos = lensPosAtSide({ card, size, side, offset: lensPref.offset, viewportW, viewportH });
        setWinPos(pos);
    }, [activeBox, lensZoom, lensPref.side, lensPref.offset, otherCards]);

    /** 拖动框（手动微调；拖动时停掉悬停跟随）*/
    const marqueeDragRef = useRef<{ sx: number; sy: number; ox: number; oy: number } | null>(null);
    const onMarqueeDown = useCallback(
        (e: React.PointerEvent<HTMLDivElement>) => {
            e.stopPropagation();
            e.preventDefault();
            (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
            marqueeDragRef.current = { sx: e.clientX, sy: e.clientY, ox: marqueeRect.x, oy: marqueeRect.y };
            setHoverAt(null);
        },
        [marqueeRect.x, marqueeRect.y],
    );
    const onMarqueeMove = useCallback(
        (e: React.PointerEvent<HTMLDivElement>) => {
            const d = marqueeDragRef.current;
            if (!d) return;
            e.stopPropagation();
            if (!(displayRect.w > 0 && displayRect.h > 0)) return;
            /* 夹在图片显示区内（框拖不出图）*/
            const nx = Math.min(
                Math.max(displayRect.x, d.ox + (e.clientX - d.sx)),
                displayRect.x + displayRect.w - marqueeRect.w,
            );
            const ny = Math.min(
                Math.max(displayRect.y, d.oy + (e.clientY - d.sy)),
                displayRect.y + displayRect.h - marqueeRect.h,
            );
            setDraftBox(rectToBox({ x: nx, y: ny, w: marqueeRect.w, h: marqueeRect.h }, displayRect));
        },
        [displayRect, marqueeRect.w, marqueeRect.h],
    );
    const onMarqueeUp = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
        marqueeDragRef.current = null;
        try {
            (e.currentTarget as HTMLElement).releasePointerCapture?.(e.pointerId);
        } catch {
            /* 已释放 */
        }
    }, []);

    /** 鼠标在图片上移动 → 框跟随 */
    const onWrapMove = useCallback(
        (e: React.PointerEvent<HTMLSpanElement>) => {
            /* 诊断：确认事件真的进来了（临时，验证后删）*/
            if (!(displayRect.w > 0)) return;
            const r = e.currentTarget.getBoundingClientRect();
            setHoverAt({ x: e.clientX - r.left, y: e.clientY - r.top });
        },
        [displayRect.w, displayRect.h],
    );


    /** 上传图片/换图：走公共口（upload.ts）；成功后写回节点 */
    const uploadImage = async (file: File) => {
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

    /**
     * 解析评审报告 → 型号/供应商/规格/尺寸/类别 + **产品主图**（不建报告卡）。
     *
     * 与 Agent 窗口那条是同一条实现（business/reviewReport.applyReviewReport），
     * 卡这里只负责"把结果念出来"；解析与写画布由注入的回调做（它才有 canvasId 与持久化同步）。
     */
    const parseReport = async (file: File) => {
        setReportBusy(true);
        setNotice("");
        try {
            const done = await doc.uploadReviewReport?.(file);
            if (done) setNotice(done.message);
        } catch (reason) {
            setNotice(`报告解析失败：${reason instanceof Error ? reason.message : String(reason)}`);
        } finally {
            setReportBusy(false);
        }
    };

    /**
     * **唯一**上传入口（标的口径：卡上只有这一个上传图标）。
     *
     * 选一次文件，按类型分流：
     *   · 评审报告（xlsx/xls）→ 解析（只有产品主图卡收报告 —— 模板图卡的报告没有意义）
     *   · 其它 → 当图片上传
     * 判定用公共口 kindOfPicked（与 Agent 窗口同一把尺子），不在这里再写一遍规则。
     */
    const onPick = async () => {
        if (!editable || uploading || reportBusy || busy) return;
        const [file] = await pickFiles(canReport ? `image/*,${REPORT_ACCEPT}` : "image/*");
        if (!file) return;
        if (canReport && kindOfPicked(file) === "report") {
            await parseReport(file);
            return;
        }
        await uploadImage(file);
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
    /*
     * ★ 2026-11-19 角标要能回答「**这一张**成没成」（用户口径：只看 12/17 不知道谁好了）。
     *
     * 原来 `识别中 ${done}/${total}` 里的 done/total 是**整批**数字，每张卡都一样。
     * 现在：
     *   · 还在跑 → 「识别中（本批 x/y）」—— 明说是整批，避免误解成"这张占 x/y"；
     *   · 已完成 → 「已识别」（这张自己的结果）；
     *   · 失败   → 「识别失败」。
     * 逐张状态由 onImageResult 写入（识别逐张回调），批次数字不再覆盖它。
     */
    const statusText = uploading
        ? "上传中…"
        : reportBusy
          ? "报告解析中…"
        : recognizing
          ? recog?.total
              ? `识别中（本批 ${recog.done ?? 0}/${recog.total}）`
              : "识别中…"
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
                    <span
                        className="asset-card-image-wrap"
                        ref={wrapRef}
                        onPointerMove={onWrapMove}
                        onPointerLeave={() => setHoverAt(null)}
                        {...V}
                    >
                        <img src={src} alt={attachment?.fileName || node.title} {...V} />
                        {/* 更换图片：右上角标，hover 才显形（照项目 .thumb-x 一族的做法）*/}
                        <button
                            type="button"
                            className="asset-card-replace"
                            title={canReport ? "更换主图 / 上传评审报告" : "更换图片"}
                            aria-label={canReport ? "更换主图或上传评审报告" : "更换图片"}
                            disabled={uploading || busy || !editable}
                            onPointerDown={(e) => e.stopPropagation()}
                            onClick={(e) => {
                                e.stopPropagation();
                                void onPick();
                            }}
                            dangerouslySetInnerHTML={{ __html: UPLOAD_ICON }}
                            {...V}
                        />
                        {/* 淘宝式玻璃框：可拖、悬停跟随、滚轮调倍数 */}
                        {marqueeRect.w > 0 ? (
                            <div
                                className="image-highlight-box"
                                /* 告诉卡片：这块自己拖动，别抢（见 EditorStage onCardPointerDown）*/
                                data-no-card-drag="1"
                                style={{
                                    left: marqueeRect.x,
                                    top: marqueeRect.y,
                                    width: marqueeRect.w,
                                    height: marqueeRect.h,
                                }}
                                role="dialog"
                                aria-label="文字取值框（可拖动对准）"
                                onPointerDown={onMarqueeDown}
                                onPointerMove={onMarqueeMove}
                                onPointerUp={onMarqueeUp}
                                onPointerCancel={onMarqueeUp}
                                onWheel={(e) => {
                                    e.stopPropagation();
                                    setLensZoom((z) => stepZoom(z, e.deltaY));
                                }}
                                {...V}
                            >
                                <button
                                    type="button"
                                    className="image-highlight-close"
                                    aria-label="关闭放大"
                                    onPointerDown={(e) => e.stopPropagation()}
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        setHoverAt(null);
                                        setDraftBox(null);
                                    }}
                                    {...V}
                                >
                                    ×
                                </button>
                            </div>
                        ) : null}
                    </span>
                ) : (
                    /*
                     * 上传按钮 —— **逐字照标的**（app-deobfuscated.js L70277-70290）：
                     *   c("button", { class: "image-node-empty", onPointerdown: stop, onClick: 上传 },
                     *     [ i("span", { innerHTML: ee(pv) }) ])
                     * 标的这里就是一个 <button>，不是"空态提示块"：点它即上传。
                     * 样式也直接用标的类 .image-node-empty（42×42 / radius 11 / accent 10% 底 /
                     * hover 17% + scale 1.05），不再用我自己造的 .asset-empty-*。
                     *
                     * 本卡只多一件事：产品主图的按钮同时收「评审报告」，选完按类型分流。
                     */
                    <button
                        type="button"
                        className="image-node-empty"
                        title={canReport ? "上传主图或评审报告（xlsx）" : "上传图片"}
                        aria-label={canReport ? "上传主图或评审报告" : "上传图片"}
                        disabled={uploading || busy || reportBusy || !editable}
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                            e.stopPropagation();
                            void onPick();
                        }}
                        {...V}
                    >
                        <span dangerouslySetInnerHTML={{ __html: UPLOAD_ICON }} {...V} />
                    </button>
                )}
            </div>
            {/* 放大窗：挂在卡片 body 之外 + fixed（卡片 overflow:hidden 会裁掉它）*/}
            {activeBox && winPos ? (
                <LensWindow
                    src={src}
                    box={activeBox}
                    naturalWidth={attachment?.width || 0}
                    naturalHeight={attachment?.height || 0}
                    size={lensSizeOf(lensZoom)}
                    screenX={winPos.x}
                    screenY={winPos.y}
                    zoom={lensZoom}
                    onMove={(pos) => {
                        /**
                         * 用户拖动窗 → 换算成「方位 + 偏移」存起来（存方位不存坐标：
                         * 换图、缩放、滚动都自动适配，不会跑出视野）。
                         * 全画布共享同一份偏好 —— 用户拖一次，之后所有图片都按这个方位。
                         */
                        const el = wrapRef.current;
                        /* 同上面：用 [data-card-id]（.node 不是卡片根类，找不到）*/
                        const cardEl = el?.closest("[data-card-id]") as HTMLElement | null;
                        const target = cardEl ?? el;
                        if (!target) return;
                        const r = target.getBoundingClientRect();
                        const picked = sideFromDrag({
                            card: { x: r.left, y: r.top, w: r.width, h: r.height },
                            pos,
                            size: lensSizeOf(lensZoom),
                        });
                        setWinPos(pos);
                        doc.updateNode(node.id, (cur) =>
                            withBusiness(cur, { lensSide: picked.side, lensOffset: picked.offset } as never),
                        );
                    }}
                    onClose={() => {
                        setHoverAt(null);
                        setDraftBox(null);
                        doc.highlightRid?.(doc.highlightedRid ?? "");
                    }}
                />
            ) : null}
            {notice ? (
                <small className="asset-card-notice" {...V}>
                    {notice}
                </small>
            ) : null}
        </>
    );
}
