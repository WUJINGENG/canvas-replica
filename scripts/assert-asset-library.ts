/**
 * assert-asset-library.ts —— 资产库（按画布分文件夹 + 只显示看得懂的文件）。
 *
 * 用户口径（2026-11-12 两次澄清后的定稿）：
 *   ① 一张画布 = 一个文件夹；**显示**用画布名称，不用 id
 *   ② 名称可被重命名 → 每次实时读，不存副本
 *   ③ 只显示看得懂的：图片 / DXF / 文档；其他一律不出现
 *   ④ 画布工具条的「资产库」按钮与侧栏「资产库」是同一个入口
 *   ⑤ 材料配置表保留（2026-11-07 口径）
 */
import { readFileSync, existsSync } from "node:fs";

let pass = 0;
let fail = 0;
const ok = (label: string, cond: boolean, extra?: unknown) => {
    if (cond) {
        pass += 1;
        return;
    }
    fail += 1;
    console.log(`  ✗ ${label}${extra !== undefined ? `  ${JSON.stringify(extra)}` : ""}`);
};
const read = (p: string): string => (existsSync(p) ? readFileSync(p, "utf8") : "");
const BE = "D:/应用盘/CostPro-Backend-V2";

const KINDS = read(`${BE}/src/services/assetKinds.js`);
const CTRL = read(`${BE}/src/controllers/v2/canvasController.js`);
const ROUTES = read(`${BE}/src/routes/api-v2.js`);
const API = read("src/app/platform/backend.ts");
const ROOT = read("src/app/CanvasAppRoot.tsx");
const VIEW = read("src/app/gallery/GalleryView.tsx");
const PAGE = read("src/app/gallery/AssetLibraryPage.tsx");
const SIDEBAR = read("src/app/gallery/GallerySidebar.tsx");
const TOOLS = read("src/app/editor/CanvasTools.tsx");
const STAGE = read("src/app/editor/EditorStage.tsx");
const SHELL = read("src/app/editor/EditorShell.tsx");

/* ══════ A 白名单只有一个 owner ══════ */
{
    ok("A1 白名单单独成文件（唯一实现）", /IMAGE_EXTS|DXF_EXTS|DOCUMENT_EXTS/.test(KINDS));
    ok("A2 三类都认：图片 / DXF / 文档", /return "image"/.test(KINDS) && /return "dxf"/.test(KINDS) && /return "document"/.test(KINDS));
    ok("A3 白名单外返回 null（= 不显示）", /return null;/.test(KINDS));
    ok("A4 SQL 用 visibleAssetExts()，没硬编码第二份名单",
        /AND LOWER\(a\.ext\) = ANY\(\$2::text\[\]\)/.test(CTRL) && /visibleAssetExts\(\)/.test(CTRL)
            && !/'\.png','\.jpg'/.test(CTRL));
    ok("A5 控制器里再判一次防规则漂移", /if \(!kind\) continue/.test(CTRL));
}

/* ══════ B 分组与名称口径 ══════ */
{
    ok("B1 按画布 id 分组（不是按名称合并）", /GROUP BY d\.id, 2, d\.updated_at, a\.id/.test(CTRL) && /byCanvas/.test(CTRL));
    ok("B2 显示名实时取 canvas_documents.title", /COALESCE\(NULLIF\(TRIM\(d\.title\), ''\), '未命名画布'\) AS canvas_title/.test(CTRL));
    ok("B3 空标题兜成「未命名画布」，不显示空白", /'未命名画布'/.test(CTRL));
    ok("B4 回收站里的画布不进资产库", /AND d\.deleted_at IS NULL/.test(CTRL));
    ok("B5 组内按附件去重（GROUP BY 带 a.id）", /GROUP BY d\.id, 2, d\.updated_at, a\.id/.test(CTRL));
    ok("B6 assets 路由在 /canvas/:id 之前", ROUTES.indexOf("'/canvas/assets'") >= 0 && ROUTES.indexOf("'/canvas/assets'") < ROUTES.indexOf("'/canvas/:id'"));
}

