// scripts/assert-canvas-groups.ts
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
var SCHEMA = read(`${BE}/src/config/initSchemaV2.js`);
var CTRL = read(`${BE}/src/controllers/v2/canvasController.js`);
var ROUTES = read(`${BE}/src/routes/api-v2.js`);
var API = read("src/app/platform/backend.ts");
var SIDEBAR = read("src/app/gallery/GallerySidebar.tsx");
var MAIN = read("src/app/gallery/GalleryMain.tsx");
var CARD = read("src/app/gallery/ProjectCard.tsx");
var VIEW = read("src/app/gallery/GalleryView.tsx");
var ROOT = read("src/app/CanvasAppRoot.tsx");
var CSS = read("src/styles/canvas-app.css").replace(/\/\*[\s\S]*?\*\//g, "");
{
  ok("A1 \u6709 canvas_groups \u8868", /CREATE TABLE IF NOT EXISTS canvas_groups/.test(SCHEMA));
  ok("A2 \u9ED8\u8BA4\u5206\u7EC4\u6BCF\u7528\u6237\u552F\u4E00\uFF08\u90E8\u5206\u552F\u4E00\u7D22\u5F15\uFF09", /CREATE UNIQUE INDEX IF NOT EXISTS uniq_canvas_groups_default[\s\S]{0,120}WHERE is_default/.test(SCHEMA));
  ok("A3 \u753B\u5E03\u6709 group_id \u5217", /ALTER TABLE canvas_documents[\s\S]{0,80}ADD COLUMN IF NOT EXISTS group_id UUID/.test(SCHEMA));
  ok("A4 \u9ED8\u8BA4\u5206\u7EC4\u53D6\u4E0D\u5230\u5C31\u5EFA\uFF08\u53E3\u5F84\u552F\u4E00\u5B9E\u73B0\uFF09", /const ensureDefaultGroup = async/.test(SCHEMA) === false && /const ensureDefaultGroup = async \(userId\)/.test(CTRL));
  ok("A5 \u8001\u6570\u636E group_id \u4E3A\u7A7A\u65F6\u5237\u8FDB\u9ED8\u8BA4\u5206\u7EC4", /UPDATE canvas_documents SET group_id = \$2[\s\S]{0,90}group_id IS NULL/.test(CTRL));
}
{
  ok("B1 \u4E94\u4E2A\u63A5\u53E3\u90FD\u5728", /export const listCanvasGroups/.test(CTRL) && /export const createCanvasGroup/.test(CTRL) && /export const renameCanvasGroup/.test(CTRL) && /export const deleteCanvasGroup/.test(CTRL) && /export const moveCanvases/.test(CTRL));
  ok("B2 \u9ED8\u8BA4\u5206\u7EC4\u4E0D\u80FD\u6539\u540D", /is_default = FALSE\s*\n\s*RETURNING id, name/.test(CTRL));
  ok("B3 \u9ED8\u8BA4\u5206\u7EC4\u4E0D\u80FD\u5220\u9664\uFF08\u540E\u7AEF\u62D2 400\uFF09", /默认分组不能删除/.test(CTRL));
  ok("B4 \u975E\u7A7A\u5206\u7EC4\u672A\u7ED9 mode \u2192 409 \u8981\u7528\u6237\u9009", /该分组中有 \$\{canvasCount\} 个画布/.test(CTRL) && /needChoice: true/.test(CTRL));
  ok("B5 mode=move \u628A\u753B\u5E03\u79FB\u5230\u9ED8\u8BA4\u5206\u7EC4", /UPDATE canvas_documents SET group_id = \$3[\s\S]{0,120}group_id = \$1/.test(CTRL));
  ok("B6 mode=delete \u753B\u5E03\u8FDB\u56DE\u6536\u7AD9\uFF08\u8F6F\u5220\uFF0C\u4E0D\u662F\u7269\u7406\u5220\uFF09", /UPDATE canvas_documents SET deleted_at = NOW\(\)[\s\S]{0,120}group_id = \$1/.test(CTRL));
  ok("B7 \u79FB\u52A8\u53EA\u7EDF\u8BA1\u771F\u6B63\u6539\u5F52\u5C5E\u7684\uFF08IS DISTINCT FROM\uFF09", /group_id IS DISTINCT FROM \$3/.test(CTRL));
  ok("B8 \u65B0\u5EFA\u753B\u5E03\u81EA\u52A8\u5F52\u9ED8\u8BA4\u5206\u7EC4", /INSERT INTO canvas_documents \(user_id, title, model_number, supplier, meta, graph, revision, group_id\)/.test(CTRL));
  ok("B9 \u5217\u8868\u8FD4\u56DE group_id", /updated_at, group_id,/.test(CTRL));
}
{
  const iGroups = ROUTES.indexOf("'/canvas/groups'");
  const iMove = ROUTES.indexOf("'/canvas/move'");
  const iTrash = ROUTES.indexOf("'/canvas/trash'");
  const iId = ROUTES.indexOf("'/canvas/:id'");
  ok("C1 groups \u5728 :id \u4E4B\u524D", iGroups >= 0 && iGroups < iId, { iGroups, iId });
  ok("C2 move \u5728 :id \u4E4B\u524D", iMove >= 0 && iMove < iId, { iMove, iId });
  ok("C3 trash \u5728 :id \u4E4B\u524D", iTrash >= 0 && iTrash < iId, { iTrash, iId });
  ok("C4 \u4E94\u4E2A\u8DEF\u7531\u90FD\u6302\u4E86 requireAuth", (ROUTES.match(/canvas\/groups[^;]*requireAuth/g) || []).length >= 3 && /canvas\/move.*requireAuth/.test(ROUTES));
}
{
  ok("D1 CanvasGroup \u7C7B\u578B\u6709 isDefault/canvasCount", /export type CanvasGroup = \{[\s\S]{0,220}isDefault: boolean;[\s\S]{0,120}canvasCount: number;/.test(API));
  ok("D2 \u4E94\u4E2A\u65B9\u6CD5\u5728\u63A5\u53E3\u4E0A\u58F0\u660E", /listGroups\(\): Promise<CanvasGroup\[\]>/.test(API) && /createGroup\(name: string\)/.test(API) && /renameGroup\(groupId: string, name: string\)/.test(API) && /deleteGroup\(groupId: string, mode\?:/.test(API) && /moveCanvases\(canvasIds: string\[\], groupId: string\)/.test(API));
  ok("D3 \u771F\u5B9E\u5B9E\u73B0\u5B58\u5728", /async listGroups\(\)/.test(API) && /async createGroup\(name: string\)/.test(API) && /async moveCanvases\(/.test(API));
  ok("D4 mock \u4E5F\u6709\uFF08\u6F14\u793A\u6A21\u5F0F\u4E0D\u7F3A\u65B9\u6CD5\uFF09", /listGroups: async \(\)/.test(API) && /createGroup: async \(name\)/.test(API) && /moveCanvases: async \(/.test(API));
  ok("D5 Project \u5E26 groupId", /groupId\?: string;/.test(API));
}
{
  ok("E1 \u4FA7\u680F\u5403\u540E\u7AEF groups\uFF08\u4E0D\u518D\u5199\u6B7B\u4E24\u884C\uFF09", /groups\?: CanvasGroup\[\]/.test(SIDEBAR) && !/g-default", name: "默认分组", count: projects/.test(VIEW));
  ok("E2 \u9ED8\u8BA4\u5206\u7EC4\u4E0D\u663E\u793A\u91CD\u547D\u540D/\u5220\u9664\u6309\u94AE", /!g\.isDefault \?/.test(SIDEBAR));
  ok("E3 \u5206\u7EC4\u884C\u7528\u6807\u7684 folder \u56FE\u6807", /GALLERY_EXTRA_ICONS\.FOLDER/.test(SIDEBAR));
  ok("E4 \u6298\u53E0\u662F\u672C\u5730\u72B6\u6001\uFF08\u6807\u7684 Se.value\uFF09", /const \[treeOpen, setTreeOpen\]/.test(SIDEBAR) && /aria-expanded=\{treeOpen\}/.test(SIDEBAR));
  ok("E5 \u65B0\u5EFA\u5206\u7EC4\u6309\u94AE\u63A5\u4E0A", /className="project-tree-add"[\s\S]{0,200}onClick=\{onCreateGroup\}/.test(SIDEBAR));
  ok("E6 \u975E\u7A7A\u5206\u7EC4\u5220\u9664\u8D70\u4E8C\u9009\u4E00\u5F39\u7A97", /setPendingDelete\(g\)/.test(SIDEBAR) && /移到默认分组/.test(SIDEBAR) && /一起删除画布/.test(SIDEBAR));
  ok("E7 \u5F39\u7A97\u6587\u6848\u7167\u6807\u7684\u539F\u6587", /画布将进入回收站，当前分组同时删除/.test(SIDEBAR) && /保留画布和素材，仅删除当前分组/.test(SIDEBAR));
  ok("E8 \u7A7A\u5217\u8868\u63D0\u793A\u7167\u6807\u7684\u539F\u6587", /点击＋创建分组/.test(SIDEBAR));
}
{
  ok("F1 \u7F16\u8F91\u6309\u94AE\u8FDB\u5165\u591A\u9009\uFF08\u539F\u6765\u662F\u6B7B\u6309\u94AE\uFF09", /className="ghost gallery-edit-trigger" onClick=\{\(\) => setEditing\(true\)\}/.test(MAIN));
  ok("F2 \u6709\u753B\u5E03\u624D\u663E\u793A\u7F16\u8F91\uFF08\u6807\u7684 ry.value.length\uFF09", /projects\.length > 0 \? \(\s*\n\s*<button[\s\S]{0,160}gallery-edit-trigger/.test(MAIN));
  ok("F3 \u7F16\u8F91\u4E2D\u5934\u90E8\u6362\u6210 batch-toolbar", /editing \? \([\s\S]{0,500}?<div className="gallery-batch-toolbar"/.test(MAIN));
  ok("F4 \u56DB\u4E2A\u6279\u91CF\u6309\u94AE\u9F50\u5168", /取消全选" : "全选"/.test(MAIN) && /清除/.test(MAIN) && /className="move"[\s\S]{0,60}onClick=\{openMove\}/.test(MAIN) && /className="done"[\s\S]{0,60}onClick=\{exitEdit\}/.test(MAIN));
  ok("F5 \u5B8C\u6210\u65F6\u6E05\u9009\u62E9\uFF08\u4E0D\u7559\u534A\u4E2A\u72B6\u6001\uFF09", /const exitEdit = \(\) => \{[\s\S]{0,160}setSelected\(new Set\(\)\)/.test(MAIN));
  ok("F6 \u79FB\u52A8\u5F39\u7A97\u7C7B\u540D\u7167\u6807\u7684", /modal batch-move-modal/.test(MAIN) && /batch-group-field/.test(MAIN) && /batch-group-picker/.test(MAIN));
  ok("F7 \u5F39\u7A97\u6807\u9898\u4E0E\u8BF4\u660E\u7167\u6807\u7684\u539F\u6587", /剪切移动 \$\{selected\.size\} 个画布/.test(MAIN) && /画布及其专属素材目录会一起移动到目标分组/.test(MAIN));
  ok("F8 \u786E\u8BA4\u79FB\u52A8\u6709\u8FDB\u884C\u4E2D\u6001", /移动中…/.test(MAIN) && /disabled=\{moving \|\| !moveTarget\}/.test(MAIN));
  ok("F9 \u5361\u7247\u52FE\u9009\u5708\u7528\u6807\u7684\u7C7B", /gallery-select-toggle/.test(CARD) && /aria-pressed=\{selected\}/.test(CARD));
  ok("F10 \u7F16\u8F91\u4E2D\u70B9\u5361\u7247=\u52FE\u9009\u4E0D\u6253\u5F00", /onClick=\{trash \? undefined : selecting \? onToggleSelect : onOpen\}/.test(CARD));
  ok("F11 \u9009\u4E2D\u5361\u7247\u52A0 project-selected", /selecting && selected \? "project-selected"/.test(CARD));
}
{
  ok("G1 \u8FC7\u6EE4\u53EA\u5728 GalleryView \u4E00\u5904", /activeGroupId\) \{\s*\n\s*visible = visible\.filter/.test(VIEW) && !/projects\.filter\(\(p\) => p\.groupId/.test(SIDEBAR + MAIN + CARD));
  ok("G2 \u6700\u8FD1\u4F7F\u7528\u53D6 12\uFF08\u6807\u7684 slice(0,12)\uFF09", /RECENT_LIMIT = 12/.test(VIEW) && /\.slice\(0, RECENT_LIMIT\)/.test(VIEW));
  ok("G3 \u6700\u8FD1\u4F7F\u7528\u6309 updatedAt \u6392\uFF08\u4E0D\u662F\u6309\u663E\u793A\u6587\u6848\uFF09", /stamp\(b\.updatedAt\) - stamp\(a\.updatedAt\)/.test(VIEW));
  ok("G4 \u5207\u5BFC\u822A\u9879\u6E05\u6389\u5206\u7EC4\u8FC7\u6EE4\uFF08\u6807\u7684 Yd\uFF09", /onNav=\{\(k\) => \{[\s\S]{0,220}setActiveGroupId\(""\)/.test(ROOT));
  ok("G5 \u6279\u91CF\u64CD\u4F5C\u8D70\u6839\u7EC4\u4EF6\u4E00\u5904\uFF08\u4E0D\u5728\u7EC4\u4EF6\u91CC\u5404\u8C03 api\uFF09", /onMoveCanvases=\{moveCanvases\}/.test(ROOT) && !/fetch\(|getBackend\(\)/.test(MAIN));
  ok("G6 \u6837\u5F0F\u5168\u90E8\u590D\u7528\u5DF2\u6709\u7C7B\uFF0C\u672C\u8F6E\u6CA1\u65B0\u589E CSS \u89C4\u5219", /gallery-batch-toolbar>button\.move\[data-v-11564ed9\]/.test(CSS) && /\.gallery-select-toggle\.selected/.test(CSS) && /\.delete-group-options/.test(CSS));
}
console.log(`
[\u753B\u5E03\u5206\u7EC4] \u901A\u8FC7 ${pass} \u6761${fail ? `\uFF0C\u5931\u8D25 ${fail} \u6761` : ""}`);
if (fail) process.exit(1);
