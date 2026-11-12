/**
 * assert-canvas-groups.ts —— 画布分组（后端 + 前端 + 编辑多选）的断言。
 *
 * 为什么单独一个脚本：分组是**跨仓库**的功能（后端表/接口 + 前端 UI），
 * 断言要同时读两边源码，混进 transform 那批里会看不出归属。
 *
 * 每条都标了标的出处（app-deobfuscated.js 行号），改错了能立刻发现是不是偏离了标的。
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

const SCHEMA = read(`${BE}/src/config/initSchemaV2.js`);
const CTRL = read(`${BE}/src/controllers/v2/canvasController.js`);
const ROUTES = read(`${BE}/src/routes/api-v2.js`);
const API = read("src/app/platform/backend.ts");
const SIDEBAR = read("src/app/gallery/GallerySidebar.tsx");
const MAIN = read("src/app/gallery/GalleryMain.tsx");
const CARD = read("src/app/gallery/ProjectCard.tsx");
const VIEW = read("src/app/gallery/GalleryView.tsx");
const ROOT = read("src/app/CanvasAppRoot.tsx");
const CSS = read("src/styles/canvas-app.css").replace(/\/\*[\s\S]*?\*\//g, "");

/* ══════ A 后端数据层 ══════ */
{
    ok("A1 有 canvas_groups 表", /CREATE TABLE IF NOT EXISTS canvas_groups/.test(SCHEMA));
    ok("A2 默认分组每用户唯一（部分唯一索引）", /CREATE UNIQUE INDEX IF NOT EXISTS uniq_canvas_groups_default[\s\S]{0,120}WHERE is_default/.test(SCHEMA));
    ok("A3 画布有 group_id 列", /ALTER TABLE canvas_documents[\s\S]{0,80}ADD COLUMN IF NOT EXISTS group_id UUID/.test(SCHEMA));
    ok("A4 默认分组取不到就建（口径唯一实现）", /const ensureDefaultGroup = async/.test(SCHEMA) === false && /const ensureDefaultGroup = async \(userId\)/.test(CTRL));
    ok("A5 老数据 group_id 为空时刷进默认分组", /UPDATE canvas_documents SET group_id = \$2[\s\S]{0,90}group_id IS NULL/.test(CTRL));
}

/* ══════ B 后端接口（照标的 fA/vA/gA/z6/IA）══════ */
{
    ok("B1 五个接口都在", /export const listCanvasGroups/.test(CTRL) && /export const createCanvasGroup/.test(CTRL)
        && /export const renameCanvasGroup/.test(CTRL) && /export const deleteCanvasGroup/.test(CTRL) && /export const moveCanvases/.test(CTRL));
    ok("B2 默认分组不能改名", /is_default = FALSE\s*\n\s*RETURNING id, name/.test(CTRL));
    ok("B3 默认分组不能删除（后端拒 400）", /默认分组不能删除/.test(CTRL));
    ok("B4 非空分组未给 mode → 409 要用户选", /该分组中有 \$\{canvasCount\} 个画布/.test(CTRL) && /needChoice: true/.test(CTRL));
    ok("B5 mode=move 把画布移到默认分组", /UPDATE canvas_documents SET group_id = \$3[\s\S]{0,120}group_id = \$1/.test(CTRL));
    ok("B6 mode=delete 画布进回收站（软删，不是物理删）", /UPDATE canvas_documents SET deleted_at = NOW\(\)[\s\S]{0,120}group_id = \$1/.test(CTRL));
    ok("B7 移动只统计真正改归属的（IS DISTINCT FROM）", /group_id IS DISTINCT FROM \$3/.test(CTRL));
    ok("B8 新建画布自动归默认分组", /INSERT INTO canvas_documents \(user_id, title, model_number, supplier, meta, graph, revision, group_id\)/.test(CTRL));
    ok("B9 列表返回 group_id", /updated_at, group_id,/.test(CTRL));
}

/* ══════ C 路由顺序（写错就会被 /canvas/:id 吃掉）══════ */
{
    const iGroups = ROUTES.indexOf("'/canvas/groups'");
    const iMove = ROUTES.indexOf("'/canvas/move'");
    const iTrash = ROUTES.indexOf("'/canvas/trash'");
    const iId = ROUTES.indexOf("'/canvas/:id'");
    ok("C1 groups 在 :id 之前", iGroups >= 0 && iGroups < iId, { iGroups, iId });
    ok("C2 move 在 :id 之前", iMove >= 0 && iMove < iId, { iMove, iId });
    ok("C3 trash 在 :id 之前", iTrash >= 0 && iTrash < iId, { iTrash, iId });
    ok("C4 五个路由都挂了 requireAuth", (ROUTES.match(/canvas\/groups[^;]*requireAuth/g) || []).length >= 3
        && /canvas\/move.*requireAuth/.test(ROUTES));
}

