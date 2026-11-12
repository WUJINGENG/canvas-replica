/**
 * CanvasHistoryPanel —— 「历史」入口的面板：**画布列表**。
 *
 * ★ 用户 2026-11-12 定稿：
 *   · 入口就是工具条上那个「历史」按钮（图标/文案都不改，仍叫历史）
 *   · 但内容语义换成**用户的历史画布**：列出他做过的画布，点哪个进哪个
 *   · 不分类（不要标签页），直接铺
 *   · 样式按标的历史面板复刻
 *
 * 结构照抄标的 `history-panel`（app-deobfuscated.js L74770-74885）：
 *   div.history-panel
 *     header  → b 标题 + small 副题 + 关闭键
 *     div.history-grid → 每格一个卡片按钮
 *     （空列表）div.history-empty → 一句话
 * 去掉了标的的 history-tabs（分类标签）与错误日志区 —— 用户明确不要分类。
 *
 * 样式不新增：完全用 CSS 里已有的 .history-panel / .history-grid / .history-empty
 * （width min(1200px,…)、radius 20、grid 列宽 132px、gap 10 全是标的值）。
 *
 * 数据：backend.listProjects()（GET /canvas，按 updated_at DESC）。
 *   ⚠ 后端不返回画布缩略图 → 格内显示「名称 + 时间 + N 张卡片」，不放图（不猜、不编）。
 */
import { useCallback, useEffect, useState } from "react";
import { V } from "@/shared/scopes";
import { getBackend } from "../../platform/backend";
import type { Project } from "../../platform/backend";
/* 与图片卡同一个取图口：带 token 取附件字节（<img> 直连 /uploads 带不了 token）*/
import { attachmentPreviewUrl } from "../business/upload";

type Props = {
    /** 当前画布 id（列表里高亮它，避免"点自己"）*/
    currentCanvasId: string;
    /** 点某个画布 → 进它 */
    onOpen: (canvasId: string) => void;
    onClose: () => void;
};

/**
 * 画布封面（= 该画布的产品主图）。
 *
 * 取法与图片卡完全一致（attachmentPreviewUrl 带 Bearer 取字节 → blob URL），
 * 成功才渲染 <img>；没有路径或取不到 → 什么都不渲染（用户口径：没有主图就留空）。
 * 卸载时释放 blob，避免泄漏。
 */
function CanvasCover({ path, name }: { path?: string; name: string }) {
    const [url, setUrl] = useState("");
    useEffect(() => {
        const p = String(path || "");
        if (!p) return;
        let alive = true;
        let made = "";
        attachmentPreviewUrl(p, "image/png")
            .then((u) => {
                if (!alive) {
                    URL.revokeObjectURL(u);
                    return;
                }
                made = u;
                setUrl(u);
            })
            .catch(() => {
                /* 取不到就留空：不显示破图 */
            });
        return () => {
            alive = false;
            if (made) URL.revokeObjectURL(made);
        };
    }, [path]);
    if (!url) return null;
    return <img className="canvas-history-cover" src={url} alt={name} loading="lazy" {...V} />;
}

/** 时间显示：与标的一致只到「月/日 时:分」（源项目同一粒度）*/
function timeText(iso?: string): string {
    if (!iso) return "";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    const p = (n: number) => String(n).padStart(2, "0");
    return `${p(d.getMonth() + 1)}/${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function CanvasHistoryPanel({ currentCanvasId, onOpen, onClose }: Props) {
    const [list, setList] = useState<Project[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const load = useCallback(async () => {
        setLoading(true);
        setError("");
        try {
            const rows = await getBackend().listProjects();
            setList(rows);
        } catch (reason) {
            setError(reason instanceof Error ? reason.message : String(reason));
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        void load();
    }, [load]);

    return (
        <div className="history-panel" role="dialog" aria-label="历史画布" {...V}>
            {/* 头部：标题 + 副题 + 关闭（照标的 L74780-74785 的 b/small 结构）*/}
            <header className="history-panel-head" {...V}>
                <div {...V}>
                    <b {...V}>历史记录</b>
                    <small {...V}>你做过的工作画布，点一个进它</small>
                </div>
                <button type="button" title="关闭" aria-label="关闭" onClick={onClose} {...V}>
                    ×
                </button>
            </header>

            {loading ? (
                <div className="history-empty" {...V}>加载中…</div>
            ) : error ? (
                <div className="history-empty" {...V}>{`加载失败：${error}`}</div>
            ) : list.length === 0 ? (
                <div className="history-empty" {...V}>还没有画布</div>
            ) : (
                <div className="history-grid" {...V}>
                    {list.map((p) => {
                        const here = p.id === currentCanvasId;
                        return (
                            <button
                                key={p.id}
                                type="button"
                                className={["canvas-history-card", here ? "on" : ""].filter(Boolean).join(" ")}
                                title={here ? "就是当前这张画布" : `进入「${p.name || "未命名"}」`}
                                disabled={here}
                                onClick={() => {
                                    if (here) return;
                                    onOpen(p.id);
                                }}
                                {...V}
                            >
                                {/* 上图：产品主图；没有就留空（不占位、不编图）*/}
                                <span className="canvas-history-thumb" {...V}>
                                    <CanvasCover path={p.thumbnailPath} name={p.name || "未命名画布"} />
                                </span>
                                {/* 下名：与标的 .project-body 同构（名称 + 时间）*/}
                                <span className="canvas-history-body" {...V}>
                                    <strong {...V}>{p.name || "未命名画布"}</strong>
                                    <small {...V}>{timeText(p.updatedAt)}</small>
                                </span>
                                {here ? <i {...V}>当前</i> : null}
                            </button>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
