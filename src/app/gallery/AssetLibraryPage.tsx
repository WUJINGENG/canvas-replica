/**
 * 资产库页面 —— 真实数据版（用户 2026-11-12 定稿）。
 *
 * 【这页现在是什么】
 *   一张画布 = 一个文件夹，文件夹名 = **画布名称**（不显示 id 之类看不懂的东西）。
 *   画布重命名后，这里下次拉取就是新名字 —— 后端每次都实时读 canvas_documents.title，
 *   前端不存副本（已连库实测：改名立刻生效、还原也立刻生效）。
 *
 * 【只显示看得懂的】用户原话：「图片，DXF，文件，其他看不懂不要」。
 *   白名单与类型判定只在后端一处（CostPro-Backend-V2/src/services/assetKinds.js），
 *   接口返回的已经是过滤过的，前端不再按扩展名重判（避免第二个口径）。
 *
 * 【源码依据】页面外壳仍照标的 CanvasAssetLibraryWorkspace（app-deobfuscated.js L16544 起）：
 *   div.project-layout > main.project-main
 *     div.project-commandbar（返回 / 项目身份 / browser-controls）
 *     nav.asset-type-tabs.asset-category-tabs（分类标签）
 *     div.workspace-toolbar.category-toolbar（计数 + 排序 + 密度）
 *     div.asset-items > 卡片
 *   「材料配置表」标签保留（用户 2026-11-07 口径：后端有表就不重复建，前端在这页改造）。
 *
 * 【规模】实测 584 个文件夹 / 2269 个文件。缩略图**不能一次全取**（那是 2269 次请求），
 *   所以图片卡片进视口才取字节（IntersectionObserver），没进视口不发请求。
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { V } from "@/shared/scopes";
import { ASSET_ICONS } from "./assetIcons";
import { MaterialConfigTable } from "./MaterialConfigTable";
import { CategoryConfigTable } from "./CategoryConfigTable";
import { VocabPanel } from "./VocabPanel";
import { GeneralMaterialsTable } from "./GeneralMaterialsTable";
import type { CanvasAssetFile, CanvasAssetGroup } from "../platform/backend";
/* 取附件字节的唯一入口（与图片卡、首页封面同一个） */
import { attachmentPreviewUrl } from "../editor/business/upload";

/** 分类标签：只显示看得懂的四类 + 材料配置表 + 类别配置表 */
const TABS: Array<{ key: string; label: string; icon: string; kind: "all" | CanvasAssetFile["kind"] }> = [
    { key: "all", label: "全部", icon: ASSET_ICONS.GRID, kind: "all" },
    { key: "image", label: "图片", icon: ASSET_ICONS.IMAGE, kind: "image" },
    { key: "dxf", label: "DXF", icon: ASSET_ICONS.FILE, kind: "dxf" },
    { key: "document", label: "文档", icon: ASSET_ICONS.FILE, kind: "document" },
    { key: "materials", label: "材料配置表", icon: ASSET_ICONS.GRID, kind: "all" },
    /* 用户口径 2026-11-12：加在材料配置表后面，叫「类别配置表」 */
    { key: "categories", label: "类别配置表", icon: ASSET_ICONS.GRID, kind: "all" },
    /* 用户口径 2026-11-13：候选词要有地方能看词、能屏蔽能补词（源项目的 Review Vocabulary）*/
    { key: "vocab", label: "候选词汇表", icon: ASSET_ICONS.GRID, kind: "all" },
    /* 用户口径 2026-11-13：通用物料的增删改查放资产库；用料表卡只保留"选一组导入"下拉 */
    { key: "general", label: "通用物料", icon: ASSET_ICONS.GRID, kind: "all" },
];

