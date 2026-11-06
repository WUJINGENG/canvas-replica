/**
 * Skill 目录**状态仓库**（唯一 owner：谁去请求、什么时候算加载中、错误文案存哪）。
 *
 * 【源码依据】`Mu()` —— 反编译 app-deobfuscated.js L47652–47675（整块照抄语义）：
 *   let Ht = null;            // 在飞的请求
 *   let Yt = false;           // 飞行期间又被要求刷新 → 跑完再跑一轮
 *   const De = P(false);      // 加载中
 *   const gt = P("");         // 失败原因
 *   function Mu() {
 *     if (Ht) return Yt = true, Ht;                       // 复用在飞的请求
 *     De.value = true, Ht = (async () => {
 *       do {
 *         Yt = false;
 *         try {
 *           const t = await qe.get("/skill-agent-catalog");
 *           if (!Array.isArray(t?.skills)) throw new Error("Skill 目录响应无效，请更新并重启宿主服务");
 *           F.value = t.skills.filter((e) => e.enabled !== false);   // 只按 enabled 过滤
 *           gt.value = "";
 *         } catch (error) {
 *           gt.value = String(error.message || error);
 *           console.warn("[canvas] load skills failed", error);
 *         }
 *       } while (Yt)
 *     })().finally(() => { De.value = false; Ht = null; });
 *     return Ht;
 *   }
 *
 * 【触发点】源码 L47679：`jt(Yo, (t) => { if (t) { Mu(); Wd(); } })`
 *   → 画布就绪（Yo 为真）时加载一次。复刻版在 EditorStage 首次挂载时调 loadSkills()。
 *   另两个触发点：Skill 开关 OL()（L58616 内部 await Mu()）、「重新加载」按钮（L69390）。
 */
import { useSyncExternalStore } from "react";
import type { SkillCatalogItem } from "../../../shared/skillCatalog";
import { fetchSkillCatalog } from "../../platform/skillCatalogApi";

type Snapshot = {
    /** 已按 enabled !== false 过滤后的目录（对应源码 F.value） */
    items: SkillCatalogItem[];
    /** 对应源码 De.value */
    loading: boolean;
    /** 对应源码 gt.value（空串 = 无错误） */
    error: string;
};

let items: SkillCatalogItem[] = [];
let loading = false;
let error = "";
let inflight: Promise<void> | null = null;
let dirty = false;

let snapshot: Snapshot = { items, loading, error };
const listeners = new Set<() => void>();

function publish(): void {
    snapshot = { items, loading, error };
    for (const l of listeners) l();
}

function subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
}

function getSnapshot(): Snapshot {
    return snapshot;
}

/**
 * 加载 Skill 目录（= 源码 Mu）。并发调用复用同一次请求；飞行期间再调会在结束后补跑一轮。
 * 返回值可直接 void：内部已吞掉错误并落到 error 文案（与源码一致）。
 */
export function loadSkills(baseUrl = ""): Promise<void> {
    if (inflight) {
        dirty = true;
        return inflight;
    }
    loading = true;
    publish();
    inflight = (async () => {
        do {
            dirty = false;
            try {
                const list = await fetchSkillCatalog(baseUrl);
                // 源码：F.value = t.skills.filter(e => e.enabled !== false)
                items = list.filter((s) => s.enabled !== false);
                error = "";
            } catch (err) {
                error = String((err as Error)?.message || err);
                console.warn("[canvas] load skills failed", err);
            }
        } while (dirty);
    })().finally(() => {
        // 源码 .finally(() => { De.value = false; Ht = null })
        loading = false;
        inflight = null;
        publish();
    });
    return inflight;
}

/** 组件侧读取（订阅变化 → 目录到了自动重渲染） */
export function useSkillCatalog(): Snapshot & { reload: () => void } {
    const snap = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
    return { ...snap, reload: () => void loadSkills() };
}

/** 非组件侧读取（供 BodyContext 的 () => … 接缝） */
export const skillCatalogApi = {
    list: (): SkillCatalogItem[] => snapshot.items,
    loading: (): boolean => snapshot.loading,
    error: (): string => snapshot.error,
};
