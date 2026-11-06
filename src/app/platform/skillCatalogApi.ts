/**
 * Skill 目录请求 —— **唯一入口**（不要在组件里各自 fetch）。
 *
 * 【源码依据 1：传输】`kS`（反编译 app-deobfuscated.js L7273–7290）
 *   const r = await fetch(`/api${n}`, { credentials: "same-origin" })
 *   d = await r.json()
 *   if (!r.ok || d?.ok === false) throw Object.assign(new Error(d?.error || `HTTP ${r.status}`), { status: r.status })
 *
 * 【源码依据 2：校验】`Mu()`（同文件 L47652–47675）
 *   const t = await qe.get("/skill-agent-catalog")
 *   if (!Array.isArray(t?.skills)) throw new Error("Skill 目录响应无效，请更新并重启宿主服务")
 *   F.value = t.skills.filter((e) => e.enabled !== false)
 *   → 注意：**加载时只按 enabled 过滤**；kind/builtin 的过滤在正文判据 _s() 里做（不同层，不合并）。
 *
 * 【源码依据 3：路由契约】server/skillAgentRoutes.ts L18–L24（标的后端可读 TS）
 */
import type { SkillCatalogItem } from "../../shared/skillCatalog";

/** 与源码 d?.error || `HTTP ${status}` 一致的错误对象（带 status，便于调用方只显示文案） */
function httpError(message: string, status?: number): Error & { status?: number } {
    const err = new Error(message) as Error & { status?: number };
    if (status) err.status = status;
    return err;
}

/**
 * 拉取 Skill 目录。
 * @param baseUrl 为空 = 同源（源码就是同源 `/api/...`）；接自有后端时传前缀。
 */
export async function fetchSkillCatalog(baseUrl = ""): Promise<SkillCatalogItem[]> {
    const url = `${baseUrl.replace(/\/$/, "")}/api/skill-agent-catalog`;
    const res = await fetch(url, { credentials: "same-origin" });
    let body: unknown = null;
    try {
        body = await res.json();
    } catch {
        // 源码也是 try/catch 后按状态码抛错（body 保持 null）
    }
    const data = body as { ok?: boolean; error?: string; skills?: unknown } | null;
    if (!res.ok || data?.ok === false) {
        throw httpError(data?.error || `HTTP ${res.status}`, res.status);
    }
    if (!Array.isArray(data?.skills)) {
        throw new Error("Skill 目录响应无效，请更新并重启宿主服务");
    }
    return data.skills as SkillCatalogItem[];
}