/** 字节 → 人能读的大小 */
function sizeText(bytes: number): string {
    if (!bytes || bytes <= 0) return "";
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
    return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** 时间 → 「11/12 17:20」 */
function timeText(iso?: string): string {
    if (!iso) return "";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    const p = (n: number) => String(n).padStart(2, "0");
    return `${p(d.getMonth() + 1)}/${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

/**
 * 图片缩略图：**进视口才取字节**。
 *
 * 为什么必须懒加载：实测库里 2269 个文件，一次性取就是 2269 个请求，
 * 页面会直接卡死。IntersectionObserver 只让可见的那几张去取。
 */
function LazyImage({ file, title }: { file: CanvasAssetFile; title: string }) {
    const ref = useRef<HTMLDivElement | null>(null);
    const [seen, setSeen] = useState(false);
    const [url, setUrl] = useState("");

    useEffect(() => {
        const el = ref.current;
        if (!el || seen) return;
        /* 浏览器不支持时直接加载（宁可少优化，不要什么都不显示） */
        if (typeof IntersectionObserver === "undefined") {
            setSeen(true);
            return;
        }
        const io = new IntersectionObserver(
            (entries) => {
                if (entries.some((e) => e.isIntersecting)) {
                    setSeen(true);
                    io.disconnect();
                }
            },
            { rootMargin: "240px" },
        );
        io.observe(el);
        return () => io.disconnect();
    }, [seen]);

    useEffect(() => {
        if (!seen) return;
        let alive = true;
        let made = "";
        attachmentPreviewUrl(file.relPath, "image/png")
            .then((u) => {
                if (!alive) {
                    URL.revokeObjectURL(u);
                    return;
                }
                made = u;
                setUrl(u);
            })
            .catch(() => {
                /* 取不到就留空底，不显示破图 */
            });
        return () => {
            alive = false;
            if (made) URL.revokeObjectURL(made);
        };
    }, [seen, file.relPath]);

    return (
        <div className="asset-file-thumb" ref={ref} title={title} {...V}>
            {url ? <img src={url} alt={title} loading="lazy" draggable={false} {...V} /> : null}
        </div>
    );
}

/**
 * 资产库页面是**受控视图**：数据、加载态、错误都由父级（GalleryView ← CanvasAppRoot）给。
 * 这样侧栏计数和这页内容永远是同一份数。
 */
export function AssetLibraryPage({
    assets,
    loading,
    error,
}: {
    assets: CanvasAssetGroup[];
    loading: boolean;
    error: string;
}) {
    const [tab, setTab] = useState("all");
    const [density, setDensity] = useState(false);
    const [query, setQuery] = useState("");

    /** 当前标签要按哪种类型筛（kind=all 就是不过滤） */
    const kindFilter = TABS.find((t) => t.key === tab)?.kind ?? "all";
    const q = query.trim().toLowerCase();

    /**
     * 过滤：先按类型筛文件，再按搜索词筛（命中文件夹名或文件名都留）。
     * 空文件夹不显示 —— 显示一个空文件夹只会让人以为坏了。
     */
    const visible = useMemo(() => {
        const out: CanvasAssetGroup[] = [];
        for (const g of assets) {
            const files = g.files.filter((f) => kindFilter === "all" || f.kind === kindFilter);
            if (!files.length) continue;
            if (q && !g.canvasTitle.toLowerCase().includes(q) && !files.some((f) => f.name.toLowerCase().includes(q))) continue;
            out.push({ ...g, files });
        }
        return out;
    }, [assets, kindFilter, q]);

    return (
        /*
         * ★ 2026-11-16 方案乙（用户定稿）：外壳改用**首页那套** .gallery-main / .gallery-head。
         *
         * 原来这里是 project-layout > project-main > project-commandbar（另一套骨架），后果：
         *   · 左右内边距 24px，而首页口径是 30px（new-site.css:10「与标题区同一条竖线」）
         *     → 切页面内容横向跳 6px
         *   · 标题形态不同：首页是 118px 大标题块（58px 顶留白），这里是 58px 紧凑顶栏
         *     → 两个同层级页面的「标题在哪」不一样
         *   · .project-main 又画了一遍背景（与 .gallery-main 的 radial-gradient 完全同参）
         *     → 同一条样式两份定义
         *
         * 现在：类名与结构都跟 GalleryMain 对齐，样式一律由 canvas-app.css 里既有规则提供，
         * 本页不再自带外壳样式。删掉的是重复，不是加层。
         */
        <div className="gallery-main" {...V}>
            <header className="gallery-head" {...V}>
                <div {...V}>
                    <div className="gallery-title-row" {...V}>
                        <div {...V}>
                            <span className="gallery-eyebrow" {...V}>
                                ASSETS
                            </span>
                            <h1 {...V}>资产库</h1>
                        </div>
                    </div>
                    {/*
                     * 统计只在这里出现一次。
                     * 原来副标题写一遍、右侧工具栏又写一遍（「5 个画布文件夹 · 10 个文件」
                     * 与「5 个文件夹 · 10 个文件」），同一信息两处显示 —— 顺手去掉重复。
                     */}
                    <p className="gallery-sub" {...V}>
                        {`${assets.length} 个画布文件夹 · ${assets.reduce((s, g) => s + g.files.length, 0)} 个文件`}
                    </p>
                </div>

                <div className="gallery-head-actions" {...V}>
                    <label className="search-box" {...V}>
                        <span className="library-icon" dangerouslySetInnerHTML={{ __html: ASSET_ICONS.SEARCH }} {...V} />
                        <input
                            type="search"
                            placeholder="搜索画布名称或文件名…"
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            aria-label="搜索资产"
                            {...V}
                        />
                    </label>
                    {/* 密度切换：改用首页的 .ghost 按钮（原来是自己一套 density-toggle 样式）*/}
                    <button
                        type="button"
                        className="ghost"
                        aria-pressed={density}
                        aria-label="切换紧凑布局"
                        title="切换紧凑布局"
                        onClick={() => setDensity((v) => !v)}
                        {...V}
                    >
                        <span className="library-icon" dangerouslySetInnerHTML={{ __html: ASSET_ICONS.GRID }} {...V} />
                        {density ? "紧凑" : "舒适"}
                    </button>
                </div>
            </header>

            {/* 分类标签：资产库特有（首页无对应需求），保留；内边距与标题区同一条竖线 */}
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
                    </button>
                ))}
            </nav>

                {tab === "materials" ? (
                    <MaterialConfigTable />
                ) : tab === "categories" ? (
                    <CategoryConfigTable />
                ) : tab === "vocab" ? (
                    <VocabPanel />
                ) : tab === "general" ? (
                    <GeneralMaterialsTable />
                ) : loading ? (
                    <div className="asset-library-empty" {...V}>加载中…</div>
                ) : error ? (
                    <div className="asset-library-empty" {...V}>{`读取失败：${error}`}</div>
                ) : visible.length === 0 ? (
                    <div className="asset-library-empty" {...V}>
                        {assets.length === 0 ? "还没有文件：在画布里上传图片或 DXF 后，这里会出现对应的文件夹" : "没有匹配的文件"}
                    </div>
                ) : (
                    <div className="asset-folders" {...V}>
                        {visible.map((g) => (
                            <section className="asset-folder" key={g.canvasId} {...V}>
                                {/* 文件夹标题 = 画布名称（用户看得懂的唯一标识；id 不给看） */}
                                <header className="asset-folder-head" {...V}>
                                    <b title={g.canvasTitle} {...V}>
                                        {g.canvasTitle}
                                    </b>
                                    <small {...V}>{`${g.files.length} 个文件`}</small>
                                </header>
                                <div className={density ? "asset-items compact" : "asset-items"} {...V}>
                                    {g.files.map((f) => (
                                        <article className="asset-item asset-file-item" key={f.id} {...V}>
                                            {f.kind === "image" ? (
                                                <LazyImage file={f} title={f.name} />
                                            ) : (
                                                /* DXF / 文档：没有缩略图可渲染，给标的的文件图标 + 扩展名 */
                                                <div className="asset-file-symbol" title={f.name} {...V}>
                                                    <span className="library-icon" dangerouslySetInnerHTML={{ __html: ASSET_ICONS.FILE }} {...V} />
                                                    <em {...V}>{String(f.ext || "").replace(/^\./, "").toUpperCase()}</em>
                                                </div>
                                            )}
                                            <footer {...V}>
                                                <b title={f.name} {...V}>
                                                    {f.name}
                                                </b>
                                                <small {...V}>{[sizeText(f.bytes), timeText(f.createdAt)].filter(Boolean).join(" · ")}</small>
                                            </footer>
                                        </article>
                                    ))}
                                </div>
                            </section>
                        ))}
                    </div>
                )}
        </div>
    );
}
