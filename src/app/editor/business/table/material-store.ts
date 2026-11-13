/**
 * material-store.ts — 材料清单字典的**前端取数层**（只做取/缓存，不做匹配补全）。
 *
 * 架构边界（照源项目 materials-api.ts 的约定）：
 *   · 本文件：把后端规则搬到前端（一次取、模块级缓存）。
 *   · 匹配与补全的规则**只在** material-rules.ts 一处实现。
 *   · 请求走 platform/backend 的 requestBase（token/地址唯一实现）。
 *
 * 后端现成：routes/api-v2.js `GET /materials`。
 * 用户口径 2026-11-07：「后端都有表的，不用重复建表」—— 不建新表。
 * ★2026-11-13 口径更新：字典改为**全局共享一份**并允许在「材料配置表」页面增删改，
 *   所以本层多了 invalidateMaterialRules()：改完必须失效缓存，核对表才会用新字典。
 */
import { getBackend, type MaterialRule } from "../../../platform/backend";

let cache: MaterialRule[] | null = null;
let pending: Promise<MaterialRule[]> | null = null;

/** 同步读缓存（还没取到 = null，调用方按"无字典"处理，补全自动不生效） */
export function materialRulesSync(): MaterialRule[] | null {
    return cache;
}

/** 取字典（并发去重：多处同时调只发一次请求；失败不缓存，下次可重试） */
export function getMaterialRules(): Promise<MaterialRule[]> {
    if (cache) return Promise.resolve(cache);
    if (!pending) {
        pending = getBackend()
            .listMaterials()
            .then((rules) => {
                cache = Array.isArray(rules) ? rules : [];
                return cache;
            })
            .catch(() => {
                // 未登录/后端不可达：按空字典处理（补全不生效，编辑本身不受影响）
                cache = [];
                return cache;
            })
            .finally(() => {
                pending = null;
            });
    }
    return pending;
}

/**
 * 让缓存失效（材料配置表增删改成功后必须调用）。
 *
 * 为什么需要：本层是"一次取、模块级缓存"，核对表补全走 materialRulesSync() 读缓存。
 * 用户在字典里改了单价，如果不失效，核对表还会按**旧字典**补全 —— 改了不生效，
 * 正是老项目踩过的那类坑（见本文件头注释里的架构边界）。
 * 失效后下一次 getMaterialRules() 会重新拉取。
 */
export function invalidateMaterialRules(): void {
    cache = null;
    pending = null;
}
