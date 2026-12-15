/**
 * assert-backend-fetch.ts —— 后端 fetch 唯一入口 backendFetch 的断言（2026-12-15）
 *
 * 背景：后端没启动时登录页显示英文 "Failed to fetch"，看不出原因。
 * 覆盖：
 *   A 网络层失败（fetch 抛 TypeError）→ 中文提示「无法连接后端（host:port），请确认后端已启动」，status=0
 *   B 主动取消（AbortError）原样抛出，不被误报成"后端没开"
 *   C HTTP 错误口径不变：登录 401 仍显示后端原话；token 缺失仍是「未登录：请先登录」
 *   D 提示里的地址跟随 setBackendUrl
 *   E 源码里除 backendFetch 自己外，backend.ts 不再直接调用 fetch(
 */
import { readFileSync } from "node:fs";

let pass = 0;
let fail = 0;
const ok = (n: string, c: boolean, extra?: unknown) => {
    if (c) pass += 1;
    else {
        fail += 1;
        console.log(`  ✗ ${n}${extra !== undefined ? "  " + JSON.stringify(extra) : ""}`);
    }
};

const store = new Map<string, string>();
(globalThis as unknown as { localStorage: Storage }).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, String(v)),
    removeItem: (k: string) => void store.delete(k),
    clear: () => store.clear(),
    key: () => null,
    length: 0,
} as Storage;

const { createCostProBackend, CanvasApiError, backendFetch, setBackendUrl } = await import("@/app/platform/backend");
const realFetch = globalThis.fetch;
const setFetch = (impl: typeof fetch) => {
    globalThis.fetch = impl;
};

/* A 网络层失败 */
{
    setFetch((async () => {
        throw new TypeError("Failed to fetch");
    }) as typeof fetch);
    let err: unknown = null;
    await createCostProBackend().login("canvas_replica", "x").catch((e) => (err = e));
    const e = err as InstanceType<typeof CanvasApiError> | null;
    ok("A1 登录：网络失败抛 CanvasApiError", e instanceof CanvasApiError, String(err));
    ok("A2 提示含默认地址 127.0.0.1:3001", !!e && e.message === "无法连接后端（127.0.0.1:3001），请确认后端已启动", e?.message);
    ok("A3 status=0（无 HTTP 响应）", e?.status === 0);
    ok("A4 不再出现英文 Failed to fetch", !!e && !/Failed to fetch/i.test(e.message));
    let err2: unknown = null;
    await backendFetch("http://127.0.0.1:3001/x").catch((x) => (err2 = x));
    ok("A5 backendFetch 直接调用同样转换", err2 instanceof CanvasApiError);
}

/* B 取消不转换 */
{
    const abort = new DOMException("The operation was aborted.", "AbortError");
    setFetch((async () => {
        throw abort;
    }) as typeof fetch);
    let err: unknown = null;
    await backendFetch("http://127.0.0.1:3001/x").catch((x) => (err = x));
    ok("B1 AbortError 原样抛出", err === abort);
}

/* C 口径不变 */
{
    setFetch((async () =>
        new Response(JSON.stringify({ message: "用户名或密码错误" }), {
            status: 401,
            headers: { "Content-Type": "application/json" },
        })) as typeof fetch);
    let err: unknown = null;
    await createCostProBackend().login("canvas_replica", "bad").catch((e) => (err = e));
    const e = err as InstanceType<typeof CanvasApiError> | null;
    ok("C1 登录 401 仍显示后端原话", e?.message === "用户名或密码错误" && e?.status === 401, e?.message);
    setFetch(realFetch);
    let err2: unknown = null;
    await createCostProBackend().listProjects().catch((x) => (err2 = x));
    ok("C2 无 token 仍是「未登录：请先登录」", (err2 as Error | null)?.message === "未登录：请先登录", (err2 as Error | null)?.message);
}

/* D 地址跟随设置 */
{
    setBackendUrl("http://192.168.1.5:4000/");
    setFetch((async () => {
        throw new TypeError("Failed to fetch");
    }) as typeof fetch);
    let err: unknown = null;
    await backendFetch("x").catch((x) => (err = x));
    ok("D1 提示里的地址跟随 setBackendUrl", (err as Error | null)?.message.includes("192.168.1.5:4000") === true, (err as Error | null)?.message);
}

/* E 源码：不再有直接 fetch( 调用 */
{
    const src = readFileSync("src/app/platform/backend.ts", "utf8");
    const direct = src.split(/\r?\n/).filter((l) => /\bfetch\(/.test(l) && !/^\s*(\*|\/\/)/.test(l));
    ok("E1 backend.ts 只剩 backendFetch 内部一处 fetch(", direct.length === 1, direct);
}

setFetch(realFetch);
console.log(fail === 0 ? `✓ assert-backend-fetch 全部通过（${pass} 项）` : `✗ assert-backend-fetch 失败 ${fail} 项（通过 ${pass}）`);
process.exit(fail === 0 ? 0 : 1);
