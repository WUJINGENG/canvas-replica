/**
 * BizBlock —— 业务卡通用「可折叠区块」（icon + 标题 + 附加说明 + 展开箭头）。
 *
 * 来源：从 contourNode.tsx 提取（结构照标的 `.generation-public-panel`）。
 * 为什么提取：轮廓节点与排版节点要用**同一套**折叠区块 ——
 *   复制一份就等于同一件事两个 owner，以后改样式必然只改一处。
 *
 * 样式类沿用 `contour-block`（CSS 只有这一份；改名要连带改 canvas-app.css，单独做）。
 */
import type { ReactNode } from "react";
import { V } from "@/shared/scopes";

export function BizBlock(props: {
    icon: string;
    title: string;
    extra?: string;
    open: boolean;
    onToggle: () => void;
    children: ReactNode;
}) {
    const { icon, title, extra, open, onToggle, children } = props;
    return (
        <section className={`contour-block${open ? " on" : ""}`} {...V}>
            <div
                className="contour-block-head"
                onClick={onToggle}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") onToggle();
                }}
                {...V}
            >
                <span className="contour-block-icon" dangerouslySetInnerHTML={{ __html: icon }} {...V} />
                <div className="contour-block-title" {...V}>
                    <b {...V}>{title}</b>
                    {extra ? <small {...V}>{extra}</small> : null}
                </div>
                <button
                    type="button"
                    role="switch"
                    aria-checked={open}
                    aria-label={`${title}面板`}
                    onClick={(e) => {
                        e.stopPropagation();
                        onToggle();
                    }}
                    {...V}
                >
                    <em {...V} />
                </button>
            </div>
            {open ? <div className="contour-block-body" {...V}>{children}</div> : null}
        </section>
    );
}
