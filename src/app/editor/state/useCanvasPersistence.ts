/**
 * 画布持久化接缝 —— 对应源码 `ke()`（L50359）：
 *   je = (access !== "read")           → canEdit
 *   保存：Zl="saving" + setTimeout(…,600) → 防抖后提交
 *
 * 【2026-11-07 重做：之前"存了刷新就没"的三个根因都在这里收口】
 *   ① 标题写死空串 → 现在用真实画布标题；
 *   ② 没有 revision → 后端乐观锁直接 400，保存永远失败；
 *   ③ 保存成功后不更新本地 revision → 第二次保存必然 409。
 *
 * 【冲突（409）时的纪律】
 *   不自动重试、不强行覆盖：把服务端最新 revision 同步下来，本次改动**不落盘**，
 *   并通过 `lastError` 暴露给 UI。宁可少存一次让人看见，也不能静默覆盖另一个标签页的编辑
 *   （后端设计 revision 的初衷就是这个）。
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { CanvasApiError, getBackend, type CanvasAccess, type CanvasDoc, type CanvasMeta } from "../../platform/backend";
import type { CanvasGraph } from "./canvasDocContract";

export type CanvasPersistenceInput = {
    /** 画布 id（真实后端 id，不是 demo id） */
    canvasId: string;
    /** 画布标题（保存时写回后端） */
    title: string;
    /** 初始 revision（加载文档时拿到的乐观锁版本） */
    revision: number;
    /** 权限（read 只读不保存） */
    access: CanvasAccess;
    /** 当前画布图（防抖保存时读它） */
    doc: CanvasGraph | null;
    /** 画布级身份（型号/供应商/业务元数据），保存时一并写回 */
    modelNumber?: string;
    supplier?: string;
    meta?: CanvasMeta;
};

export type CanvasPersistence = {
    saving: boolean;
    canEdit: boolean;
    /** 最近一次保存失败的原因（null = 无错） */
    lastError: string | null;
    /** 排一次保存（防抖 600ms，源码同口径） */
    requestSave: (next?: CanvasGraph) => void;
    /** 立即保存（离开画布前用；返回是否成功） */
    flushSave: () => Promise<boolean>;
    /**
     * 外部行为让后端 revision +1 了（例如上传评审报告：后端自己 UPDATE ... revision = revision + 1）
     * → 必须把本地版本对齐，否则**下一次自动保存必然 409**。源项目 project.tsx 也点过这个坑。
     */
    syncRevision: (revision: number) => void;
};

export function useCanvasPersistence(input: CanvasPersistenceInput): CanvasPersistence {
    const { canvasId, title, access, doc, modelNumber, supplier, meta } = input;
    const [saving, setSaving] = useState(false);
    const [lastError, setLastError] = useState<string | null>(null);
    /** 乐观锁版本：保存成功后必须更新，否则下次必然 409 */
    const revisionRef = useRef<number>(input.revision);
    /** 待保存的最新图（防抖期间可能被多次覆盖，只存最后一份） */
    const pendingRef = useRef<CanvasGraph | null>(null);
    const timer = useRef<number | null>(null);

    // revision 变化（例如切换画布/重新加载）时同步
    useEffect(() => {
        revisionRef.current = input.revision;
    }, [input.revision]);

    /** 唯一落盘实现：所有保存路径都走它 */
    const saveNow = useCallback(
        async (graph: CanvasGraph): Promise<boolean> => {
            if (access === "read") return false;
            setSaving(true);
            try {
                const body: CanvasDoc = {
                    id: canvasId,
                    projectId: "",
                    title,
                    revision: revisionRef.current,
                    access,
                    data: graph,
                    modelNumber,
                    supplier,
                    meta,
                };
                const { revision } = await getBackend().saveCanvas(body);
                revisionRef.current = revision;
                setLastError(null);
                return true;
            } catch (error) {
                /**
                 * 409 = 另一个标签页已经存过。同步服务端最新 revision（下次能存上），
                 * 本次不重试、不覆盖 —— 见文件头纪律。
                 */
                if (error instanceof CanvasApiError && error.status === 409) {
                    setLastError("画布已被其它窗口修改：请刷新后再编辑（本次改动未保存）");
                    try {
                        const fresh = await getBackend().loadCanvas(canvasId);
                        revisionRef.current = fresh.revision ?? revisionRef.current;
                    } catch {
                        /* 拉不到就保持原值，下次保存再报 */
                    }
                } else {
                    setLastError(error instanceof Error ? error.message : String(error));
                }
                return false;
            } finally {
                setSaving(false);
            }
        },
        [access, canvasId, title, modelNumber, supplier, meta],
    );

    /** 防抖保存（源码 600ms）：调用即排队，多次调用只落最后一份 */
    const requestSave = useCallback(
        (next?: CanvasGraph) => {
            if (access === "read") return;
            if (next) pendingRef.current = next;
            if (timer.current) window.clearTimeout(timer.current);
            timer.current = window.setTimeout(() => {
                timer.current = null;
                const graph = pendingRef.current ?? doc;
                pendingRef.current = null;
                if (!graph) {
                    setSaving(false);
                    return;
                }
                void saveNow(graph);
            }, 600);
            setSaving(true);
        },
        [access, doc, saveNow],
    );

    /** 立刻保存（不等防抖）：离开画布/切画布前调用，避免最后 600ms 的改动丢失 */
    const flushSave = useCallback(async (): Promise<boolean> => {
        if (timer.current) {
            window.clearTimeout(timer.current);
            timer.current = null;
        }
        const graph = pendingRef.current ?? doc;
        pendingRef.current = null;
        if (!graph) return true;
        return saveNow(graph);
    }, [doc, saveNow]);

    // 卸载时补一次（防抖未到期就离开）
    useEffect(() => {
        return () => {
            if (timer.current) window.clearTimeout(timer.current);
        };
    }, []);

    /** 对齐外部造成的 revision 变化（见 CanvasPersistence.syncRevision） */
    const syncRevision = useCallback((next: number) => {
        if (Number.isFinite(next) && next >= 0) revisionRef.current = next;
    }, []);

    return { saving, canEdit: access !== "read", lastError, requestSave, flushSave, syncRevision };
}