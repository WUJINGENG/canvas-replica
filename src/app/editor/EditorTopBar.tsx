/**
 * 顶部返回条 —— `.topbar > .mac-toolbar > button.mac-back`。
 *
 * 【证据】反编译代码 L67496-67525：
 *   c("div", { class: "topbar", onPointerdown/onDblclick/onContextmenu: stop }, [
 *     i("div", cte （= { class: "mac-toolbar" }，L35790）, [
 *       i("button", { class: "mac-back", title: "返回项目", onClick: Ny }, [
 *         i("span", { class: "mac-back-icon", innerHTML: back }),
 *         i("span", null, C.value?.title || "返回项目")
 *       ])
 *     ]),
 *     C.value?.access === "read" ? c("span", mte （= { class: "collab-status readonly" }，L35796）, "只读") : g("")
 *   ])
 *
 * 【实测数值】快照 `baseline/daemon-editor-empty.json`：
 *   .topbar 110×40 @12,12 / .mac-toolbar 110×40 / .mac-back 110×40
 *   .mac-back-icon 19×19 @25,22.5 / 文字 span 52×17.5 @53,23.25
 *   （这些尺寸不是写死的，全部来自 `canvas-app.css` 里对应规则的计算结果）
 */
import { APP_ICONS } from "@/shared/icons";
import { V } from "@/shared/scopes";

const stop = (e: React.SyntheticEvent) => e.stopPropagation();

export function EditorTopBar({ title, readOnly, onBack }: { title: string; readOnly?: boolean; onBack?: () => void }) {
    return (
        <div className="topbar" onPointerDown={stop} onDoubleClick={stop} onContextMenu={stop} {...V}>
            <div className="mac-toolbar" {...V}>
                {/* 源码 L67512–L67522：button.mac-back title="返回项目" onClick: Ny（Ny L48560–L48590 → Z.value="gallery"） */}
                <button type="button" className="mac-back" title="返回项目" onClick={onBack} {...V}>
                    <span
                        className="mac-back-icon"
                        // 等价替换：Vue 的 innerHTML → React 的 dangerouslySetInnerHTML
                        dangerouslySetInnerHTML={{ __html: APP_ICONS.BACK }}
                        {...V}
                    />
                    <span {...V}>{title || "返回项目"}</span>
                </button>
            </div>
            {readOnly ? (
                <span className="collab-status readonly" {...V}>
                    只读
                </span>
            ) : null}
        </div>
    );
}
