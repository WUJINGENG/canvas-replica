/**
 * ShapeSizeFields —— 绘制形状 / 选中轮廓共用的宽高输入（单位 mm）。
 * 比例由调用方按本图校准（或缺校准时的推断）传入，不在这里另算一套。
 * 输入过程只改草稿；失焦或按 Enter 才提交（避免输入 80 时先被当成 8）。
 *
 * ★ 2026-12-03 加「中段」：与宽高同处一行、同一套视觉（label + input 同一 CSS 类）。
 *   第一版在 PenDrawOverlay 里另起了 <label className="stage-chrome-size">，
 *   结果那个类本来是 flex 容器、内层样式由 `.stage-chrome-size > label` 提供，
 *   套在 label 上就吃不到内层规则 → 「中段」两个字用默认字号渲染，比旁边大一圈、
 *   还把一行挤出去（用户截图）。所以必须作为本组件的第三个字段，不能另起容器。
 */
import { V } from "@/shared/scopes";
import { useState } from "react";

export type SizeDraft = { widthMm: string; heightMm: string };

export function ShapeSizeFields({
    widthMm,
    heightMm,
    spreadMm,
    disabled,
    title,
    spreadTitle,
    onSpreadCommit,
    onChange,
    onCommit,
}: {
    widthMm: string;
    heightMm: string;
    /** 中段加减草稿（mm，正=加长/负=缩短）。不传则不显示这个字段 */
    spreadMm?: string;
    disabled?: boolean;
    title?: string;
    spreadTitle?: string;
    /** 中段输入提交（失焦 / Enter）。不传则不显示该字段 */
    onSpreadCommit?: (mm: number) => void;
    onChange: (next: SizeDraft) => void;
    /** 不传则每次改动都只走 onChange（绘制栏：改的是即将落下的尺寸） */
    onCommit?: (next: SizeDraft) => void;
}) {
    const [draft, setDraft] = useState<SizeDraft | null>(null);
    const [spreadDraft, setSpreadDraft] = useState<string | null>(null);
    const shown = draft ?? { widthMm, heightMm };
    const apply = (next: SizeDraft, commit: boolean) => {
        setDraft(commit ? null : next);
        onChange(next);
        if (commit) onCommit?.(next);
    };
    const finish = () => {
        if (!draft) return;
        apply(draft, true);
    };
    /* 中段：输入过程只改本地草稿（不回写几何），失焦/Enter 才提交并清空 */
    const spreadShown = spreadDraft ?? spreadMm ?? "";
    const finishSpread = () => {
        const raw = (spreadDraft ?? spreadMm ?? "").trim();
        setSpreadDraft(null);
        if (!raw) return;
        const mm = Number(raw);
        if (Number.isFinite(mm) && mm !== 0) onSpreadCommit?.(mm);
    };
    return (
        <div className="stage-chrome-size" title={title} {...V}>
            <label {...V}>
                宽
                <input
                    type="number"
                    min={0}
                    step="0.1"
                    inputMode="decimal"
                    value={shown.widthMm}
                    disabled={disabled}
                    placeholder="mm"
                    aria-label="宽度（毫米）"
                    onPointerDown={(event) => event.stopPropagation()}
                    onChange={(event) => apply({ widthMm: event.target.value, heightMm: shown.heightMm }, !onCommit)}
                    onBlur={finish}
                    onKeyDown={(event) => {
                        if (event.key === "Enter") {
                            finish();
                            (event.target as HTMLInputElement).blur();
                        }
                    }}
                    {...V}
                />
            </label>
            <label {...V}>
                高
                <input
                    type="number"
                    min={0}
                    step="0.1"
                    inputMode="decimal"
                    value={shown.heightMm}
                    disabled={disabled}
                    placeholder="mm"
                    aria-label="高度（毫米）"
                    onPointerDown={(event) => event.stopPropagation()}
                    onChange={(event) => apply({ widthMm: shown.widthMm, heightMm: event.target.value }, !onCommit)}
                    onBlur={finish}
                    onKeyDown={(event) => {
                        if (event.key === "Enter") {
                            finish();
                            (event.target as HTMLInputElement).blur();
                        }
                    }}
                    {...V}
                />
            </label>
            {onSpreadCommit ? (
                <label title={spreadTitle} {...V}>
                    中段
                    <input
                        type="number"
                        step="0.1"
                        inputMode="decimal"
                        value={spreadShown}
                        disabled={disabled}
                        placeholder="±mm"
                        aria-label="中段加减（毫米）"
                        onPointerDown={(event) => event.stopPropagation()}
                        onChange={(event) => setSpreadDraft(event.target.value)}
                        onBlur={finishSpread}
                        onKeyDown={(event) => {
                            if (event.key === "Enter") {
                                finishSpread();
                                (event.target as HTMLInputElement).blur();
                            }
                        }}
                        {...V}
                    />
                </label>
            ) : null}
        </div>
    );
}

export function parseSizeMm(widthMm: string, heightMm: string): { width: number; height: number } | null {
    const width = Number(widthMm);
    const height = Number(heightMm);
    if (!(width > 0) || !Number.isFinite(width) || !(height >= 0) || !Number.isFinite(height)) return null;
    return { width, height };
}
