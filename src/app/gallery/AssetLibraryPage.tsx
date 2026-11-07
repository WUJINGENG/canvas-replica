/**
 * 资产库页面（静态版）—— 对应标的 `CanvasAssetLibraryWorkspace`（`Yw`）。
 *
 * 【源码依据】反编译 app-deobfuscated.js
 *   组件定义   L15482  const yW = Do({ __name: "CanvasAssetLibraryWorkspace" ... })
 *   模板根     L16544  div「project-layout」> main「project-main」
 *   顶栏       L16545–16685  div「project-commandbar」
 *                button.icon-button.project-back（← 返回）
 *                div.project-identity > h1(项目名) + span(共享项目 · N 项资产)
 *                div.browser-controls
 *                  button「生成资产」（plus）
 *                  label.search-box > input placeholder="搜索名称、提示词…"
 *                  button.primary「上传素材」（upload）
 *                  button「新建」（plus）
 *                  button「⋯」（more）
 *   分类标签   L16686–16704  nav「asset-type-tabs asset-category-tabs」
 *                7 项（L16000-16029 的 An 数组）：全部/图片/视频/提示词/工作流/关联图片/音频
 *                每项 = 图标 + span(名称) + small(计数)
 *   工具栏     L16705–16794  div「workspace-toolbar category-toolbar」
 *                nav（全部分类）
 *                div.collection-heading（N 项资产 + 管理分类）
 *                div.browser-controls（排序 select + density-toggle + select-all）
 *   卡片区     L16916–17053   div.asset-items[.compact] > article.asset-item
 *                label.select-item（checkbox + 「系统」）
 *                button.item-preview > div（PROMPT + pre 正文 + prompt-preview-lines 渐隐）
 *                footer > b(标题) + small(类型图标 + 类型名) + button「编辑」
 *
 * 【卡片数据】先用用户截图里的两条（系统 · 图片提示词反推 / 系统 · 生成提示词润色），
 *   正文就是截图原文。真实数据将来自 /canvas/asset-libraries（本轮不接）。
 *
 * 【本轮范围】只做静态外观：分类标签可切换、密度可切换，其余按钮点击无功能。
 */
import { useState } from "react";
import { V } from "@/shared/scopes";
import { ASSET_ICONS } from "./assetIcons";
import { MaterialConfigTable } from "./MaterialConfigTable";

/** 分类标签（源码 L16000-16029 的 An 数组原文） */
const TABS: { key: string; label: string; icon: string; count: number }[] = [
    { key: "all", label: "全部", icon: ASSET_ICONS.GRID, count: 2 },
    { key: "image", label: "图片", icon: ASSET_ICONS.IMAGE, count: 0 },
    { key: "video", label: "视频", icon: ASSET_ICONS.VIDEO, count: 0 },
    { key: "prompt", label: "提示词", icon: ASSET_ICONS.PROMPT, count: 2 },
    { key: "workflow", label: "工作流", icon: ASSET_ICONS.WORKFLOW, count: 0 },
    { key: "related", label: "关联图片", icon: ASSET_ICONS.RELATED, count: 0 },
    { key: "audio", label: "音频", icon: ASSET_ICONS.AUDIO, count: 0 },
    // 材料配置表（用户 2026-11-07：「后端都有表的，不用重复建表，前端表就这个页面改造」）
    // 图标用 GRID（网格=表格；标的图标词汇里没有专门的表类图标）
    { key: "materials", label: "材料配置表", icon: ASSET_ICONS.GRID, count: -1 },
];

/** 演示资产（正文取自用户截图原文） */
const DEMO_ITEMS = [
    {
        id: "demo-prompt-1",
        title: "系统 · 图片提示词反推",
        kind: "提示词",
        prompt:
            "你是专业的视觉提示词反推专家。请仔细分析输入图片的主体、人物或物体特征、环境、构图、镜头、光线、色彩、材质、风格、氛围与关键细节，整理为可直接用于图像生成或图像编辑模型的高质量中文提示词。忠实描述可见内容，不虚构品牌、文字或现实世界中不存在的信息；若提供了图片，必须逐项核对后输出。",
    },
    {
        id: "demo-prompt-2",
        title: "系统 · 生成提示词润色",
        kind: "提示词",
        prompt:
            "你是专业的生成式媒体提示词导演。请在不改变用户核心意图的前提下，把简短需求扩写为信息丰富、结构清晰、可直接执行的中文提示词，补足主体特征、动作、场景、构图、镜头、光线、色彩、材质、风格、氛围和必要约束；若提供了图片，必须逐项核对后输出。",
    },
];

