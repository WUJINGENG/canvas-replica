/**
 * material-store.ts — 材料清单字典的**前端取数层**（只做取/缓存，不做匹配补全）。
 *
 * 架构边界（照源项目 materials-api.ts 的约定）：
 *   · 本文件：把后端规则搬到前端（一次取、模块级缓存）。
 *   · 匹配与补全的规则**只在** material-rules.ts 一处实现。
 *   · 请求走 platform/backend 的 requestBase（token/地址唯一实现）。
 *
 * 后端现成：routes/api-v2.js L52 `GET /materials`。
 * 用户口径 2026-11-07：「后端都有表的，不用重复建表」—— 不建新表、不做本地编辑，
 * 资产库页的「材料配置表」就是这份数据的只读视图。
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
