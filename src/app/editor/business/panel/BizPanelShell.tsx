/**
 * 面板卡外壳（BizPanelShell）—— 业务「设置面板卡」的统一外形。
 *
 * 【为什么要有外壳】
 *   设置表 / 轮廓 / 排版 / DXF 四张卡的骨架是一样的（标题栏 + 设置 + 按钮 + 内容 + 底部），
 *   只有中间填的东西不同。若每张卡各写一套，以后改样式要改四处 —— 这就是「同一件事多处处理」。
 *   所以：**外壳一份，各业务填空**。
 *
 * 【外形依据】用户 2026-11-06 裁定「就这种卡片，有按钮，有图片区」，形状参照 LLM 卡：
 *   · 标题栏   header.node-ui-head（**标的通用类，直接复用，不另造**）
 *   · 分段切换 形如 .llm-mode-switch（背景 canvas-param-fill / 圆角 10 / on 态 solid 底）
 *   · 下拉行   形如 .llm-engine-row（label > span 标签 + select，下拉底 canvas-param-fill 高 29）
 *   · 按钮区   形如 .llm-add-input（高 30 / 圆角 8 / canvas-param-fill 底）
 *   · 底部     形如 .llm-output-row（高 48 + 主按钮高 31 / 圆角 9 / ink 底）
 *   样式名归自己（biz-panel-*），**数值照抄** llm-* —— 不改标的任何类。
 *
 * 【手势纪律（重要）】
 *   卡片整体要能拖动（归舞台层 useViewportInteraction）。
 *   所以：**设置区 / 按钮区 / 底部**都 stopPropagation（这些是控件，不是拖拽区）；
 *   **内容区不 stopPropagation** —— DXF/轮廓要在里面保留画布的拖拽与滚轮（归原生画布）。
 *
 * 【边界】本文件只画外壳，不持有任何业务数据、不直接改节点。
 */
import type { ReactNode } from "react";
import { V } from "@/shared/scopes";

export type BizPanelShellProps = {
    /** 标题栏图标（svg 字符串，Phosphor 口径） */
    icon: string;
    /** 卡片标题（一般传节点 title；不传则留空） */
    title: string;
    /** 标题栏右侧状态文字（如「8 个裁片」「已完成」） */
    status?: string;
    /** 设置区（分段 / 下拉 / 开关 / 输入） */
    settings?: ReactNode;
    /** 按钮区（上传 / 操作按钮） */
    actions?: ReactNode;
    /** 内容区（矢量画布 / 图片 / 表格）；**不拦手势**，画布拖拽与滚轮从这里穿透 */
    media?: ReactNode;
    /** 底部说明文字 */
    note?: string;
    /** 底部主按钮 */
    primary?: {
        label: string;
        onClick: () => void;
        disabled?: boolean;
    };
};

export function BizPanelShell({
    icon,
    title,
    status,
    settings,
    actions,
    media,
    note,
    primary,
}: BizPanelShellProps) {
    return (
        <div className="biz-panel" {...V}>
            {/* 标题栏：复用标的通用类 node-ui-head（图标 / 粗体标题 / 右侧状态） */}
            <header className="node-ui-head" {...V}>
                <span className="node-ui-icon" dangerouslySetInnerHTML={{ __html: icon }} {...V} />
                <b {...V}>{title}</b>
                {status ? <small {...V}>{status}</small> : null}
            </header>

            {settings ? (
                <div className="biz-panel-settings" onPointerDown={(e) => e.stopPropagation()} {...V}>
                    {settings}
                </div>
            ) : null}

            {actions ? (
                <div className="biz-panel-actions" onPointerDown={(e) => e.stopPropagation()} {...V}>
                    {actions}
                </div>
            ) : null}

            {/*
              内容区：**故意不 stopPropagation**。
              DXF / 轮廓要在这里保留原生画布的拖拽与滚轮（源码口径：滚轮缩放画布、拖动节点
              「全部归原生画布」，卡内自己接管滚轮会导致「画布放大时轮廓反而缩小」）。
            */}
            {media ? <div className="biz-panel-media" {...V}>{media}</div> : null}

            {note || primary ? (
                <footer className="biz-panel-footer" onPointerDown={(e) => e.stopPropagation()} {...V}>
                    {note ? <small {...V}>{note}</small> : null}
                    {primary ? (
                        <button
                            type="button"
                            className="biz-panel-run"
                            disabled={primary.disabled}
                            onClick={(e) => {
                                e.stopPropagation();
                                primary.onClick();
                            }}
                            {...V}
                        >
                            {primary.label}
                        </button>
                    ) : null}
                </footer>
            ) : null}
        </div>
    );
}