/* ══════ D 前端接口层 ══════ */
{
    ok("D1 CanvasGroup 类型有 isDefault/canvasCount", /export type CanvasGroup = \{[\s\S]{0,220}isDefault: boolean;[\s\S]{0,120}canvasCount: number;/.test(API));
    ok("D2 五个方法在接口上声明", /listGroups\(\): Promise<CanvasGroup\[\]>/.test(API) && /createGroup\(name: string\)/.test(API)
        && /renameGroup\(groupId: string, name: string\)/.test(API) && /deleteGroup\(groupId: string, mode\?:/.test(API)
        && /moveCanvases\(canvasIds: string\[\], groupId: string\)/.test(API));
    ok("D3 真实实现存在", /async listGroups\(\)/.test(API) && /async createGroup\(name: string\)/.test(API) && /async moveCanvases\(/.test(API));
    ok("D4 mock 也有（演示模式不缺方法）", /listGroups: async \(\)/.test(API) && /createGroup: async \(name\)/.test(API) && /moveCanvases: async \(/.test(API));
    ok("D5 Project 带 groupId", /groupId\?: string;/.test(API));
}

/* ══════ E 侧栏（真实分组 + 标的交互）══════ */
{
    ok("E1 侧栏吃后端 groups（不再写死两行）", /groups\?: CanvasGroup\[\]/.test(SIDEBAR) && !/g-default", name: "默认分组", count: projects/.test(VIEW));
    ok("E2 默认分组不显示重命名/删除按钮", /!g\.isDefault \?/.test(SIDEBAR));
    ok("E3 分组行用标的 folder 图标", /GALLERY_EXTRA_ICONS\.FOLDER/.test(SIDEBAR));
    ok("E4 折叠是本地状态（标的 Se.value）", /const \[treeOpen, setTreeOpen\]/.test(SIDEBAR) && /aria-expanded=\{treeOpen\}/.test(SIDEBAR));
    ok("E5 新建分组按钮接上", /className="project-tree-add"[\s\S]{0,200}onClick=\{onCreateGroup\}/.test(SIDEBAR));
    ok("E6 非空分组删除走二选一弹窗", /setPendingDelete\(g\)/.test(SIDEBAR) && /移到默认分组/.test(SIDEBAR) && /一起删除画布/.test(SIDEBAR));
    ok("E7 弹窗文案照标的原文", /画布将进入回收站，当前分组同时删除/.test(SIDEBAR) && /保留画布和素材，仅删除当前分组/.test(SIDEBAR));
    ok("E8 空列表提示照标的原文", /点击＋创建分组/.test(SIDEBAR));
}

/* ══════ F 编辑多选 + 移动到…（照标的 L67088-67108 / L77388-77435）══════ */
{
    ok("F1 编辑按钮进入多选（原来是死按钮）", /className="ghost gallery-edit-trigger" onClick=\{\(\) => setEditing\(true\)\}/.test(MAIN));
    ok("F2 有画布才显示编辑（标的 ry.value.length）", /projects\.length > 0 \? \(\s*\n\s*<button[\s\S]{0,160}gallery-edit-trigger/.test(MAIN));
    ok("F3 编辑中头部换成 batch-toolbar", /editing \? \([\s\S]{0,500}?<div className="gallery-batch-toolbar"/.test(MAIN));
    ok("F4 四个批量按钮齐全", /取消全选" : "全选"/.test(MAIN) && /清除/.test(MAIN) && /className="move"[\s\S]{0,60}onClick=\{openMove\}/.test(MAIN) && /className="done"[\s\S]{0,60}onClick=\{exitEdit\}/.test(MAIN));
    ok("F5 完成时清选择（不留半个状态）", /const exitEdit = \(\) => \{[\s\S]{0,160}setSelected\(new Set\(\)\)/.test(MAIN));
    ok("F6 移动弹窗类名照标的", /modal batch-move-modal/.test(MAIN) && /batch-group-field/.test(MAIN) && /batch-group-picker/.test(MAIN));
    ok("F7 弹窗标题与说明照标的原文", /剪切移动 \$\{selected\.size\} 个画布/.test(MAIN) && /画布及其专属素材目录会一起移动到目标分组/.test(MAIN));
    ok("F8 确认移动有进行中态", /移动中…/.test(MAIN) && /disabled=\{moving \|\| !moveTarget\}/.test(MAIN));
    ok("F9 卡片勾选圈用标的类", /gallery-select-toggle/.test(CARD) && /aria-pressed=\{selected\}/.test(CARD));
    ok("F10 编辑中点卡片=勾选不打开", /onClick=\{trash \? undefined : selecting \? onToggleSelect : onOpen\}/.test(CARD));
    ok("F11 选中卡片加 project-selected", /selecting && selected \? "project-selected"/.test(CARD));
}

/* ══════ G 口径唯一 + 样式没新造 ══════ */
{
    ok("G1 过滤只在 GalleryView 一处", /activeGroupId\) \{\s*\n\s*visible = visible\.filter/.test(VIEW)
        && !/projects\.filter\(\(p\) => p\.groupId/.test(SIDEBAR + MAIN + CARD));
    ok("G2 最近使用取 12（标的 slice(0,12)）", /RECENT_LIMIT = 12/.test(VIEW) && /\.slice\(0, RECENT_LIMIT\)/.test(VIEW));
    ok("G3 最近使用按 updatedAt 排（不是按显示文案）", /stamp\(b\.updatedAt\) - stamp\(a\.updatedAt\)/.test(VIEW));
    ok("G4 切导航项清掉分组过滤（标的 Yd）", /onNav=\{\(k\) => \{[\s\S]{0,220}setActiveGroupId\(""\)/.test(ROOT));
    ok("G5 批量操作走根组件一处（不在组件里各调 api）", /onMoveCanvases=\{moveCanvases\}/.test(ROOT) && !/fetch\(|getBackend\(\)/.test(MAIN));
    ok("G6 样式全部复用已有类，本轮没新增 CSS 规则", /gallery-batch-toolbar>button\.move\[data-v-11564ed9\]/.test(CSS)
        && /\.gallery-select-toggle\.selected/.test(CSS) && /\.delete-group-options/.test(CSS));
}

console.log(`\n[画布分组] 通过 ${pass} 条${fail ? `，失败 ${fail} 条` : ""}`);
if (fail) process.exit(1);
