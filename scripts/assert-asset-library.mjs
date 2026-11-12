// scripts/assert-asset-library.ts
import { readFileSync, existsSync } from "node:fs";
var pass = 0;
var fail = 0;
var ok = (label, cond, extra) => {
  if (cond) {
    pass += 1;
    return;
  }
  fail += 1;
  console.log(`  \u2717 ${label}${extra !== void 0 ? `  ${JSON.stringify(extra)}` : ""}`);
};
var read = (p) => existsSync(p) ? readFileSync(p, "utf8") : "";
var BE = "D:/\u5E94\u7528\u76D8/CostPro-Backend-V2";
var KINDS = read(`${BE}/src/services/assetKinds.js`);
var CTRL = read(`${BE}/src/controllers/v2/canvasController.js`);
var ROUTES = read(`${BE}/src/routes/api-v2.js`);
var API = read("src/app/platform/backend.ts");
var ROOT = read("src/app/CanvasAppRoot.tsx");
var VIEW = read("src/app/gallery/GalleryView.tsx");
var PAGE = read("src/app/gallery/AssetLibraryPage.tsx");
var SIDEBAR = read("src/app/gallery/GallerySidebar.tsx");
var TOOLS = read("src/app/editor/CanvasTools.tsx");
var STAGE = read("src/app/editor/EditorStage.tsx");
var SHELL = read("src/app/editor/EditorShell.tsx");
{
  ok("A1 \u767D\u540D\u5355\u5355\u72EC\u6210\u6587\u4EF6\uFF08\u552F\u4E00\u5B9E\u73B0\uFF09", /IMAGE_EXTS|DXF_EXTS|DOCUMENT_EXTS/.test(KINDS));
  ok("A2 \u4E09\u7C7B\u90FD\u8BA4\uFF1A\u56FE\u7247 / DXF / \u6587\u6863", /return "image"/.test(KINDS) && /return "dxf"/.test(KINDS) && /return "document"/.test(KINDS));
  ok("A3 \u767D\u540D\u5355\u5916\u8FD4\u56DE null\uFF08= \u4E0D\u663E\u793A\uFF09", /return null;/.test(KINDS));
  ok(
    "A4 SQL \u7528 visibleAssetExts()\uFF0C\u6CA1\u786C\u7F16\u7801\u7B2C\u4E8C\u4EFD\u540D\u5355",
    /AND LOWER\(a\.ext\) = ANY\(\$2::text\[\]\)/.test(CTRL) && /visibleAssetExts\(\)/.test(CTRL) && !/'\.png','\.jpg'/.test(CTRL)
  );
  ok("A5 \u63A7\u5236\u5668\u91CC\u518D\u5224\u4E00\u6B21\u9632\u89C4\u5219\u6F02\u79FB", /if \(!kind\) continue/.test(CTRL));
}
{
  ok("B1 \u6309\u753B\u5E03 id \u5206\u7EC4\uFF08\u4E0D\u662F\u6309\u540D\u79F0\u5408\u5E76\uFF09", /GROUP BY d\.id, 2, d\.updated_at, a\.id/.test(CTRL) && /byCanvas/.test(CTRL));
  ok("B2 \u663E\u793A\u540D\u5B9E\u65F6\u53D6 canvas_documents.title", /COALESCE\(NULLIF\(TRIM\(d\.title\), ''\), '未命名画布'\) AS canvas_title/.test(CTRL));
  ok("B3 \u7A7A\u6807\u9898\u515C\u6210\u300C\u672A\u547D\u540D\u753B\u5E03\u300D\uFF0C\u4E0D\u663E\u793A\u7A7A\u767D", /'未命名画布'/.test(CTRL));
  ok("B4 \u56DE\u6536\u7AD9\u91CC\u7684\u753B\u5E03\u4E0D\u8FDB\u8D44\u4EA7\u5E93", /AND d\.deleted_at IS NULL/.test(CTRL));
  ok("B5 \u7EC4\u5185\u6309\u9644\u4EF6\u53BB\u91CD\uFF08GROUP BY \u5E26 a.id\uFF09", /GROUP BY d\.id, 2, d\.updated_at, a\.id/.test(CTRL));
  ok("B6 assets \u8DEF\u7531\u5728 /canvas/:id \u4E4B\u524D", ROUTES.indexOf("'/canvas/assets'") >= 0 && ROUTES.indexOf("'/canvas/assets'") < ROUTES.indexOf("'/canvas/:id'"));
}
{
  ok("C1 \u7C7B\u578B\u5F62\u72B6\uFF1AcanvasId \u53EA\u4F5C key\uFF0CcanvasTitle \u7ED9\u4EBA\u770B", /canvasId: string;[\s\S]{0,120}canvasTitle: string;/.test(API));
  ok("C2 \u6587\u4EF6\u5E26 kind\uFF08\u540E\u7AEF\u5224\u7684\uFF0C\u524D\u7AEF\u4E0D\u91CD\u5224\uFF09", /kind: "image" \| "dxf" \| "document";/.test(API));
  ok("C3 \u771F\u5B9E\u5B9E\u73B0\u5B58\u5728", /async listCanvasAssets\(\)/.test(API) && /"\/canvas\/assets"/.test(API));
  ok("C4 mock \u4E5F\u6709\uFF08\u6F14\u793A\u6A21\u5F0F\u4E0D\u7F3A\u65B9\u6CD5\uFF09", /listCanvasAssets: async \(\) => \[\]/.test(API));
  ok("C5 \u524D\u7AEF\u4E0D\u6309\u6269\u5C55\u540D\u91CD\u5224\u7C7B\u578B\uFF08\u907F\u514D\u7B2C\u4E8C\u4E2A\u53E3\u5F84\uFF09", !/classifyExt|endsWith\("\.dxf"\)|\.png"\]$/.test(PAGE));
}
{
  ok("D1 \u6839\u7EC4\u4EF6\u62C9\u4E00\u6B21", /const \[assets, setAssets\] = useState<CanvasAssetGroup\[\]>\(\[\]\)/.test(ROOT) && /await getBackend\(\)\.listCanvasAssets\(\)/.test(ROOT));
  ok("D2 \u9875\u9762\u4E0D\u518D\u81EA\u5DF1 fetch\uFF08\u53D7\u63A7\u89C6\u56FE\uFF09", !/getBackend\(\)\.listCanvasAssets/.test(PAGE) && /assets: CanvasAssetGroup\[\]/.test(PAGE));
  ok("D3 \u4FA7\u680F\u8BA1\u6570\u4E0E\u9875\u9762\u5185\u5BB9\u540C\u6E90", /local: assets\.reduce\(\(s, g\) => s \+ g\.files\.length, 0\)/.test(VIEW));
  ok("D4 \u6CA1\u6709\u6B8B\u7559\u7684\u7A7A\u56DE\u8C03 prop", !/onReload/.test(VIEW) && !/onReload/.test(PAGE));
}
{
  ok("E1 \u4FA7\u680F\u9879\u53EB\u300C\u8D44\u4EA7\u5E93\u300D\uFF08\u4E0D\u662F\u672C\u5730\u914D\u7F6E\u8868\uFF09", /"资产库"/.test(SIDEBAR) && !/本地配置表/.test(SIDEBAR));
  ok("E2 \u4FA7\u680F nav key \u662F assets", /"all" \| "assets"/.test(SIDEBAR) && /active === "assets"/.test(VIEW));
  ok("E3 \u5DE5\u5177\u6761\u6309\u94AE\u63A5\u4E0A\u4E86\uFF08\u539F\u6765\u662F\u7A7A\u51FD\u6570\uFF09", /onAssetLibrary=\{\(\) => onOpenAssetLibrary\?\.\(\)\}/.test(STAGE) && !/onAssetLibrary=\{\(\) => \{\}\}/.test(STAGE));
  ok(
    "E4 \u5165\u53E3\u4E00\u8DEF\u4F20\u5230\u6839\u7EC4\u4EF6\uFF08\u56DB\u5C42\u90FD\u901A\uFF0C\u5C11\u4E00\u5C42\u5C31\u662F\u6B7B\u4EE3\u7801\uFF09",
    /* 根 → 壳 */
    /onOpenAssetLibrary=\{openAssetLibrary\}/.test(ROOT) && /* 壳：声明 + 解构 + 下传 */
    /onOpenAssetLibrary\?: \(\) => void/.test(SHELL) && /^\s{4}onOpenAssetLibrary,$/m.test(SHELL) && /onOpenAssetLibrary=\{onOpenAssetLibrary\}/.test(SHELL) && /* 舞台：声明 + 解构 + 交给工具条 */
    /onOpenAssetLibrary\?: \(\) => void/.test(STAGE) && /^\s{4}onOpenAssetLibrary,$/m.test(STAGE) && /* 工具条组件本身仍收 onAssetLibrary（没改它的契约） */
    /onAssetLibrary: \(\) => void/.test(TOOLS)
  );
  ok("E5 \u4ECE\u7F16\u8F91\u5668\u8FDB\u8D44\u4EA7\u5E93\u4F1A\u5237\u65B0\u6570\u636E", /const openAssetLibrary = useCallback\(\(\) => \{[\s\S]{0,400}setNav\("assets"\)[\s\S]{0,200}refreshAssets\(\)/.test(ROOT));
}
{
  ok(
    "F1 \u6807\u7B7E\u53EA\u6709\u770B\u5F97\u61C2\u7684\u56DB\u7C7B + \u6750\u6599\u914D\u7F6E\u8868",
    /label: "全部"/.test(PAGE) && /label: "图片"/.test(PAGE) && /label: "DXF"/.test(PAGE) && /label: "文档"/.test(PAGE) && /label: "材料配置表"/.test(PAGE) && !/label: "视频"/.test(PAGE) && !/label: "提示词"/.test(PAGE) && !/label: "工作流"/.test(PAGE) && !/label: "音频"/.test(PAGE)
  );
  ok("F2 \u6750\u6599\u914D\u7F6E\u8868\u4FDD\u7559\uFF082026-11-07 \u53E3\u5F84\uFF09", /tab === "materials" \? \(\s*\n\s*<MaterialConfigTable \/>/.test(PAGE));
  const idUses = (PAGE.match(/g\.canvasId/g) || []).length;
  ok(
    "F3 \u6587\u4EF6\u5939\u6807\u9898\u663E\u793A\u753B\u5E03\u540D\u79F0\uFF0Cid \u53EA\u5F53 key \u4E0D\u663E\u793A",
    /\{g\.canvasTitle\}/.test(PAGE) && idUses === 1 && /key=\{g\.canvasId\}/.test(PAGE),
    { canvasId\u51FA\u73B0\u6B21\u6570: idUses }
  );
  ok("F4 \u6587\u4EF6\u5939\u5934\u663E\u793A\u6587\u4EF6\u6570\uFF08\u4EBA\u4E00\u773C\u77E5\u9053\u8FD9\u5939\u91CC\u6709\u591A\u5C11\uFF09", /\$\{g\.files\.length\} 个文件/.test(PAGE));
  ok("F5 \u7F29\u7565\u56FE\u8FDB\u89C6\u53E3\u624D\u53D6\uFF08\u9632 2269 \u6B21\u8BF7\u6C42\uFF09", /new IntersectionObserver/.test(PAGE) && /rootMargin/.test(PAGE));
  ok("F6 \u53D6\u5B57\u8282\u8D70\u540C\u4E00\u4E2A\u5165\u53E3\uFF08\u4E0D\u53E6\u5199\u4E00\u5957\uFF09", /attachmentPreviewUrl\(file\.relPath/.test(PAGE));
  ok("F7 \u7A7A\u6587\u4EF6\u5939\u4E0D\u663E\u793A", /if \(!files\.length\) continue/.test(PAGE));
  ok("F8 DXF/\u6587\u6863\u7528\u6807\u7684\u6587\u4EF6\u56FE\u6807\uFF08Ka \u539F\u6587\uFF09", /ASSET_ICONS\.FILE/.test(PAGE) && /M213\.66,82\.34l-56-56/.test(read("src/app/gallery/assetIcons.ts")));
  ok("F9 \u6587\u4EF6\u5927\u5C0F\u4E0E\u65F6\u95F4\u662F\u4EBA\u8BFB\u7684\u683C\u5F0F", /function sizeText/.test(PAGE) && /function timeText/.test(PAGE));
  ok("F10 \u641C\u7D22\u80FD\u547D\u4E2D\u753B\u5E03\u540D\u6216\u6587\u4EF6\u540D", /g\.canvasTitle\.toLowerCase\(\)\.includes\(q\)[\s\S]{0,60}f\.name\.toLowerCase\(\)\.includes\(q\)/.test(PAGE));
}
console.log(`
[\u8D44\u4EA7\u5E93] \u901A\u8FC7 ${pass} \u6761${fail ? `\uFF0C\u5931\u8D25 ${fail} \u6761` : ""}`);
if (fail) process.exit(1);
