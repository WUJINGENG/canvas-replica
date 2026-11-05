/**
 * 卡片缩放手柄 —— 源码 L71487–71489：
 *   显示门禁：编辑态 && 单选 && kind!=="junction" && 参数面板未开 && 其它态未开
 *   结构：div.node-resize.resize-<dir>（dir ∈ nw/ne/sw/se）
 *         + 条件类 group-resize（kind==="group"）
 *         title="拖拽调整卡片大小"
 */
import { V } from "@/shared/scopes";

export const RESIZE_DIRS = ["nw", "ne", "sw", "se"] as const;
export type ResizeDir = (typeof RESIZE_DIRS)[number];

export function ResizeHandles({
    shown,
    isGroup,
    onStart,
}: {
    shown: boolean;
    isGroup: boolean;
    onStart?: (dir: ResizeDir) => void;
}) {
    if (!shown) return null;
    return (
        <>
            {RESIZE_DIRS.map((dir) => (
                <div
                    key={dir}
                    className={["node-resize", `resize-${dir}`, isGroup ? "group-resize" : ""].filter(Boolean).join(" ")}
                    title="拖拽调整卡片大小"
                    onPointerDown={(e) => {
                        e.stopPropagation();
                        onStart?.(dir);
                    }}
                    {...V}
                />
            ))}
        </>
    );
}
