import { fileURLToPath, URL } from "node:url";

import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

/**
 * 复刻版构建配置。
 *
 * 【为什么没有 Tailwind / antd】标的画布样式全部来自它自己的 CSS
 *   （v-83492fb9.css 等 39 份，已抽进 src/styles/）。
 *   引入 UI 库会带一套默认样式，与标的原值抢优先级 → 还原度无法验收。
 */
export default defineConfig({
    plugins: [react()],
    resolve: {
        alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
    },
    server: { port: 5300, strictPort: true },
    build: { outDir: "dist", sourcemap: false },
});
