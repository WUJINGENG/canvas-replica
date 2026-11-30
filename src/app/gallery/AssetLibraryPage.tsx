/**
 * 资产库页面 —— 2026-11-27 重设计（方案：workspace/artifacts/asset-library-redesign.html，用户定「都按建议来」）。
 *
 * 【布局】左栏 + 主区（+ 右侧详情抽屉）
 *   左栏顶部「文件 / 配置」切换：
 *     · 文件 —— 画布列表（按最近更新，可筛选）；选一个画布，主区只显示这个画布的文件；「全部文件」= 不限画布
 *     · 配置 —— 四个工具页（材料配置表 / 类别配置表 / 候选词汇表 / 通用物料），主区直接复用原组件
 *   以前八个标签挤在一排（四个是文件类型筛选、四个是独立工具页），所有画布全部铺开 —— 已拆开。
 *
 * 【交互】
 *   · 单击卡片 → 右侧详情（←/→ 上一个/下一个，Esc 关闭）；双击 → 打开这张画布
 *   · 悬停出现勾选框；勾选后底部出现批量栏（下载 / 取消）；Shift 连选
 *   · `/` 聚焦搜索；网格 / 列表两种视图（同一批文件、同一份选中）
 *   · 删除：后端没有删除附件的接口 → 本版不做（不放一个点了没用的按钮）
 *
 * 【数据口径不变】文件夹 = 画布（canvasTitle 实时），类型白名单在后端一处（assetKinds.js），前端不重判。
 * 【规模】实测 584 个文件夹 / 2269 个文件：缩略图仍是进视口才取（IntersectionObserver）。
 * 【样式】asset-library.css 的 .al-* 一套，颜色/圆角/字体全走 theme.css 令牌。
 */
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { V } from "@/shared/scopes";
import { ASSET_ICONS } from "./assetIcons";
import { MaterialConfigTable } from "./MaterialConfigTable";
import { CategoryConfigTable } from "./CategoryConfigTable";
import { VocabPanel } from "./VocabPanel";
import { GeneralMaterialsTable } from "./GeneralMaterialsTable";
import { fetchAttachmentBytes, type CanvasAssetFile, type CanvasAssetGroup } from "../platform/backend";
/* 取附件字节的唯一入口（与图片卡、首页封面同一个） */
import { attachmentPreviewUrl } from "../editor/business/upload";
import { parseDxfToParts } from "../editor/business/dxf/parts.js";
import { saveBlobAs } from "../editor/business/contour/export/saveBlobAs";

type Area = "files" | "config";
type ConfigKey = "materials" | "categories" | "vocab" | "general";
type KindFilter = "all" | CanvasAssetFile["kind"];
type SortKey = "recent" | "name" | "size";

const CONFIG_PAGES: Array<{ key: ConfigKey; label: string }> = [
    { key: "materials", label: "材料配置表" },
    { key: "categories", label: "类别配置表" },
    { key: "vocab", label: "候选词汇表" },
    { key: "general", label: "通用物料" },
];
const KIND_LABEL: Record<KindFilter, string> = { all: "全部", image: "图片", dxf: "DXF", document: "文档" };
const ALL = "__all__";

/* ══════════════ 纯函数（显示口径）══════════════ */

