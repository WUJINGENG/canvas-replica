/**
 * 便签正文 —— 源码逐项取证：
 *   L70562  div.simple-node  style = n9(l)（background/color 来自 params.stickyColor，缺省 eb[0] 黄）
 *   L70569  div.simple-node-head → span「便签」
 *   L70569  textarea：绑定 `l.params.prompt`、readonly = !je（画布未就绪）、
 *            placeholder「写点什么…」、onPointerdown stop、onInput → Hp(l, …)
 *   事件：onWheel stop；整卡 onPointerdown → Ai(_,l)（拖动）
 * 颜色表 eb（L54163）六色，见下方 STICKY_COLORS。
 */
import type { NodeBodyProps } from "./bodyRegistry";

/** 与快捷菜单共用同一张六色表（源码 eb，L54163） */
import { STICKY_COLORS } from "./CardQuickMenu";

export function StickyNode({ node }: NodeBodyProps) {
    const id = String((node.params as Record<string, unknown> | undefined)?.stickyColor ?? "yellow");
    const color = STICKY_COLORS.find((c) => c.id === id) ?? STICKY_COLORS[0];
    const text = String((node.params as Record<string, unknown> | undefined)?.prompt ?? "");
    return (
        <div
            className="simple-node sticky-simple-node"
            style={{ background: color.background, color: color.foreground }}
            data-v-11564ed9=""
        >
            <div className="simple-node-head" data-v-11564ed9="">
                <span data-v-11564ed9="">便签</span>
            </div>
            <textarea
                className="sticky-textarea"
                defaultValue={text}
                readOnly
                placeholder="写点什么…"
                onPointerDown={(e) => e.stopPropagation()}
                data-v-11564ed9=""
            />
        </div>
    );
}