/* ══════ C 前端接口层 ══════ */
{
    ok("C1 类型形状：canvasId 只作 key，canvasTitle 给人看", /canvasId: string;[\s\S]{0,120}canvasTitle: string;/.test(API));
    ok("C2 文件带 kind（后端判的，前端不重判）", /kind: "image" \| "dxf" \| "document";/.test(API));
    ok("C3 真实实现存在", /async listCanvasAssets\(\)/.test(API) && /"\/canvas\/assets"/.test(API));
    ok("C4 mock 也有（演示模式不缺方法）", /listCanvasAssets: async \(\) => \[\]/.test(API));
    ok("C5 前端不按扩展名重判类型（避免第二个口径）", !/classifyExt|endsWith\("\.dxf"\)|\.png"\]$/.test(PAGE));
}

/* ══════ D 数据 owner 唯一 ══════ */
{
    ok("D1 根组件拉一次", /const \[assets, setAssets\] = useState<CanvasAssetGroup\[\]>\(\[\]\)/.test(ROOT) && /await getBackend\(\)\.listCanvasAssets\(\)/.test(ROOT));
    ok("D2 页面不再自己 fetch（受控视图）", !/getBackend\(\)\.listCanvasAssets/.test(PAGE) && /assets: CanvasAssetGroup\[\]/.test(PAGE));
    ok("D3 侧栏计数与页面内容同源", /local: assets\.reduce\(\(s, g\) => s \+ g\.files\.length, 0\)/.test(VIEW));
    ok("D4 没有残留的空回调 prop", !/onReload/.test(VIEW) && !/onReload/.test(PAGE));
}

/* ══════ E 两个入口都通 ══════ */
{
    ok("E1 侧栏项叫「资产库」（不是本地配置表）", /"资产库"/.test(SIDEBAR) && !/本地配置表/.test(SIDEBAR));
    ok("E2 侧栏 nav key 是 assets", /"all" \| "assets"/.test(SIDEBAR) && /active === "assets"/.test(VIEW));
    ok("E3 工具条按钮接上了（原来是空函数）", /onAssetLibrary=\{\(\) => onOpenAssetLibrary\?\.\(\)\}/.test(STAGE) && !/onAssetLibrary=\{\(\) => \{\}\}/.test(STAGE));
    ok("E4 入口一路传到根组件（四层都通，少一层就是死代码）",
        /* 根 → 壳 */
        /onOpenAssetLibrary=\{openAssetLibrary\}/.test(ROOT) &&
            /* 壳：声明 + 解构 + 下传 */
            /onOpenAssetLibrary\?: \(\) => void/.test(SHELL) &&
            /^\s{4}onOpenAssetLibrary,$/m.test(SHELL) &&
            /onOpenAssetLibrary=\{onOpenAssetLibrary\}/.test(SHELL) &&
            /* 舞台：声明 + 解构 + 交给工具条 */
            /onOpenAssetLibrary\?: \(\) => void/.test(STAGE) &&
            /^\s{4}onOpenAssetLibrary,$/m.test(STAGE) &&
            /* 工具条组件本身仍收 onAssetLibrary（没改它的契约） */
            /onAssetLibrary: \(\) => void/.test(TOOLS));
    ok("E5 从编辑器进资产库会刷新数据", /const openAssetLibrary = useCallback\(\(\) => \{[\s\S]{0,400}setNav\("assets"\)[\s\S]{0,200}refreshAssets\(\)/.test(ROOT));
}

/* ══════ F 页面内容 ══════ */
{
    ok("F1 标签只有看得懂的四类 + 材料配置表",
        /label: "全部"/.test(PAGE) && /label: "图片"/.test(PAGE) && /label: "DXF"/.test(PAGE) && /label: "文档"/.test(PAGE) && /label: "材料配置表"/.test(PAGE)
            && !/label: "视频"/.test(PAGE) && !/label: "提示词"/.test(PAGE) && !/label: "工作流"/.test(PAGE) && !/label: "音频"/.test(PAGE));
    ok("F2 材料配置表保留（2026-11-07 口径）", /tab === "materials" \? \(\s*\n\s*<MaterialConfigTable \/>/.test(PAGE));
    const idUses = (PAGE.match(/g\.canvasId/g) || []).length;
    ok("F3 文件夹标题显示画布名称，id 只当 key 不显示",
        /\{g\.canvasTitle\}/.test(PAGE) && idUses === 1 && /key=\{g\.canvasId\}/.test(PAGE),
        { canvasId出现次数: idUses });
    ok("F4 文件夹头显示文件数（人一眼知道这夹里有多少）", /\$\{g\.files\.length\} 个文件/.test(PAGE));
    ok("F5 缩略图进视口才取（防 2269 次请求）", /new IntersectionObserver/.test(PAGE) && /rootMargin/.test(PAGE));
    ok("F6 取字节走同一个入口（不另写一套）", /attachmentPreviewUrl\(file\.relPath/.test(PAGE));
    ok("F7 空文件夹不显示", /if \(!files\.length\) continue/.test(PAGE));
    ok("F8 DXF/文档用标的文件图标（Ka 原文）", /ASSET_ICONS\.FILE/.test(PAGE) && /M213\.66,82\.34l-56-56/.test(read("src/app/gallery/assetIcons.ts")));
    ok("F9 文件大小与时间是人读的格式", /function sizeText/.test(PAGE) && /function timeText/.test(PAGE));
    ok("F10 搜索能命中画布名或文件名", /g\.canvasTitle\.toLowerCase\(\)\.includes\(q\)[\s\S]{0,60}f\.name\.toLowerCase\(\)\.includes\(q\)/.test(PAGE));
}

console.log(`\n[资产库] 通过 ${pass} 条${fail ? `，失败 ${fail} 条` : ""}`);
if (fail) process.exit(1);