/** 字节 → 人能读的大小 */
export function sizeText(bytes: number): string {
    if (!bytes || bytes <= 0) return "";
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
    return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** 时间 → 「11/12 17:20」；full=true → 「2026-11-12 17:20」 */
export function timeText(iso?: string, full = false): string {
    if (!iso) return "";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    const p = (n: number) => String(n).padStart(2, "0");
    const hm = `${p(d.getHours())}:${p(d.getMinutes())}`;
    return full ? `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${hm}` : `${p(d.getMonth() + 1)}/${p(d.getDate())} ${hm}`;
}

/**
 * 文件名 → 显示名 + 标签。
 * `xxx_attr1_subject.png` 是抠图流程留下的后缀（用户口径：按建议显示成「抠图」），
 * 显示名去掉后缀与扩展名；原文件名在详情里完整给出。
 */
export function displayNameOf(name: string): { title: string; tag: string } {
    const base = String(name ?? "").replace(/\.[^.]+$/, "");
    const m = base.match(/^(.*)_attr\d+_subject$/);
    return m ? { title: m[1] || base, tag: "抠图" } : { title: base || String(name ?? ""), tag: "" };
}

const extOf = (f: CanvasAssetFile) => String(f.ext || "").replace(/^\./, "").toUpperCase();
const timeOf = (f: CanvasAssetFile) => {
    const t = f.createdAt ? Date.parse(f.createdAt) : NaN;
    return Number.isFinite(t) ? t : 0;
};

type Row = CanvasAssetFile & { canvasId: string; canvasTitle: string };

/* ══════════════ 缩略图 ══════════════ */

/** 进视口才为 true（2269 个文件不能一次全取）*/
function useInView<T extends Element>(): [RefObject<T | null>, boolean] {
    const ref = useRef<T | null>(null);
    const [seen, setSeen] = useState(false);
    useEffect(() => {
        const el = ref.current;
        if (!el || seen) return;
        if (typeof IntersectionObserver === "undefined") {
            setSeen(true);
            return;
        }
        const io = new IntersectionObserver((es) => {
            if (es.some((e) => e.isIntersecting)) {
                setSeen(true);
                io.disconnect();
            }
        }, { rootMargin: "240px" });
        io.observe(el);
        return () => io.disconnect();
    }, [seen]);
    return [ref, seen];
}

/** 图片缩略图：完整显示（contain），不裁切 */
function ImageThumb({ file, onSize }: { file: CanvasAssetFile; onSize?: (w: number, h: number) => void }) {
    const [ref, seen] = useInView<HTMLDivElement>();
    const [url, setUrl] = useState("");
    useEffect(() => {
        if (!seen) return;
        let alive = true;
        let made = "";
        attachmentPreviewUrl(file.relPath, "image/png")
            .then((u) => {
                if (!alive) return URL.revokeObjectURL(u);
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
        <div className="al-thumb-media" ref={ref} {...V}>
            {url ? (
                <img
                    src={url}
                    alt=""
                    draggable={false}
                    onLoad={(e) => onSize?.(e.currentTarget.naturalWidth, e.currentTarget.naturalHeight)}
                    {...V}
                />
            ) : null}
        </div>
    );
}

/**
 * DXF 缩略图：前端解析出裁片轮廓画成线框（进视口才解析；用户接受首次稍慢）。
 * 解析结果按 relPath 缓存在模块里：网格、列表、详情共用一次解析。
 */
const dxfCache = new Map<string, Promise<{ paths: string[]; box: [number, number, number, number]; count: number } | null>>();
function dxfOutlineOf(file: CanvasAssetFile) {
    let p = dxfCache.get(file.relPath);
    if (!p) {
        p = fetchAttachmentBytes(file.relPath)
            .then((bytes) => {
                const parts = parseDxfToParts(new Uint8Array(bytes), { fileName: file.name }).parts;
                if (!parts.length) return null;
                let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
                for (const part of parts) for (const [x, y] of part.points) {
                    if (x < minX) minX = x;
                    if (y < minY) minY = y;
                    if (x > maxX) maxX = x;
                    if (y > maxY) maxY = y;
                }
                /* 只画外轮廓；点太多时抽稀（缩略图不需要 5 万个点）*/
                const paths = parts.map((part) => {
                    const step = Math.max(1, Math.floor(part.points.length / 160));
                    const pts = part.points.filter((_, i) => i % step === 0);
                    return pts.map(([x, y], i) => `${i ? "L" : "M"}${(x - minX).toFixed(1)},${(maxY - y).toFixed(1)}`).join("") + "Z";
                });
                return { paths, box: [0, 0, Math.max(1, maxX - minX), Math.max(1, maxY - minY)] as [number, number, number, number], count: parts.length };
            })
            .catch(() => null);
        dxfCache.set(file.relPath, p);
    }
    return p;
}
function DxfThumb({ file, onCount }: { file: CanvasAssetFile; onCount?: (n: number) => void }) {
    const [ref, seen] = useInView<HTMLDivElement>();
    const [shape, setShape] = useState<{ paths: string[]; box: [number, number, number, number]; count: number } | null | undefined>(undefined);
    useEffect(() => {
        if (!seen) return;
        let alive = true;
        void dxfOutlineOf(file).then((s) => {
            if (!alive) return;
            setShape(s);
            if (s) onCount?.(s.count);
        });
        return () => {
            alive = false;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [seen, file.relPath]);
    return (
        <div className="al-thumb-media" ref={ref} {...V}>
            {shape ? (
                <svg viewBox={`${-shape.box[2] * 0.04} ${-shape.box[3] * 0.04} ${shape.box[2] * 1.08} ${shape.box[3] * 1.08}`} preserveAspectRatio="xMidYMid meet" {...V}>
                    {shape.paths.map((d, i) => (
                        <path key={i} d={d} vectorEffect="non-scaling-stroke" {...V} />
                    ))}
                </svg>
            ) : (
                <span className="al-thumb-fallback" {...V}>
                    <span className="library-icon" dangerouslySetInnerHTML={{ __html: ASSET_ICONS.FILE }} {...V} />
                    {shape === undefined && seen ? "解析中…" : "DXF"}
                </span>
            )}
        </div>
    );
}

function FileThumb({ file, onSize, onCount }: { file: CanvasAssetFile; onSize?: (w: number, h: number) => void; onCount?: (n: number) => void }) {
    if (file.kind === "image") return <ImageThumb file={file} onSize={onSize} />;
    if (file.kind === "dxf") return <DxfThumb file={file} onCount={onCount} />;
    return (
        <div className="al-thumb-media" {...V}>
            <span className="al-thumb-fallback" {...V}>
                <span className="library-icon" dangerouslySetInnerHTML={{ __html: ASSET_ICONS.FILE }} {...V} />
                {extOf(file) || "文件"}
            </span>
        </div>
    );
}

/* ══════════════ 下载 ══════════════ */

async function downloadFiles(files: readonly CanvasAssetFile[]): Promise<string> {
    let ok = 0;
    for (const f of files) {
        try {
            const bytes = await fetchAttachmentBytes(f.relPath);
            const res = await saveBlobAs(new Blob([new Uint8Array(bytes)]), f.name);
            if (res.ok) ok += 1;
            else if ("canceled" in res && res.canceled) break;
        } catch {
            /* 单个失败不阻断其余 */
        }
    }
    return files.length > 1 ? `已下载 ${ok} / ${files.length} 个` : ok ? "已下载" : "";
}

/* ══════════════ 页面 ══════════════ */

/**
 * 受控视图：数据、加载态、错误都由父级（GalleryView ← CanvasAppRoot）给 —— 侧栏计数与本页同一份。
 * @param onOpenCanvas 「在画布中定位」/ 双击卡片：打开文件所在画布（用户定：只打开画布）
 */
export function AssetLibraryPage({
    assets,
    loading,
    error,
    onOpenCanvas,
}: {
    assets: CanvasAssetGroup[];
    loading: boolean;
    error: string;
    onOpenCanvas?: (canvasId: string) => void;
}) {
    const [area, setArea] = useState<Area>("files");
    const [configKey, setConfigKey] = useState<ConfigKey>("materials");
    const [canvasId, setCanvasId] = useState<string>(ALL);
    const [canvasQuery, setCanvasQuery] = useState("");
    const [query, setQuery] = useState("");
    const [kind, setKind] = useState<KindFilter>("all");
    const [sort, setSort] = useState<SortKey>("recent");
    const [view, setView] = useState<"grid" | "list">("grid");
    const [openId, setOpenId] = useState<string | null>(null);
    const [picked, setPicked] = useState<Set<string>>(new Set());
    const [notice, setNotice] = useState("");
    const lastPickRef = useRef<string | null>(null);
    const searchRef = useRef<HTMLInputElement | null>(null);
    /* 详情里补充的信息（图片原尺寸 / DXF 片数），由缩略图加载后回报 */
    const [extra, setExtra] = useState<Record<string, { w?: number; h?: number; pieces?: number }>>({});
    const report = useCallback((id: string, v: { w?: number; h?: number; pieces?: number }) => {
        setExtra((m) => (m[id] && Object.entries(v).every(([k, x]) => (m[id] as Record<string, unknown>)[k] === x) ? m : { ...m, [id]: { ...m[id], ...v } }));
    }, []);

    /* 画布列表：按最近更新（没有时间的排后面）*/
    const folders = useMemo(() => {
        const q = canvasQuery.trim().toLowerCase();
        return assets
            .filter((g) => g.files.length && (!q || g.canvasTitle.toLowerCase().includes(q)))
            .slice()
            .sort((a, b) => (Date.parse(b.updatedAt ?? "") || 0) - (Date.parse(a.updatedAt ?? "") || 0));
    }, [assets, canvasQuery]);
    const totalFiles = useMemo(() => assets.reduce((n, g) => n + g.files.length, 0), [assets]);

    /* 选中的画布被删 / 数据刷新后不在了 → 回到全部 */
    useEffect(() => {
        if (canvasId !== ALL && !assets.some((g) => g.canvasId === canvasId)) setCanvasId(ALL);
    }, [assets, canvasId]);

    /*
     * 当前范围的文件：画布 → 搜索（跨画布搜文件名时，「全部文件」下显示画布名）→ 类型 → 排序。
     * 类型标签的数量按「画布 + 搜索」算（切类型时数量不跳）。
     */
    const scoped = useMemo<Row[]>(() => {
        const q = query.trim().toLowerCase();
        const out: Row[] = [];
        for (const g of assets) {
            if (canvasId !== ALL && g.canvasId !== canvasId) continue;
            for (const f of g.files) {
                if (q && !f.name.toLowerCase().includes(q) && !g.canvasTitle.toLowerCase().includes(q)) continue;
                out.push({ ...f, canvasId: g.canvasId, canvasTitle: g.canvasTitle });
            }
        }
        return out;
    }, [assets, canvasId, query]);
    const kindCount = useMemo(() => {
        const c: Record<KindFilter, number> = { all: scoped.length, image: 0, dxf: 0, document: 0 };
        for (const f of scoped) c[f.kind] += 1;
        return c;
    }, [scoped]);
    const rows = useMemo(() => {
        const list = scoped.filter((f) => kind === "all" || f.kind === kind);
        const cmp: Record<SortKey, (a: Row, b: Row) => number> = {
            recent: (a, b) => timeOf(b) - timeOf(a),
            name: (a, b) => a.name.localeCompare(b.name, "zh-CN"),
            size: (a, b) => (b.bytes || 0) - (a.bytes || 0),
        };
        return list.sort(cmp[sort]);
    }, [scoped, kind, sort]);

    /* 范围变了：清掉已不在当前列表里的选中与详情 */
    useEffect(() => {
        const ids = new Set(rows.map((r) => r.id));
        setPicked((s) => {
            const next = new Set([...s].filter((id) => ids.has(id)));
            return next.size === s.size ? s : next;
        });
        if (openId && !ids.has(openId)) setOpenId(null);
    }, [rows, openId]);

    const openIndex = openId ? rows.findIndex((r) => r.id === openId) : -1;
    const opened = openIndex >= 0 ? rows[openIndex] : null;
    const showAll = canvasId === ALL;
    const currentFolder = showAll ? null : assets.find((g) => g.canvasId === canvasId) ?? null;

    const togglePick = (id: string, shift: boolean) => {
        setPicked((s) => {
            const next = new Set(s);
            const last = lastPickRef.current;
            if (shift && last) {
                const a = rows.findIndex((r) => r.id === last);
                const b = rows.findIndex((r) => r.id === id);
                if (a >= 0 && b >= 0) {
                    const [lo, hi] = a < b ? [a, b] : [b, a];
                    for (let i = lo; i <= hi; i++) next.add(rows[i].id);
                    return next;
                }
            }
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
        lastPickRef.current = id;
    };

    const runDownload = async (files: readonly CanvasAssetFile[]) => {
        setNotice("下载中…");
        setNotice(await downloadFiles(files));
    };

    /* 键盘：/ 搜索；详情打开时 ←/→ 切换、Esc 关闭（输入框里不抢键）*/
    useEffect(() => {
        if (area !== "files") return;
        const onKey = (e: KeyboardEvent) => {
            const t = e.target as HTMLElement | null;
            const typing = !!t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable);
            if (e.key === "/" && !typing) {
                e.preventDefault();
                searchRef.current?.focus();
                return;
            }
            if (typing) return;
            if (e.key === "Escape") {
                if (openId) setOpenId(null);
                else if (picked.size) setPicked(new Set());
                return;
            }
            if (!opened) return;
            if (e.key === "ArrowRight" && openIndex < rows.length - 1) setOpenId(rows[openIndex + 1].id);
            if (e.key === "ArrowLeft" && openIndex > 0) setOpenId(rows[openIndex - 1].id);
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [area, openId, opened, openIndex, rows, picked.size]);

    useEffect(() => {
        if (!notice || notice === "下载中…") return;
        const t = setTimeout(() => setNotice(""), 2600);
        return () => clearTimeout(t);
    }, [notice]);

    /* ── 左栏 ── */
    const side = (
        <aside className="al-side" {...V}>
            <div className="al-seg" role="tablist" {...V}>
                {(["files", "config"] as Area[]).map((a) => (
                    <button key={a} type="button" role="tab" aria-selected={area === a} className={area === a ? "on" : ""} onClick={() => setArea(a)} {...V}>
                        {a === "files" ? "文件" : "配置"}
                    </button>
                ))}
            </div>
            {area === "files" ? (
                <>
                    <label className="al-side-search" {...V}>
                        <span className="library-icon" dangerouslySetInnerHTML={{ __html: ASSET_ICONS.SEARCH }} {...V} />
                        <input type="search" placeholder="筛选画布…" value={canvasQuery} onChange={(e) => setCanvasQuery(e.target.value)} aria-label="筛选画布" {...V} />
                    </label>
                    <div className="al-nav" {...V}>
                        <button type="button" className={showAll ? "on" : ""} onClick={() => setCanvasId(ALL)} {...V}>
                            <span className="library-icon" dangerouslySetInnerHTML={{ __html: ASSET_ICONS.GRID }} {...V} />
                            <span {...V}>全部文件</span>
                            <small {...V}>{totalFiles}</small>
                        </button>
                        <div className="al-nav-label" {...V}>{`画布 · 最近更新（${folders.length}）`}</div>
                        {folders.map((g) => (
                            <button
                                key={g.canvasId}
                                type="button"
                                className={canvasId === g.canvasId ? "on" : ""}
                                title={g.canvasTitle}
                                onClick={() => setCanvasId(g.canvasId)}
                                onDoubleClick={() => onOpenCanvas?.(g.canvasId)}
                                {...V}
                            >
                                <span className="library-icon" dangerouslySetInnerHTML={{ __html: ASSET_ICONS.FOLDER }} {...V} />
                                <span {...V}>{g.canvasTitle || "未命名画布"}</span>
                                <small {...V}>{g.files.length}</small>
                            </button>
                        ))}
                        {!folders.length && !loading ? <div className="al-nav-empty" {...V}>{canvasQuery ? "没有匹配的画布" : "还没有文件"}</div> : null}
                    </div>
                </>
            ) : (
                <div className="al-nav" {...V}>
                    {CONFIG_PAGES.map((p) => (
                        <button key={p.key} type="button" className={configKey === p.key ? "on" : ""} onClick={() => setConfigKey(p.key)} {...V}>
                            <span {...V}>{p.label}</span>
                        </button>
                    ))}
                </div>
            )}
        </aside>
    );

    /* ── 配置区：主区直接放原组件（第二阶段再统一它们内部的交互）── */
    if (area === "config") {
        return (
            <div className="al-page" {...V}>
                {side}
                <section className="al-main al-config" {...V}>
                    {configKey === "materials" ? <MaterialConfigTable /> : configKey === "categories" ? <CategoryConfigTable /> : configKey === "vocab" ? <VocabPanel /> : <GeneralMaterialsTable />}
                </section>
            </div>
        );
    }

    /* ── 文件区 ── */
    const card = (f: Row) => {
        const { title, tag } = displayNameOf(f.name);
        const pieces = extra[f.id]?.pieces;
        const badge = f.kind === "dxf" ? (pieces ? `DXF · ${pieces} 片` : "DXF") : tag;
        const on = picked.has(f.id);
        return (
            <article
                key={f.id}
                className={["al-card", on ? "picked" : "", openId === f.id ? "open" : ""].filter(Boolean).join(" ")}
                onClick={(e) => (e.shiftKey || picked.size ? togglePick(f.id, e.shiftKey) : setOpenId(f.id))}
                onDoubleClick={() => onOpenCanvas?.(f.canvasId)}
                title={f.name}
                {...V}
            >
                <div className="al-thumb" {...V}>
                    <FileThumb file={f} onSize={(w, h) => report(f.id, { w, h })} onCount={(n) => report(f.id, { pieces: n })} />
                    {badge ? <span className="al-badge" {...V}>{badge}</span> : null}
                    <button
                        type="button"
                        className="al-check"
                        aria-pressed={on}
                        aria-label={on ? "取消选择" : "选择"}
                        onClick={(e) => {
                            e.stopPropagation();
                            togglePick(f.id, e.shiftKey);
                        }}
                        {...V}
                    />
                    <span className="al-hover-acts" {...V}>
                        <button
                            type="button"
                            title="下载"
                            aria-label="下载"
                            onClick={(e) => {
                                e.stopPropagation();
                                void runDownload([f]);
                            }}
                            {...V}
                        >
                            <span className="library-icon" dangerouslySetInnerHTML={{ __html: ASSET_ICONS.DOWNLOAD }} {...V} />
                        </button>
                    </span>
                </div>
                <div className="al-meta" {...V}>
                    <b {...V}>{title}</b>
                    <small {...V}>
                        {[showAll ? f.canvasTitle : "", extOf(f), sizeText(f.bytes), timeText(f.createdAt)].filter(Boolean).map((t, i) => (
                            <span key={i} {...V}>{t}</span>
                        ))}
                    </small>
                </div>
            </article>
        );
    };

    const listView = (
        <table className="al-list" {...V}>
            <thead {...V}>
                <tr {...V}>
                    <th style={{ width: 28 }} {...V} />
                    <th {...V}>名称</th>
                    <th {...V}>类型</th>
                    {showAll ? <th {...V}>画布</th> : null}
                    <th className="num" {...V}>大小</th>
                    <th className="num" {...V}>添加时间</th>
                </tr>
            </thead>
            <tbody {...V}>
                {rows.map((f) => {
                    const { title, tag } = displayNameOf(f.name);
                    const on = picked.has(f.id);
                    return (
                        <tr key={f.id} className={[on ? "picked" : "", openId === f.id ? "open" : ""].filter(Boolean).join(" ")} onClick={() => setOpenId(f.id)} onDoubleClick={() => onOpenCanvas?.(f.canvasId)} {...V}>
                            <td {...V}>
                                <input
                                    type="checkbox"
                                    checked={on}
                                    aria-label="选择"
                                    onClick={(e) => e.stopPropagation()}
                                    onChange={(e) => togglePick(f.id, (e.nativeEvent as MouseEvent).shiftKey)}
                                    {...V}
                                />
                            </td>
                            <td title={f.name} {...V}>
                                <span className="al-list-name" {...V}>
                                    <span className="al-mini" {...V}>
                                        <FileThumb file={f} />
                                    </span>
                                    {title}
                                    {tag ? <em className="al-tag" {...V}>{tag}</em> : null}
                                </span>
                            </td>
                            <td {...V}>{extOf(f)}</td>
                            {showAll ? <td {...V}>{f.canvasTitle}</td> : null}
                            <td className="num" {...V}>{sizeText(f.bytes)}</td>
                            <td className="num" {...V}>{timeText(f.createdAt)}</td>
                        </tr>
                    );
                })}
            </tbody>
        </table>
    );

    const body = loading ? (
        <div className="al-empty" {...V}>加载中…</div>
    ) : error ? (
        <div className="al-empty" {...V}>{`读取失败：${error}`}</div>
    ) : !rows.length ? (
        <div className="al-empty" {...V}>
            {totalFiles === 0 ? "还没有文件：在画布里上传图片或 DXF 后，这里会出现对应的画布" : query || kind !== "all" ? "没有匹配的文件" : "这个画布还没有文件"}
        </div>
    ) : view === "grid" ? (
        <div className="al-grid" {...V}>{rows.map(card)}</div>
    ) : (
        listView
    );

    const openedName = opened ? displayNameOf(opened.name) : null;
    const openedExtra = opened ? extra[opened.id] : undefined;

    return (
        <div className={["al-page", opened ? "has-drawer" : ""].filter(Boolean).join(" ")} {...V}>
            {side}
            <section className="al-main" {...V}>
                <header className="al-bar" {...V}>
                    <h1 title={currentFolder?.canvasTitle} {...V}>{currentFolder ? currentFolder.canvasTitle || "未命名画布" : "全部文件"}</h1>
                    <span className="al-count" {...V}>{`${kindCount.all} 个文件`}</span>
                    <span className="al-spacer" {...V} />
                    <label className="al-search" {...V}>
                        <span className="library-icon" dangerouslySetInnerHTML={{ __html: ASSET_ICONS.SEARCH }} {...V} />
                        <input ref={searchRef} type="search" placeholder={showAll ? "搜索文件名或画布名" : "搜索文件名"} value={query} onChange={(e) => setQuery(e.target.value)} aria-label="搜索文件" {...V} />
                        <kbd {...V}>/</kbd>
                    </label>
                    <span className="al-viewsw" role="group" aria-label="视图" {...V}>
                        {(["grid", "list"] as const).map((v) => (
                            <button key={v} type="button" className={view === v ? "on" : ""} aria-pressed={view === v} title={v === "grid" ? "网格" : "列表"} onClick={() => setView(v)} {...V}>
                                <span className="library-icon" dangerouslySetInnerHTML={{ __html: v === "grid" ? ASSET_ICONS.GRID : ASSET_ICONS.LIST }} {...V} />
                            </button>
                        ))}
                    </span>
                    {currentFolder && onOpenCanvas ? (
                        <button type="button" className="al-btn" onClick={() => onOpenCanvas(currentFolder.canvasId)} {...V}>
                            打开画布
                        </button>
                    ) : null}
                </header>

                <div className="al-filters" {...V}>
                    {(Object.keys(KIND_LABEL) as KindFilter[]).map((k) =>
                        k === "all" || kindCount[k] ? (
                            <button key={k} type="button" className={kind === k ? "on" : ""} aria-pressed={kind === k} onClick={() => setKind(k)} {...V}>
                                {KIND_LABEL[k]} <small {...V}>{kindCount[k]}</small>
                            </button>
                        ) : null,
                    )}
                    <span className="al-spacer" {...V} />
                    <label className="al-sort" {...V}>
                        <select value={sort} onChange={(e) => setSort(e.target.value as SortKey)} aria-label="排序" {...V}>
                            <option value="recent">最近添加</option>
                            <option value="name">名称</option>
                            <option value="size">大小</option>
                        </select>
                    </label>
                </div>

                <div className="al-body" {...V}>{body}</div>

                {picked.size ? (
                    <div className="al-batch" {...V}>
                        <span {...V}>{`已选 ${picked.size} 个`}</span>
                        <button type="button" onClick={() => void runDownload(rows.filter((r) => picked.has(r.id)))} {...V}>下载</button>
                        <button type="button" onClick={() => setPicked(new Set(rows.map((r) => r.id)))} {...V}>全选</button>
                        <button type="button" onClick={() => setPicked(new Set())} {...V}>取消</button>
                    </div>
                ) : notice ? (
                    <div className="al-batch al-toast" {...V}>{notice}</div>
                ) : null}
            </section>

            {opened && openedName ? (
                <aside className="al-drawer" aria-label="文件详情" {...V}>
                    <header {...V}>
                        <b title={opened.name} {...V}>{openedName.title}</b>
                        <button type="button" className="al-icon" title="上一个 ←" disabled={openIndex <= 0} onClick={() => setOpenId(rows[openIndex - 1].id)} {...V}>‹</button>
                        <button type="button" className="al-icon" title="下一个 →" disabled={openIndex >= rows.length - 1} onClick={() => setOpenId(rows[openIndex + 1].id)} {...V}>›</button>
                        <button type="button" className="al-icon" title="关闭 Esc" onClick={() => setOpenId(null)} {...V}>×</button>
                    </header>
                    <div className="al-drawer-media" {...V}>
                        <FileThumb key={opened.id} file={opened} onSize={(w, h) => report(opened.id, { w, h })} onCount={(n) => report(opened.id, { pieces: n })} />
                    </div>
                    <dl {...V}>
                        <dt {...V}>画布</dt>
                        <dd {...V}>{opened.canvasTitle}</dd>
                        <dt {...V}>原文件名</dt>
                        <dd title={opened.name} {...V}>{opened.name}</dd>
                        <dt {...V}>类型</dt>
                        <dd {...V}>{[extOf(opened), openedName.tag, openedExtra?.pieces ? `${openedExtra.pieces} 片` : ""].filter(Boolean).join(" · ")}</dd>
                        {openedExtra?.w && openedExtra?.h ? (
                            <>
                                <dt {...V}>尺寸</dt>
                                <dd {...V}>{`${openedExtra.w} × ${openedExtra.h} px`}</dd>
                            </>
                        ) : null}
                        <dt {...V}>大小</dt>
                        <dd {...V}>{sizeText(opened.bytes) || "—"}</dd>
                        <dt {...V}>添加时间</dt>
                        <dd {...V}>{timeText(opened.createdAt, true) || "—"}</dd>
                    </dl>
                    <footer {...V}>
                        {onOpenCanvas ? (
                            <button type="button" className="al-btn primary" onClick={() => onOpenCanvas(opened.canvasId)} {...V}>
                                打开所在画布
                            </button>
                        ) : null}
                        <button type="button" className="al-btn" onClick={() => void runDownload([opened])} {...V}>
                            下载
                        </button>
                    </footer>
                </aside>
            ) : null}
        </div>
    );
}
