/**
 * 应用入口 —— 对应标的 `index.html` 的 `<div id="app">`。
 *
 * 【证据】应用源文件 `data/developer-apps/.versions/canvas/1.0.351…/source/index.html`：
 *   <body><div id="app"><div class="canvas-boot">…</div></div></body>
 *   <script type="module" src="./assets/index-BaMH8qFc.js">
 * 应用 JS 把根组件（`.canvas-app`）挂到 `#app`。
 *
 * 【等价替换】Vue 是 `createApp(App).mount('#app')`；React 是 `createRoot(#app).render()`。
 * 挂载点 id 必须叫 `app`：应用外壳样式 `html,body,#app{height:100%}` 靠它生效。
 */
import { createRoot } from "react-dom/client";

// 应用自己的样式（自带全部设计令牌）+ 应用外壳 HTML 内联样式
import "@/styles/canvas-app.css";
import "@/styles/shell.css";
// 新建站点表单样式（数值照标的 CSS，颜色用本项目令牌）
import "@/styles/new-site.css";
// 资产库页面样式
import "@/styles/asset-library.css";
/* 钢笔全屏绘制面板（本项目手写样式，与 asset-library.css 同一类） */
import "@/styles/pen-draw.css";
// 登录页样式
import "@/styles/login.css";
/* 标签：外框 + 右上角图标 + 下拉面板（本项目手写样式，颜色用令牌） */
import "@/styles/node-label.css";
/* 产品主图封面（首页画布卡 + 历史记录共用）：完整显示 + 统一留白 */
import "@/styles/product-cover.css";

import { CanvasAppRoot } from "@/app/CanvasAppRoot";
import { createCostProBackend, setBackend } from "@/app/platform/backend";

// 后端切换只改这一处（backend.ts 的注释就是这个意思）。
// 默认真实后端 CostPro V2 :3001；离线调试时改成 createMockBackend()。
setBackend(createCostProBackend());

const el = document.getElementById("app");
if (!el) throw new Error("#app 不存在");
createRoot(el).render(<CanvasAppRoot />);
