/**
 * 画布持久化接缝 —— **保存架构照抄标的**（CanvasApp.js L9615-9645 / Wakaru entry.js L35651-35731）
 *
 * 标的的三段（逐段对应实现）：
 *   · fe() 标记保存：脏标记 xa=true + 防抖 600ms（攒操作，只提交一次）
 *   · uo() 真正保存：单飞锁 Qs（同一时刻只一个请求）+ 排队 Fb +
 *                     失败 → **重新标脏**（不丢弃）+ 版本比较（不倒退）
 *   · Zv() 后台保存：撞版本 → load 拿新 version → 重存
 *
 * 【为什么要照抄而不是自己设计】
 *   之前的实现用"定时器驱动 + 409 直接丢弃"，缺陷是：
 *     · 定时器在飞时新变化不受控 → 两个请求带同一 revision → 必撞 409
 *     · 撞了 409 本次改动丢弃 → 用户表现为"刷新后连线没了"
 *   标的用"脏标记 + 单飞锁 + 失败重标脏"把这两件事结构上消灭了。
 *
 * 【冲突语义（照抄）】
 *   撞版本**不覆盖别人**：先拉服务端最新 revision，把本次改动留在脏标记里，下一轮用新版本重试。
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
    /** 当前画布图（保存时永远取最新这一份） */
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
    /** 排一次保存（脏标记 + 防抖 600ms，标的 fe 同口径） */
    requestSave: (next?: CanvasGraph) => void;
    /** 立即保存（离开画布前用；返回是否成功） */
    flushSave: () => Promise<boolean>;
    /**
     * 外部行为让后端 revision +1 了（例如上传评审报告：后端自己 UPDATE ... revision = revision + 1）
     * → 必须把本地版本对齐，否则**下一次自动保存必然撞版本**。
     */
    syncRevision: (revision: number) => void;
};