export function AssetLibraryPage() {
    const [tab, setTab] = useState("all");
    const [density, setDensity] = useState(false);

    const visible = tab === "all" ? DEMO_ITEMS : tab === "prompt" ? DEMO_ITEMS : [];

    return (
        <div className="project-layout" {...V}>
            <main className="project-main" {...V}>
                {/* 顶栏 */}
                <div className="project-commandbar" {...V}>
                    <button type="button" className="icon-button project-back" aria-label="← 资产项目" title="返回资产项目" {...V}>
                        <span className="library-icon" dangerouslySetInnerHTML={{ __html: ASSET_ICONS.BACK }} {...V} />
                    </button>
                    <div className="project-identity" {...V}>
                        <h1 {...V}>我的资产库</h1>
                        <span {...V}>
                            <span className="library-icon" dangerouslySetInnerHTML={{ __html: ASSET_ICONS.SHARE }} {...V} />
                            共享项目<i {...V} />
                            {`${DEMO_ITEMS.length} 项资产`}
                        </span>
                    </div>
                    <div className="browser-controls" {...V}>
                        <button type="button" {...V}>
                            <span className="library-icon" dangerouslySetInnerHTML={{ __html: ASSET_ICONS.PLUS }} {...V} />
                            生成资产
                        </button>
                        <label className="search-box" {...V}>
                            <span className="library-icon" dangerouslySetInnerHTML={{ __html: ASSET_ICONS.SEARCH }} {...V} />
                            <input type="search" aria-label="搜索项目资产" placeholder="搜索名称、提示词…" {...V} />
                        </label>
                        <button type="button" className="primary" aria-label="批量上传" {...V}>
                            <span className="library-icon" dangerouslySetInnerHTML={{ __html: ASSET_ICONS.UPLOAD }} {...V} />
                            上传素材
                        </button>
                        {/* 源码 L16609：details.action-menu.create-asset-menu > summary + div.menu-surface */}
                        <details className="action-menu create-asset-menu" {...V}>
                            <summary aria-label="新建资产" {...V}>
                                <span className="library-icon" dangerouslySetInnerHTML={{ __html: ASSET_ICONS.PLUS }} {...V} />
                                <span {...V}>新建</span>
                            </summary>
                            <div className="menu-surface" {...V}>
                                <button type="button" {...V}>
                                    <span className="library-icon" dangerouslySetInnerHTML={{ __html: ASSET_ICONS.PROMPT }} {...V} />
                                    ＋ 提示词
                                </button>
                                <button type="button" {...V}>
                                    <span className="library-icon" dangerouslySetInnerHTML={{ __html: ASSET_ICONS.WORKFLOW }} {...V} />
                                    ＋ 工作流
                                </button>
                            </div>
                        </details>
                        {/* 源码 L16637：details.action-menu > summary + div.menu-surface（导入分享包/导出项目/重命名） */}
                        <details className="action-menu" {...V}>
                            <summary aria-label="项目更多操作" {...V}>
                                <span className="library-icon" dangerouslySetInnerHTML={{ __html: ASSET_ICONS.MORE }} {...V} />
                            </summary>
                            <div className="menu-surface" {...V}>
                                <button type="button" {...V}>
                                    <span className="library-icon" dangerouslySetInnerHTML={{ __html: ASSET_ICONS.UPLOAD }} {...V} />
                                    导入分享包
                                </button>
                                <button type="button" {...V}>
                                    <span className="library-icon" dangerouslySetInnerHTML={{ __html: ASSET_ICONS.SORT }} {...V} />
                                    导出项目
                                </button>
                                <button type="button" {...V}>
                                    <span className="library-icon" dangerouslySetInnerHTML={{ __html: ASSET_ICONS.EDIT }} {...V} />
                                    重命名
                                </button>
                            </div>
                        </details>
                    </div>
                </div>

                {/* 分类标签 */}
                <nav className="asset-type-tabs asset-category-tabs" aria-label="素材分类" {...V}>
                    {TABS.map((t) => (
                        <button
                            key={t.key}
                            type="button"
                            className={tab === t.key ? "on" : ""}
                            aria-pressed={tab === t.key}
                            aria-label={t.label}
                            onClick={() => setTab(t.key)}
                            {...V}
                        >
                            <span className="library-icon" dangerouslySetInnerHTML={{ __html: t.icon }} {...V} />
                            <span {...V}>{t.label}</span>
                            {/* count 为 -1 = 数量要现取（材料表由后端决定），标签上不猜数 */}
                            {t.count >= 0 ? <small {...V}>{t.count}</small> : null}
                        </button>
                    ))}
                </nav>

                {/* 工具栏 */}
                <div className="workspace-toolbar category-toolbar" {...V}>
                    <nav {...V}>
                        <button type="button" className="on" aria-pressed="true" {...V}>
                            全部分类
                        </button>
                    </nav>
                    <div className="collection-heading" {...V}>
                        <span {...V}>{`${visible.length} 项资产`}</span>
                        <button type="button" className="group-settings" aria-label="管理分类" title="新建、重命名或删除分类" {...V}>
                            <span className="library-icon" dangerouslySetInnerHTML={{ __html: ASSET_ICONS.EDIT }} {...V} />
                            管理分类
                        </button>
                    </div>
                    <div className="browser-controls" {...V}>
                        <label {...V}>
                            <span className="library-icon" dangerouslySetInnerHTML={{ __html: ASSET_ICONS.SORT }} {...V} />
                            <select aria-label="资产排序" defaultValue="recent" {...V}>
                                <option value="recent">最近更新</option>
                                <option value="oldest">最早更新</option>
                                <option value="name">名称排序</option>
                            </select>
                        </label>
                        <button
                            type="button"
                            className="density-toggle"
                            aria-pressed={density}
                            aria-label="切换紧凑布局"
                            title="切换紧凑布局"
                            onClick={() => setDensity((v) => !v)}
                            {...V}
                        >
                            <span className="library-icon" dangerouslySetInnerHTML={{ __html: ASSET_ICONS.GRID }} {...V} />
                            <span {...V}>{density ? "紧凑" : "舒适"}</span>
                        </button>
                        <button type="button" className="select-all" aria-label="全选 / 取消全选" {...V}>
                            <span className="library-icon" dangerouslySetInnerHTML={{ __html: ASSET_ICONS.CHECK }} {...V} />
                            选择
                        </button>
                    </div>
                </div>

                {/* 卡片区 / 材料配置表（切到该标签时整块换成表格，用户口径：不另建表，就这页改造） */}
                {tab === "materials" ? (
                    <MaterialConfigTable />
                ) : (
                <div className={density ? "asset-items compact" : "asset-items"} {...V}>
                    {visible.map((item) => (
                        <article className="asset-item prompt-item" key={item.id} {...V}>
                            <label className="select-item protected" {...V}>
                                <input type="checkbox" aria-label={`选择 ${item.title}`} disabled {...V} />
                                <span {...V}>系统</span>
                            </label>
                            <button type="button" className="item-preview" aria-label={`预览 ${item.title}`} {...V}>
                                <div {...V}>
                                    <span {...V}>
                                        <span className="library-icon" dangerouslySetInnerHTML={{ __html: ASSET_ICONS.PROMPT }} {...V} />
                                        PROMPT
                                    </span>
                                    <pre {...V}>{item.prompt}</pre>
                                    <span className="prompt-preview-lines" {...V} />
                                </div>
                            </button>
                            <footer {...V}>
                                <b title={item.title} {...V}>
                                    {item.title}
                                </b>
                                <small {...V}>
                                    <span className="library-icon" dangerouslySetInnerHTML={{ __html: ASSET_ICONS.PROMPT }} {...V} />
                                    {item.kind}
                                </small>
                                <button type="button" aria-label={`编辑 ${item.title}`} title="编辑" {...V}>
                                    <span className="library-icon" dangerouslySetInnerHTML={{ __html: ASSET_ICONS.EDIT }} {...V} />
                                </button>
                            </footer>
                        </article>
                    ))}
                </div>
                )}
            </main>
        </div>
    );
}
