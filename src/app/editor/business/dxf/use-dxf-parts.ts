import { useEffect, useState } from "react";

import { fetchAttachmentBytes } from "../../../platform/backend";
import { parseDxfToParts, type DxfPart } from "./parts.js";

/**
 * use-dxf-parts.ts —— DXF 附件 → 裁片几何（打开节点时按 path 拉原文重解析）
 *
 * 为什么不把几何存进画布文档：一个 3MB 的 DXF 解析出近 5 万个点，存进 graph 会让每次保存
 * 多传几百 KB（实测压缩后仍 60~300KB/文件）。所以文档里只有 `path` + 行数据，
 * 几何**打开时按需重算**（实测 158~432ms，同 path 只算一次，之后走缓存）。
 * 这与老项目 dxf-parts/vectorArchive.js 的口径完全一致（"轮廓不落库，只存引用"）。
 *
 * 【本项目适配】入参从「节点」改成「路径 + 文件名」——
 *   节点形状是画布层的事，本模块只关心「给定一份附件，解析出裁片」。
 *   路径由调用方从 `params.business.attachment.path` 取（见 business/types.ts）。
 */
export type DxfPartsState = {
    status: "idle" | "loading" | "ready" | "error";
    /** 裁片（含轮廓点、内孔、片名、尺寸、包围盒） */
    parts: DxfPart[];
    error?: string;
};

/** 同一份图纸（同一 path）只解析一次，多节点/重渲染共用 */
const cache = new Map<string, DxfPart[]>();
const pending = new Map<string, Promise<DxfPart[]>>();

function loadParts(path: string, fileName: string): Promise<DxfPart[]> {
    const cached = cache.get(path);
    if (cached) return Promise.resolve(cached);
    const inflight = pending.get(path);
    if (inflight) return inflight;
    const task = (async () => {
        const bytes = await fetchAttachmentBytes(path);
        const result = parseDxfToParts(bytes, { fileName });
        cache.set(path, result.parts);
        return result.parts;
    })().finally(() => {
        pending.delete(path);
    });
    pending.set(path, task);
    return task;
}

/** 供调试/测试：清掉解析缓存 */
export function clearDxfPartsCache() {
    cache.clear();
    pending.clear();
}

/**
 * 预热缓存：上传时已经解析过一次（要拿 rows/统计），把结果直接放进缓存，
 * 避免卡片挂载后又解析一遍（大图纸实测 158~432ms，白等一次没意义）。
 */
/**
 * **同步**读几何缓存（不触发解析）。
 *
 * 为什么需要它：producers（数据源工厂）是同步纯函数，而 useDxfParts 是 hook ——
 * 下游要沿线路拿几何，只能同步取已经解析过的那份。没解析过就返回 null（不猜、不阻塞）。
 */
export function cachedDxfParts(path: string): DxfPart[] | null {
    if (!path) return null;
    return cache.get(path) ?? null;
}

export function primeDxfPartsCache(path: string, parts: DxfPart[]): void {
    if (path) cache.set(path, parts);
}

/**
 * @param nonce 「重新解析戳」—— 值变了就让本 Hook 重新读一次缓存。
 *   为什么要它：Hook 的 effect 只依赖 path/fileName，同一份图纸重新解析后
 *   这两个值都没变，effect 不会重跑，界面就看不到新结果。
 *   调用方（DXF 卡）从 `params.business.dxf.reparsedAt` 取。
 */
export function useDxfParts(path: string, fileName: string, nonce = 0): DxfPartsState {
    const cached = path ? cache.get(path) : undefined;
    const [state, setState] = useState<DxfPartsState>(() =>
        cached ? { status: "ready", parts: cached } : { status: path ? "loading" : "idle", parts: [] },
    );

    useEffect(() => {
        if (!path) {
            setState({ status: "idle", parts: [] });
            return;
        }
        const hit = cache.get(path);
        if (hit) {
            setState({ status: "ready", parts: hit });
            return;
        }
        let alive = true;
        setState({ status: "loading", parts: [] });
        loadParts(path, fileName)
            .then((parts) => {
                if (alive) setState({ status: "ready", parts });
            })
            .catch((error: unknown) => {
                if (alive) setState({ status: "error", parts: [], error: error instanceof Error ? error.message : String(error) });
            });
        return () => {
            alive = false;
        };
    }, [path, fileName, nonce]);

    return state;
}