export function useCanvasPersistence(input: CanvasPersistenceInput): CanvasPersistence {
    const { canvasId, title, access, doc, modelNumber, supplier, meta } = input;
    const [saving, setSaving] = useState(false);
    const [lastError, setLastError] = useState<string | null>(null);

    /** 乐观锁版本：保存成功后必须更新，否则下次必然撞版本 */
    const revisionRef = useRef<number>(input.revision);
    /**
     * 最新图快照（标的的 I.value）。
     * 渲染期同步：保存时**永远取这一份**，所以"存的是最新状态"这件事天然成立，
     * 不需要"存之前先收集一遍待保存数据"。
     */
    const latestRef = useRef<CanvasGraph | null>(doc);
    latestRef.current = doc;

    /** 标的 xa：有未落盘的改动 */
    const dirtyRef = useRef(false);
    /** 标的 Qs：正在保存（单飞锁）*/
    const savingRef = useRef(false);
    /** 标的 Fb：等这次保存结束的排队者 */
    const waitersRef = useRef<(() => void)[]>([]);
    /** 标的 br：防抖定时器 */
    const timer = useRef<number | null>(null);

    /** revision 变化（切换画布/重新加载）时同步 */
    useEffect(() => {
        revisionRef.current = input.revision;
    }, [input.revision]);

    /**
     * 单次提交（标的一次 E.sync 调用）。
     * @returns 是否成功（失败由调用方决定"重新标脏重试"）
     */
    const saveOnce = useCallback(
        async (graph: CanvasGraph): Promise<boolean> => {
            if (access === "read") return false;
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
            /* ⚠ 临时诊断：扫出请求体里的孤立代理项（后端会因此 400）*/
            try {
                const bad = diagFindLoneSurrogate(body);
                if (bad.length) {
                    console.warn("[保存诊断] 发现坏字符 " + bad.length + " 处（前3）:");
                    for (const b of bad.slice(0, 3)) console.warn("  " + b.path + " | " + b.code + " | " + b.around);
                }
            } catch {
                /* 诊断自身出错不影响保存 */
            }
            /* ⚠ 临时诊断：先本地序列化一次，失败时好对照 */
            let diagJson = "";
            try {
                diagJson = JSON.stringify(body);
                const bad = diagFindLoneSurrogate(body);
                if (bad.length) {
                    console.warn("[保存诊断] 坏字符 " + bad.length + " 处（前3）:");
                    for (const b of bad.slice(0, 3)) console.warn("  " + b.path + " | " + b.code + " | " + b.around);
                }
            } catch (e) {
                console.warn("[保存诊断] 本地序列化失败:", (e as Error).message);
            }
            try {
                const { revision } = await getBackend().saveCanvas(body);
                const next = Number(revision);
                /**
                 * 版本比较（照抄标的 `r.version >= On.version`）：
                 * 后端回来的版本不应比本地旧；旧了说明状态异常 → 拉一次真实版本，别拿旧版本继续写。
                 */
                if (Number.isFinite(next) && next >= revisionRef.current) {
                    revisionRef.current = next;
                } else {
                    try {
                        const fresh = await getBackend().loadCanvas(canvasId);
                        revisionRef.current = fresh.revision ?? revisionRef.current;
                    } catch {
                        /* 拉不到就保持原值，下一轮再试 */
                    }
                }
                setLastError(null);
                return true;
            } catch (error) {
                /**
                 * 撞版本（409）：**不覆盖别人**，先拉服务端最新 revision，
                 * 本次改动留在脏标记里，下一轮用新版本重试（标的 Zv 同口径）。
                 */
                if (error instanceof CanvasApiError && error.status === 409) {
                    try {
                        const fresh = await getBackend().loadCanvas(canvasId);
                        revisionRef.current = fresh.revision ?? revisionRef.current;
                    } catch {
                        /* 拉不到就下一轮再试 */
                    }
                    setLastError("画布已被其它窗口修改：正在用最新版本重试保存");
                } else {
                    /* ⚠ 临时诊断：失败时看 body 是否可能被后端判为非法 JSON */
                    console.warn(
                        "[保存诊断] 保存失败:", (error as Error).message,
                        "| body长度=" + diagJson.length,
                        "| 开头=" + diagJson.slice(0, 120),
                        "| 本地可解析=" + (() => { try { JSON.parse(diagJson); return "是"; } catch { return "否"; } })(),
                    );
                    setLastError(error instanceof Error ? error.message : String(error));
                }
                return false;
            }
        },
        [access, canvasId, title, modelNumber, supplier, meta],
    );

    /**
     * 保存循环（照抄标的 uo）：单飞 + 排队 + 失败重标脏。
     *
     * 关键点：
     *   · `savingRef` = 单飞锁：同一时刻只有一个请求在飞，**从结构上消除"两个请求带同一 revision"**
     *   · 在飞期间的调用者等待 → 回来后若有脏再来一轮（保证最后一次改动一定落盘）
     *   · 失败 → `dirtyRef = true`（不丢弃），finally 里自动再来一轮
     */
    const saveLoop = useCallback(async (): Promise<void> => {
        if (timer.current) {
            window.clearTimeout(timer.current);
            timer.current = null;
        }
        /* 已有保存请求在飞 → 排队等它，然后"如果还脏"再接一轮 */
        if (savingRef.current) {
            await new Promise<void>((resolve) => waitersRef.current.push(resolve));
            if (dirtyRef.current) await saveLoop();
            return;
        }
        const graph = latestRef.current;
        if (!graph || !dirtyRef.current || access === "read") {
            setSaving(false);
            return;
        }
        savingRef.current = true;
        dirtyRef.current = false;
        setSaving(true);
        try {
            const ok = await saveOnce(graph);
            if (!ok) dirtyRef.current = true; // ★ 失败重新标脏（标的 catch 里 xa = true）
        } finally {
            savingRef.current = false;
            waitersRef.current.splice(0).forEach((resolve) => resolve());
            if (dirtyRef.current) {
                setSaving(true);
                /**
                 * ★ 还有脏 → 再来一轮，但**必须隔一个防抖间隔**（等价标的 finally 里的 xa && fe()）：
                 *   fe() = 脏标记 + setTimeout(600)。若这里直接 saveLoop()，
                 *   保存持续失败时就会变成高频重试（实测把控制台刷满 400）。
                 */
                if (timer.current) window.clearTimeout(timer.current);
                timer.current = window.setTimeout(() => void saveLoop(), 600);
            } else {
                setSaving(false);
            }
        }
    }, [access, saveOnce]);

    /** 标记保存（照抄标的 fe）：脏标记 + 防抖 600ms，多次调用只提交最后一次 */
    const requestSave = useCallback(
        (next?: CanvasGraph) => {
            if (access === "read") return;
            if (next) latestRef.current = next;
            dirtyRef.current = true;
            setSaving(true);
            if (timer.current) window.clearTimeout(timer.current);
            timer.current = window.setTimeout(() => void saveLoop(), 600);
        },
        [access, saveLoop],
    );

    /** 立刻保存（不等防抖）：离开画布/切画布前调用 */
    const flushSave = useCallback(async (): Promise<boolean> => {
        if (timer.current) {
            window.clearTimeout(timer.current);
            timer.current = null;
        }
        if (!dirtyRef.current) return true;
        await saveLoop();
        return !dirtyRef.current;
    }, [saveLoop]);

    /* 卸载时清定时器（未落盘的改动保存在 dirtyRef 里，下次进入会重新标脏）*/
    useEffect(() => {
        return () => {
            if (timer.current) window.clearTimeout(timer.current);
        };
    }, []);

    /** 对齐外部造成的 revision 变化（见 CanvasPersistence.syncRevision） */
    const syncRevision = useCallback((next: number) => {
        if (Number.isFinite(next) && next >= 0) revisionRef.current = next;
    }, []);

    /**
     * ★ 返回**稳定引用**：调用方（EditorShell）会把它放进 useCallback/useEffect 的依赖，
     *   每次 render 返回新对象会让那些依赖每轮都变 → 保存 effect 自我触发 → 无限保存
     *   （实测表现：画布空闲时 revision 每秒 +1，内容完全相同）。
     */
    const canEdit = access !== "read";
    return useMemo(
        () => ({ saving, canEdit, lastError, requestSave, flushSave, syncRevision }),
        [saving, canEdit, lastError, requestSave, flushSave, syncRevision],
    );
}

