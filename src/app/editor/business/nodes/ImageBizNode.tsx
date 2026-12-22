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
/** 放大倍数的存储键（全画布共用一份；走 platform/storage，画布层不直接碰 localStorage）*/
const LENS_ZOOM_KEY = "canvas.lens.zoom";
import { businessOf, withBusiness, type BusinessProductSpec } from "../types";
import { productSpecTextOf } from "../productSpecOf";
import { attachmentPreviewUrl, kindOfPicked, pickFiles, readImageMeta, REPORT_ACCEPT } from "../upload";
import { getBackend } from "../../../platform/backend";
import { readStore, writeStore } from "../../../platform/storage";
import { isNodeBusy } from "../run";
import { LensWindow } from "./LensWindow";
import {
    boxToRect,
    imageDisplayRect,
    lensPosAtSide,
    lensPosFromOffset,
    lensSizeOf,
    normalizeZoom,
    offsetFromDrag,
    pickLensSide,
    rectToBox,
    stepZoom,
    zoomToStore,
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
        | {
              role?: string;
              attachment?: { path?: string; fileName?: string; mimeType?: string; width?: number; height?: number };
              /** ★ 2026-12-09 产品规格（只有产品主图卡有）*/
              spec?: BusinessProductSpec;
          }
        | undefined;
    const attachment = biz?.attachment;
    /** 本卡对应的规格（一张主图卡 = 一个规格）；模板图卡为 undefined */
    const spec = biz?.spec;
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
    /**
     * ★ 2026-12-09 规格单行文本是否需要滚动。
     *   规格条放卡外、单行显示：放得下就静止，放不下才向左循环滚（用户要看全貌）。
     *   判定靠实测宽度（ResizeObserver），不猜字数 —— 中英文混排按字估必错。
     */
    const specBoxRef = useRef<HTMLDivElement | null>(null);
    const specTrackRef = useRef<HTMLSpanElement | null>(null);
    const [specScrolls, setSpecScrolls] = useState(false);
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
    /**
     * ★ 2026-11-20 框的**钉住位置**（用户口径：甲 + A + 换图不定住）
     *
     *   「用户通过鼠标移动模板图片上的透明矩形框调整定位的时候，
     *     希望在定位好的地方点击后可以定住，然后用户可以移动放大窗」
     *
     * 语义（用户三选）：
     *   甲  钉住后鼠标再动，框**完全不动**（要再点一下解除）
     *   A   再点一下图片任意位置 → 解除，恢复跟随
     *   ③   换图 / 换行不继承钉住状态（每次重新跟随）
     *
     * 为什么放在视图层、不进数据模型：
     *   它只是"我这一眼要看哪儿"的临时状态，不是业务数据 ——
     *   存进 business 会被撤销栈、复制画布、多人协作带去，语义就脏了。
     */
    const [pinnedAt, setPinnedAt] = useState<{ x: number; y: number } | null>(null);
    /**
     * 门内的开关：放大窗当前是否打开。
     * 与"选中行"分开（用户定乙）：点 × 只关窗，选中行保留 ——
     * 因为选中行还要用来删除行/复制行/新增行，不能因为关窗就把选择清掉。
     */
    const [lensOpen, setLensOpen] = useState(false);
    /** 最后一次鼠标在图片上的位置（钉住时也记：解除时要无缝跟上）*/
    const lastHoverRef = useRef<{ x: number; y: number } | null>(null);
    /**
     * ★ 2026-11-21 放大倍数：**记住**（用户定甲）。
     *
     * 存在 platform/storage（画布/状态层不得直接调 localStorage —— 见 platform/storage.ts 头注释）。
     * 全画布共用一份：调好一次，之后所有图片都用这个倍数。
     * 初值读存储；脏数据由 normalizeZoom 归一（否则 "abc" 会让窗算出 NaN 宽高）。
     */
    const [lensZoom, setLensZoomState] = useState<number>(() => normalizeZoom(readStore(LENS_ZOOM_KEY)));
    /** 改倍数 = 同时落存储（唯一写入口，避免两处各写一遍）*/
    const setLensZoom = useCallback((updater: (z: number) => number) => {
        setLensZoomState((prev) => {
            const next = normalizeZoom(updater(prev));
            writeStore(LENS_ZOOM_KEY, zoomToStore(next));
            return next;
        });
    }, []);

    /* 换行/换图 → 清掉临时状态（否则框停在上一次的拖动位置）*/
    useEffect(() => {
        setDraftBox(null);
        setHoverAt(null);
        /* ★ 换图/换行不继承钉住（用户选③：不要定住）*/
        setPinnedAt(null);
        lastHoverRef.current = null;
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
     * 框在容器内的矩形。优先级：**钉住 > 悬停 > 拖过 > AI 位置**
     *
     * ★ 2026-11-20 新增最高优先级「钉住」：
     *   用户点一下图片 → 框定住（pinnedAt），鼠标再动也不变，
     *   方便**一边把放大窗拖到顺手的位置、一边慢慢核对**（用户原话）。
     *   再点一下 → 解除，恢复悬停跟随（用户选 A）。
     *
     * 悬停优先 = 淘宝体验；点行后鼠标未动时 hoverAt 为 null → 停在 AI 位置（吸附）。
     */
    const marqueeRect = useMemo(() => {
        const clampCenter = (center: { x: number; y: number }) => {
            const { w, h } = marqueeSize;
            return {
                x: Math.min(Math.max(displayRect.x, center.x - w / 2), Math.max(displayRect.x, displayRect.x + displayRect.w - w)),
                y: Math.min(Math.max(displayRect.y, center.y - h / 2), Math.max(displayRect.y, displayRect.y + displayRect.h - h)),
                w,
                h,
            };
        };
        /* ① 钉住：最高优先级，鼠标怎么动都不影响 */
        if (pinnedAt && displayRect.w > 0) return clampCenter(pinnedAt);
        /* ② 悬停跟随（淘宝体验）*/
        if (hoverAt && displayRect.w > 0) return clampCenter(hoverAt);
        /* ③ 拖过的框 */
        if (draftBox) return boxToRect(draftBox, displayRect);
        /* ④ AI 给的位置 */
        if (highlightBox) return boxToRect(highlightBox, displayRect);
        return { x: 0, y: 0, w: 0, h: 0 };
    }, [pinnedAt, hoverAt, draftBox, highlightBox, marqueeSize, displayRect]);

    /* ══════════════════════════════════════════════════════════════════
     * ★ 2026-11-21 **核对模式的门**（用户定稿的核心架构）
     *
     * 用户原话：
     *   「只有用户鼠标移动到图片上就跳出放大窗，这样太干扰视线」
     *   「只有当用户选中行，说明他开始要核对数据，这个时候才触发弹出放大窗」
     *   「只有用户没有选中行，说明不是核对状态，所以整套交互都不应该出现」
     *
     * 所以放大镜的**外层是"核对状态"，内层才是"窗开没开"**：
     *
     *   第一层 门 = 有选中行（doc.highlightedRid 有值）
     *     门外：框不显示、窗不显示、鼠标划过图片毫无反应
     *     门内：框出现（起始为该行的 box），放大窗自动弹出
     *
     *   第二层 开关 = lensOpen（门内的独立开合）
     *     点 × → 只关窗（**不清选中行**），因为选中行还要用来删除/复制/新增行
     *     关窗后再点图片 → 重新钉住 + 窗重开
     *
     * 为什么门用 doc.highlightedRid 而不是新造状态：
     *   它本来就是"点行号 → 高亮该行来源"的既有信号（EditorStage handleHighlightRid，
     *   再点同一行会 toggle 成 null）。复用它 = 不新增第二个 owner。
     * ══════════════════════════════════════════════════════════════════ */

    /** 门：有选中行 = 进入核对模式 */
    const inReviewMode = !!doc.highlightedRid;

    /**
     * 门的生命周期：进入时**自动开窗**，退出时**全部清空**。
     *
     * 为什么进入要自动开：用户选中行就是要看那一行的文字，多一步点开是负担。
     * 为什么退出要清状态：门外不该残留钉住/拖框/悬停 —— 否则下次进来框会停在上次的位置，
     *   而那一行可能已经换了一行，看起来就是"框跳错地方"。
     *
     * 注意：只依赖 inReviewMode（布尔），**不依赖每一行的 rid** ——
     *   在同一行的多选/切换下不重置，避免用户钉住后又白钉一次。
     */
    const prevInReviewRef = useRef(false);
    useEffect(() => {
        if (inReviewMode && !prevInReviewRef.current) {
            /* 刚进入核对模式 → 自动开窗 */
            setLensOpen(true);
        }
        if (!inReviewMode && prevInReviewRef.current) {
            /* 退出核对模式 → 门内所有临时状态清空 */
            setLensOpen(false);
            setPinnedAt(null);
            setHoverAt(null);
            setDraftBox(null);
            lastHoverRef.current = null;
        }
        prevInReviewRef.current = inReviewMode;
    }, [inReviewMode]);

    /** 框对应的归一化 box（放大窗取图用）——**必须在核对模式内**才有值 */
    const activeBox = useMemo<[number, number, number, number] | null>(() => {
        /* 门外：没有框、没有窗（整套交互不出现）*/
        if (!inReviewMode) return null;
        if (!(displayRect.w > 0 && displayRect.h > 0) || !(marqueeRect.w > 0)) return null;
        return rectToBox(marqueeRect, displayRect);
    }, [inReviewMode, marqueeRect, displayRect]);

    /** 放大窗位置（视口坐标，fixed）*/
    const [winPos, setWinPos] = useState<{ x: number; y: number } | null>(null);

    /**
     * ★ 2026-11-21 放大窗的**自由位置偏好**（用户定稿：拖到哪儿就在哪儿，不限制）。
     *
     * 替代 2026-11-20 的「方位记忆」—— 那时把拖动结果**吸附回卡片四边**，
     * 用户实测「范围有点太小，想拖到核对表四周放不过去」。
     *
     * 现在记的是**相对卡片左上角的偏移**（lensX / lensY）：
     *   · 拖过 → 窗就停在那个偏移处，任意位置，不吸附、不受四边限制
     *   · 仍相对卡片 → 卡片移动时窗跟着走（用户口径「默认位置可以跟随卡片」）
     *   · 没拖过（旧数据 / 首次）→ offset 为 null，走自动避让
     *
     * 兼容：老数据里的 lensSide / lensOffset 不再读取 —— 直接回归自动避让，
     * 不迁移、不猜（那两个字段表达的是"四边"，与现在的自由位置不是同一件事）。
     */
    const lensPref = useMemo<{ offsetX: number | null; offsetY: number | null }>(() => {
        const p = (businessOf(node) as { lensX?: unknown; lensY?: unknown } | null) ?? null;
        const x = Number(p?.lensX);
        const y = Number(p?.lensY);
        return {
            offsetX: Number.isFinite(x) ? x : null,
            offsetY: Number.isFinite(y) ? y : null,
        };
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

        /*
         * 位置分两条路（用户 2026-11-21 定稿）：
         *   ① 用户拖过（lensX/lensY 有值）→ **自由位置**，任意处、不吸附、不受四边限制
         *   ② 没拖过 → 自动避让（默认贴着卡片，且不压别的卡）
         */
        let pos: { x: number; y: number };
        if (lensPref.offsetX !== null && lensPref.offsetY !== null) {
            pos = lensPosFromOffset({
                card,
                size,
                offsetX: lensPref.offsetX,
                offsetY: lensPref.offsetY,
                viewportW,
                viewportH,
            });
        } else {
            /*
             * 自动避让失败绝不能拖垮卡片渲染（布局避让是锦上添花）。
             * 第一版这里抛错导致整张卡变成红色报错框（用户截图）——
             * 现在兜底：查不到别的卡就用默认右侧。
             */
            /* 用 ReturnType 推导方位类型 —— 不必再单独 import LensSide（少一处重复声明）*/
            let side: ReturnType<typeof pickLensSide> = "right";
            try {
                side = pickLensSide({ card, size, others: otherCards(), viewportW, viewportH });
            } catch {
                side = "right";
            }
            pos = lensPosAtSide({ card, size, side, offset: 0, viewportW, viewportH });
        }
        setWinPos(pos);
    }, [activeBox, lensZoom, lensPref.offsetX, lensPref.offsetY, otherCards]);

    /** 拖动框（手动微调；拖动时停掉悬停跟随）*/
    const marqueeDragRef = useRef<{ sx: number; sy: number; ox: number; oy: number; moved: boolean } | null>(null);
    /**
     * 锁定/解锁的核心逻辑（供"点在框外"的 onWrapClick 和"点在框上"的 onMarqueeUp 共用）。
     *
     * ★ 2026-12-22 抽出来的原因：原来只有 onWrapClick 处理锁定，而它开头会把
     *   .closest(".image-highlight-box, button") 命中的点击整体吞掉——这是为了不
     *   误把"拖框/点关闭"算成"点图片"，但代价是用户拖完框、原地点一下想锁定时，
     *   这次点击的 target 恰好落在框内，也被一起吞掉了，锁不上。拆成共享函数后，
     *   onMarqueeUp 可以在"这次按下没有发生拖拽位移"时单独调用它，让"点在框上"
     *   也能生效，同时不影响 onWrapClick 原有"点在框外"的路径。
     *
     * @param fallbackPoint 没有 lastHoverRef 记录时的兜底坐标（容器内相对坐标）。
     */
    const toggleLockAt = useCallback(
        (fallbackPoint: { x: number; y: number }) => {
            if (!inReviewMode) return;
            if (!(displayRect.w > 0)) return;
            /* 窗被关掉过 → 点图片重新开窗（并顺手钉住，符合"我要看这块"的意图）*/
            if (!lensOpen) {
                setLensOpen(true);
                setPinnedAt(lastHoverRef.current ?? null);
                return;
            }
            if (pinnedAt) {
                /* 解除：立刻接管鼠标当前位置，视觉上无缝 */
                setPinnedAt(null);
                setHoverAt(lastHoverRef.current);
                return;
            }
            /* 钉住：优先用鼠标当前位置；没有（从没动过鼠标）就用点击点 */
            setPinnedAt(lastHoverRef.current ?? fallbackPoint);
        },
        [displayRect.w, pinnedAt, inReviewMode, lensOpen],
    );

    const onMarqueeDown = useCallback(
        (e: React.PointerEvent<HTMLDivElement>) => {
            e.stopPropagation();
            e.preventDefault();
            (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
            marqueeDragRef.current = { sx: e.clientX, sy: e.clientY, ox: marqueeRect.x, oy: marqueeRect.y, moved: false };
            setHoverAt(null);
        },
        [marqueeRect.x, marqueeRect.y],
    );
    /** 按下后累计位移超过这个门槛才算"拖动"，否则算"点击"（常见的点击容差）。*/
    const DRAG_THRESHOLD_PX = 3;
    const onMarqueeMove = useCallback(
        (e: React.PointerEvent<HTMLDivElement>) => {
            const d = marqueeDragRef.current;
            if (!d) return;
            e.stopPropagation();
            if (!(displayRect.w > 0 && displayRect.h > 0)) return;
            if (!d.moved && (Math.abs(e.clientX - d.sx) > DRAG_THRESHOLD_PX || Math.abs(e.clientY - d.sy) > DRAG_THRESHOLD_PX)) {
                d.moved = true;
            }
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
    /**
     * ★ 2026-12-22：松手时如果这次按下没有发生过真实拖拽（moved 仍是 false），
     *   就当成一次"点在框上的点击"，走跟 onWrapClick 一样的锁定/解锁逻辑——
     *   否则用户拖完框原地点一下想锁定，这次点击会被外层 onWrapClick 的
     *   .closest(".image-highlight-box") 排除判断直接吞掉，锁不上（真实复现的问题）。
     *   真的拖动过（moved=true）则维持原样，不触发锁定，避免和拖拽意图冲突。
     */
    const onMarqueeUp = useCallback(
        (e: React.PointerEvent<HTMLDivElement>) => {
            const wasRealDrag = marqueeDragRef.current?.moved ?? false;
            marqueeDragRef.current = null;
            try {
                (e.currentTarget as HTMLElement).releasePointerCapture?.(e.pointerId);
            } catch {
                /* 已释放 */
            }
            if (!wasRealDrag) {
                const r = e.currentTarget.getBoundingClientRect();
                toggleLockAt({ x: e.clientX - r.left, y: e.clientY - r.top });
            }
        },
        [toggleLockAt],
    );

    /**
     * 鼠标在图片上移动 → 框跟随（钉住时**不更新**，但记下位置备用）。
     *
     * ★ 2026-11-21 **门外完全不响应**（用户原话：不是核对状态，整套交互都不该出现）。
     *   门外连 lastHoverRef 都不写 —— 免得下次进核对模式时用了很久以前的位置。
     */
    const onWrapMove = useCallback(
        (e: React.PointerEvent<HTMLSpanElement>) => {
            if (!(displayRect.w > 0)) return;
            if (!inReviewMode) return; // 门外：毫无反应
            const r = e.currentTarget.getBoundingClientRect();
            const at = { x: e.clientX - r.left, y: e.clientY - r.top };
            /*
             * ★ 钉住时**不写 hoverAt**（用户选甲：框完全不动）。
             *   但仍要记住最新位置 —— 解除钉住时要立刻跟到鼠标当前处，
             *   否则会「解除后框还停在上次位置、要动一下鼠标才跟上来」。
             */
            lastHoverRef.current = at;
            if (pinnedAt) return;
            setHoverAt(at);
        },
        [displayRect.w, pinnedAt, inReviewMode],
    );

    /**
     * 点击图片 = 钉住 / 解除钉住（用户 2026-11-20 定甲，2026-11-21 扩了"重新开窗"）。
     *
     * 用户原话：「自动定位放大窗位置不准，所以用户需要手动移动鼠标调准位置，
     *            所以定住的交互不能删除」
     *   → 框跟随鼠标 = **调准工具**；点一下 = **定住**。这两个都是核对模式内的工具，保留。
     *
     * 三个动作（都在门内）：
     *   · 窗关着（点过 ×）→ **重新开窗 + 钉住**（关窗后想再看，最自然的入口就是点图）
     *   · 已钉住 → 解除，恢复跟随
     *   · 没钉住 → 钉在当前鼠标位置
     *
     * 门外（没有选中行）→ 完全不响应（用户原话：整套交互都不该出现）。
     *
     * 为什么用 onClick 而不是 onPointerDown：
     *   按下还可能是"拖卡"或"拖框"的起点，与点击语义冲突；
     *   点击（按下+抬起、位移很小）才是用户的"我要定住这里"。
     * 拖框上的按下已被 onMarqueeDown 拦下并 stopPropagation，不会走到这里。
     */
    const onWrapClick = useCallback(
        (e: React.MouseEvent<HTMLSpanElement>) => {
            /* 门外：没有选中行 = 不在核对，点图片不做任何事 */
            if (!inReviewMode) return;
            /* 点在框/按钮/关闭键上 → 不是"点图片"，交给它们自己处理 */
            if ((e.target as HTMLElement | null)?.closest(".image-highlight-box, button")) return;
            const r = e.currentTarget.getBoundingClientRect();
            toggleLockAt({
                x: e.clientX - r.left,
                y: e.clientY - r.top,
            });
        },
        [inReviewMode, toggleLockAt],
    );

    /**
     * ★ 2026-11-21 关窗（点 ×）= **只关窗，不动选中行**（用户定乙）。
     *
     * 为什么不清选中行：用户原话「选中行还有其他操作，比如删除行，新增行，复制行什么的」——
     *   选中行是表格的操作单位，关掉放大窗不该把用户的选择也清掉。
     * 所以这里只 setLensOpen(false) + 清门内临时状态，
     * highlightedRid 由用户自己再点一次行号来取消（那是表格侧的事）。
     */
    const closeLens = useCallback(() => {
        setLensOpen(false);
        setPinnedAt(null);
        setHoverAt(null);
        setDraftBox(null);
        lastHoverRef.current = null;
    }, []);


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
            /* ★ 2026-12-09 传本卡 id：谁点谁更新（多规格时不能靠"找第一张主图"）*/
            const done = await doc.uploadReviewReport?.(file, node.id);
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
     * ★ 2026-12-09 规格单行文本（只读，来自评审报告解析）。
     *
     * 用 productSpecTextOf 生成（唯一实现：规格名与规格原文相同时不重复显示，
     * 否则会看到"左双+右双 · 左双+右双 · 280*101*92"）。
     */
    const specText = productSpecTextOf(spec);

    /** 实测是否超出容器宽度 → 决定要不要滚（放得下就别让短文本也晃）*/
    useEffect(() => {
        const box = specBoxRef.current;
        if (!box) return;
        const measure = () => {
            const track = specTrackRef.current;
            if (!track) {
                setSpecScrolls(false);
                return;
            }
            /* 有副本时 track 是两份宽，用「单份宽」比较：取第一个子元素宽度 */
            const single = (track.firstElementChild as HTMLElement | null)?.scrollWidth ?? track.scrollWidth;
            setSpecScrolls(single > box.clientWidth + 1);
        };
        measure();
        if (typeof ResizeObserver === "undefined") return;
        const ro = new ResizeObserver(measure);
        ro.observe(box);
        return () => ro.disconnect();
    }, [specText]);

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
                        /**
                         * ★ 2026-11-20 必须带 data-no-card-drag（否则 onClick 永远不触发）。
                         *
                         * 为什么：卡片的 onCardPointerDown 是把**原生事件直接函数调用**转发给画布的
                         * （不经过 React 冒泡，子元素 stopPropagation 完全无效），
                         * 而画布的拖卡分支会无条件 preventDefault ——
                         * 浏览器收到 pointerdown 的 preventDefault 后**不再派发 click**。
                         * 所以要让"点图片 = 钉住框"生效，必须在这里豁免拖卡
                         * （EditorStage L2649 就是这么放过玻璃框的）。
                         *
                         * 副作用（可接受）：在图片区域按住拖动**不会拖走卡片** ——
                         * 想拖卡请抓卡头/空白处，这与玻璃框的既有行为一致。
                         */
                        data-no-card-drag="1"
                        onPointerMove={onWrapMove}
                        onPointerLeave={() => setHoverAt(null)}
                        onClick={onWrapClick}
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
                        {/* ★ 2026-11-21 门外不画框（用户：不是核对状态，整套交互都不该出现）*/}
                        {inReviewMode && marqueeRect.w > 0 ? (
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
            {/**
             * ★ 2026-12-09 产品规格条（**只有产品主图卡**）：放在**卡片下方**、单行、只读。
             *
             * 【为什么放卡片外面（position:absolute; top:100%）】
             *   · 放卡内会被 .asset-card-body（绝对定位铺满整卡）盖住 —— 实测"刷新后看不见"
             *   · 若让它参与卡内布局又会挤压图片、或把卡片撑到非对称
             *   放卡外则：卡片尺寸完全不变、不遮挡图片，与上面那行 .asset-card-meta 对称。
             *
             * 【为什么单行 + 自动滚动】
             *   规格/尺寸/米数一行放不下，截断就看不着全貌。文字超出时向左循环滚动，
             *   用户能看全；放得下就静止（不滚动，避免短文本也晃）。
             *
             * 【为什么不可编辑】
             *   用户口径（2026-12-09）：规格信息来自评审报告解析，只用来核对看着对不对，
             *   不需要在卡上改。要改就重新上传报告 —— 避免卡上出现第二处可改的规格真相。
             */}
            {isProduct ? (
                <div className="image-node-spec" ref={specBoxRef} {...V}>
                    {specText ? (
                        <span ref={specTrackRef} className={["image-node-spec-track", specScrolls ? "scrolls" : ""].filter(Boolean).join(" ")} {...V}>
                            <span className="image-node-spec-text" {...V}>{specText}</span>
                            {/* 复制一份用于无缝循环（只在需要滚动时才渲染，省 DOM）*/}
                            {specScrolls ? (
                                <span className="image-node-spec-text" aria-hidden="true" {...V}>{specText}</span>
                            ) : null}
                        </span>
                    ) : (
                        <span className="image-node-spec-text" {...V}>（还没有规格数据：上传评审报告）</span>
                    )}
                </div>
            ) : null}
            {/* 放大窗：挂在卡片 body 之外 + fixed（卡片 overflow:hidden 会裁掉它）
                ★ 2026-11-21 显示条件是「门内 + 开关打开」：
                   · 门外（没选中行）→ activeBox 为 null，窗自然不出现
                   · 门内但点过 ×（lensOpen=false）→ 也不出现，点图片可重开 */}
            {lensOpen && activeBox && winPos ? (
                <LensWindow
                    src={src}
                    box={activeBox}
                    naturalWidth={attachment?.width || 0}
                    naturalHeight={attachment?.height || 0}
                    size={lensSizeOf(lensZoom)}
                    screenX={winPos.x}
                    screenY={winPos.y}
                    zoom={lensZoom}
                    onZoomStep={(deltaY) => setLensZoom((z) => stepZoom(z, deltaY))}
                    onMove={(pos) => {
                        /**
                         * ★ 2026-11-21 用户拖动窗 → 记**相对卡片的自由偏移**（lensX / lensY）。
                         *
                         * 为什么不再吸附四边：用户实测「范围有点太小，想拖到核对表四周放不过去」。
                         *   旧做法把落点换算成"最近的方位"（right/left/top/bottom），
                         *   于是拖到哪儿都被拉回卡片边上 —— 这正是被抱怨的现象。
                         * 现在：落在哪就是哪，不再吸附、不再受四边限制。
                         * 仍记"相对卡片"而不是屏幕绝对坐标 —— 卡片移动时窗要跟着走
                         * （用户口径「默认位置可以跟随卡片」）。
                         */
                        const el = wrapRef.current;
                        /* 用 [data-card-id]（.node 不是卡片根类，找不到）*/
                        const cardEl = el?.closest("[data-card-id]") as HTMLElement | null;
                        const target = cardEl ?? el;
                        if (!target) return;
                        const r = target.getBoundingClientRect();
                        const picked = offsetFromDrag({
                            card: { x: r.left, y: r.top, w: r.width, h: r.height },
                            pos,
                        });
                        setWinPos(pos);
                        doc.updateNode(node.id, (cur) =>
                            withBusiness(cur, { lensX: picked.offsetX, lensY: picked.offsetY } as never),
                        );
                    }}
                    /**
                     * ★ 2026-11-21 点 × = **只关窗**（用户定乙）。
                     *
                     * 旧代码这里是 `doc.highlightRid?.(doc.highlightedRid ?? "")` ——
                     * 那是"再点一次同一行"的 toggle，会把**选中行一起清掉**。
                     * 用户明确否决：「选中行还有其他操作，比如删除行，新增行，复制行什么的」。
                     * 所以现在只关窗 + 清门内临时状态，选中行留给用户自己点行号取消。
                     */
                    onClose={closeLens}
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
