/**
 * 产品主图封面 —— 首页画布卡（gallery/ProjectCard）与编辑器「历史记录」（view/CanvasHistoryPanel）
 * **共用这一份**（取图 + 去留白 + 完整显示），两处不再各写一套 hook。
 *
 * 显示规则（2026-11-24 用户口径「产品没有完整露出来，有的大有的小」）：
 *   · 不裁切：object-fit: contain，产品完整露出
 *   · 统一留白：外框内边距由 CSS 变量 --product-cover-pad 决定（首页卡顶部让出按钮行）
 *   · 视觉大小一致：先按 productCoverTrim 找主体包围盒裁掉多余留白、纯色底抠成透明，
 *     再 contain —— 大图小图主体占框面积相近
 *
 * 取图：路径走 attachmentPreviewUrl（带 token 取字节，<img> 直连 /uploads 带不了 token）；
 *   已是 data:/blob:/http 的直接用。处理结果按 key 缓存（同一张主图首页和历史面板只算一次）。
 */
import { useEffect, useState } from "react";
import { attachmentPreviewUrl } from "../business/upload";
import { analyzeCover, clearCoverBackground } from "./productCoverTrim";

/** 分析用的最长边（够 2 倍屏下 250px 宽的缩略图用，也限制泛洪开销）*/
const COVER_MAX_SIDE = 640;
/** 缓存上限：超过就淘汰最早的（并释放它的 blob） */
const COVER_CACHE_MAX = 200;
const cache = new Map<string, Promise<string>>();

function loadImage(src: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.decoding = "async";
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error("封面图加载失败"));
        img.src = src;
    });
}

/** 原图 URL → 去留白后的 blob URL；拿不准/跨域取不到像素 → 原样返回 */
async function trimmedCoverUrl(src: string): Promise<string> {
    const img = await loadImage(src);
    const s = Math.min(1, COVER_MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * s));
    const h = Math.max(1, Math.round(img.naturalHeight * s));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return src;
    ctx.drawImage(img, 0, 0, w, h);
    let data: ImageData;
    try {
        data = ctx.getImageData(0, 0, w, h);
    } catch {
        return src; // 跨域图：拿不到像素就只做 contain
    }
    const a = analyzeCover(data.data, w, h);
    if (!a) return src;
    clearCoverBackground(data.data, w, h, a);
    const out = document.createElement("canvas");
    out.width = a.box.w;
    out.height = a.box.h;
    out.getContext("2d")!.putImageData(data, -a.box.x, -a.box.y, a.box.x, a.box.y, a.box.w, a.box.h);
    const blob = await new Promise<Blob | null>((r) => out.toBlob(r, "image/png"));
    return blob ? URL.createObjectURL(blob) : src;
}

function coverFor(key: string, fetchSrc: () => Promise<string>, ownsSrc: boolean): Promise<string> {
    const hit = cache.get(key);
    if (hit) return hit;
    const job = fetchSrc().then(async (src) => {
        try {
            const out = await trimmedCoverUrl(src);
            if (ownsSrc && out !== src) URL.revokeObjectURL(src);
            return out;
        } catch {
            return src;
        }
    });
    job.catch(() => cache.delete(key)); // 取失败不缓存，下次重试
    cache.set(key, job);
    if (cache.size > COVER_CACHE_MAX) {
        const [oldKey, oldJob] = cache.entries().next().value as [string, Promise<string>];
        cache.delete(oldKey);
        oldJob.then((u) => u.startsWith("blob:") && URL.revokeObjectURL(u)).catch(() => {});
    }
    return job;
}

/**
 * 产品主图封面 URL。
 * @param path      附件相对路径（要带 token 取字节）
 * @param directUrl 已可直接用的 URL（data:/blob:/http），有就优先
 */
export function useProductCover(path?: string, directUrl?: string): { url: string; loading: boolean; failed: boolean } {
    const direct = directUrl && /^(data:|blob:|https?:)/i.test(directUrl) ? directUrl : "";
    const p = String(path || "");
    const key = direct || p;
    const [state, setState] = useState<{ key: string; url: string; failed: boolean }>({ key: "", url: "", failed: false });
    useEffect(() => {
        if (!key) return;
        let alive = true;
        const job = direct
            ? coverFor(`url:${direct}`, () => Promise.resolve(direct), false)
            : coverFor(`path:${p}`, () => attachmentPreviewUrl(p, "image/png"), true);
        job.then(
            (url) => alive && setState({ key, url, failed: false }),
            () => alive && setState({ key, url: "", failed: true }),
        );
        return () => {
            alive = false;
        };
    }, [key, direct, p]);
    const mine = state.key === key;
    return { url: mine ? state.url : "", loading: !!key && !mine, failed: mine && state.failed };
}

/** 封面图本体：完整显示（contain）+ 统一留白（--product-cover-pad）*/
export function ProductCover({ url, alt = "" }: { url: string; alt?: string }) {
    return (
        <span className="product-cover" aria-hidden={alt ? undefined : true}>
            <img className="product-cover-img" src={url} alt={alt} draggable={false} />
        </span>
    );
}