/* ⚠ 临时诊断（定位"保存 400 / 不支持的Unicode转义序列"的来源；定位后删）*/
function diagFindLoneSurrogate(value: unknown, path = "", out: { path: string; code: string; around: string }[] = []) {
    if (typeof value === "string") {
        for (let i = 0; i < value.length; i += 1) {
            const c = value.charCodeAt(i);
            const isHigh = c >= 0xd800 && c <= 0xdbff;
            const isLow = c >= 0xdc00 && c <= 0xdfff;
            if (!isHigh && !isLow) continue;
            const pair = isHigh ? value.charCodeAt(i + 1) : value.charCodeAt(i - 1);
            const ok = isHigh ? pair >= 0xdc00 && pair <= 0xdfff : pair >= 0xd800 && pair <= 0xdbff;
            if (!ok) {
                out.push({
                    path,
                    code: (isHigh ? "高代理 U+" : "低代理 U+") + c.toString(16),
                    around: value.slice(Math.max(0, i - 25), i + 25),
                });
                break;
            }
        }
        return out;
    }
    if (Array.isArray(value)) {
        value.forEach((item, i) => diagFindLoneSurrogate(item, `${path}[${i}]`, out));
        return out;
    }
    if (value && typeof value === "object") {
        for (const key of Object.keys(value as Record<string, unknown>)) {
            diagFindLoneSurrogate((value as Record<string, unknown>)[key], path ? `${path}.${key}` : key, out);
        }
    }
    return out;
}
