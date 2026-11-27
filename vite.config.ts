import { fileURLToPath, URL } from "node:url";
import { readFile } from "node:fs/promises";

import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import type { Plugin } from "vite";

/**
 * 复刻版构建配置。
 *
 * 【为什么没有 Tailwind / antd】标的画布样式全部来自它自己的 CSS
 *   （v-83492fb9.css 等 39 份，已抽进 src/styles/）。
 *   引入 UI 库会带一套默认样式，与标的原值抢优先级 → 还原度无法验收。
 */

/**
 * 开发期 Skill 目录回放（**只影响 dev，不影响生产**）。
 *
 * 为什么需要它：标的 `/api/skill-agent-catalog` 需要登录态（实测未登录返回
 *   401 `{"ok":false,"error":"请先登录"}`）。复刻版开发服务器没有标的登录 cookie，
 *   所以把**标的真实数据**按标的服务端源码的映射规则回放出来：
 *     规则来源 server/skillAgentRoutes.ts L18–24 +
 *              server/skills.ts L522–525 + server/skillLibrary.ts L24–31
 *     数据来源 标的 data/skill-library/index.json（系统 Skill 库）
 *              + 标的 data/skills.json（自定义/导入 Skill）
 *   抓取脚本：_tools/capture-skill-catalog.cjs，产物：dev-fixtures/skill-catalog.json
 *   → 767 条 / 8 类，不是编造数据。
 *
 * 关闭方式：配置 VITE_API_BASE（接真实后端）时本中间件自动让位。
 */
function devSkillCatalogReplay(): Plugin {
    const fixture = fileURLToPath(new URL("./dev-fixtures/skill-catalog.json", import.meta.url));
    return {
        name: "dev-skill-catalog-replay",
        apply: "serve",
        configureServer(server) {
            if (process.env.VITE_API_BASE) return; // 接了真实后端就不回放
            server.middlewares.use("/api/skill-agent-catalog", (req, res, next) => {
                if (req.method !== "GET" || (req.url !== "/" && req.url !== "")) return next();
                readFile(fixture, "utf8").then(
                    (text) => {
                        res.setHeader("Content-Type", "application/json; charset=utf-8");
                        res.end(text);
                    },
                    (err: unknown) => {
                        res.statusCode = 500;
                        res.setHeader("Content-Type", "application/json; charset=utf-8");
                        res.end(JSON.stringify({ ok: false, error: `dev 回放数据读取失败：${String((err as Error).message || err)}` }));
                    },
                );
            });
        },
    };
}

export default defineConfig({
    plugins: [react(), devSkillCatalogReplay()],
    resolve: {
        alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
    },
    server: {
        port: 5300,
        strictPort: true,
        watch: {
            // 分析目录已移到仓库同级 CanvasReplica-analysis；根下若再出现同名目录，不要纳入监听。
            ignored: ["**/_xyq_profile/**", "**/_xyq_p2/**", "**/_xiaoyunque/**", "**/_xyq_run/**"],
        },
    },
    build: { outDir: "dist", sourcemap: false },
});
