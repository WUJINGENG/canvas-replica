/**
 * ShapeSizeFields —— 绘制形状 / 选中轮廓共用的宽高输入（单位 mm）。
 * 比例由调用方按本图校准（或缺校准时的推断）传入，不在这里另算一套。
 * 输入过程只改草稿；失焦或按 Enter 才提交（避免输入 80 时先被当成 8）。
 */
import { V } from "@/shared/scopes";
import { useState } from "react";

export type SizeDraft = { widthMm: string; heightMm: string };

export function ShapeSizeFields({
    widthMm,
    heightMm,
    disabled,
    title,
    onChange,
    onCommit,
}: {
    widthMm: string;
    heightMm: string;
    disabled?: boolean;
    title?: string;
    onChange: (next: SizeDraft) => void;
    /** 不传则每次改动都只走 onChange（绘制栏：改的是即将落下的尺寸） */
    onCommit?: (next: SizeDraft) => void;
}) {
    const [draft, setDraft] = useState<SizeDraft | null>(null);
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
        </div>
    );
}

export function parseSizeMm(widthMm: string, heightMm: string): { width: number; height: number } | null {
    const width = Number(widthMm);
    const height = Number(heightMm);
    if (!(width > 0) || !Number.isFinite(width) || !(height >= 0) || !Number.isFinite(height)) return null;
    return { width, height };
}
