/**
 * 吸附参考线 —— 源码 L74252–74259：
 *   状态 xs = { x: number | null, y: number | null }（世界坐标，null 不显示）
 *   vertical:   left = x * viewport.scale + viewport.x
 *   horizontal: top  = y * viewport.scale + viewport.y
 * 渲染在舞台层（屏幕坐标），不随 world 变换。
 *
 * ⚠ 作用域：CSS 三条规则都带 `[data-v-11564ed9]`，元素必须带 `{...V}`，
 *   否则规则不生效 → 元素存在但宽高 0、完全看不见（曾因此假通过一次）。
 */
import { V } from "@/shared/scopes";

export type GuideState = { x: number | null; y: number | null };

export function AlignmentGuides({ guide, scale, viewportX, viewportY }: { guide: GuideState | null; scale: number; viewportX: number; viewportY: number }) {
    if (!guide) return null;
    return (
        <>
            {guide.x !== null ? (
                <div
                    className="alignment-guide vertical"
                    style={{ left: `${guide.x * scale + viewportX}px` }}
                    aria-hidden="true"
                    {...V}
                />
            ) : null}
            {guide.y !== null ? (
                <div
                    className="alignment-guide horizontal"
                    style={{ top: `${guide.y * scale + viewportY}px` }}
                    aria-hidden="true"
                    {...V}
                />
            ) : null}
        </>
    );
}
