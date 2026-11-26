/**
 * useLiveOverlaps —— live 帧的世界多边形 → 重叠红区（GB-16 P6，计算在 Worker 里）。
 *
 * ══════════ 语义 ══════════
 *   · 输入 = place.ts 给 live 帧带的 `overlapInput`（每个已排实例的世界多边形）；
 *     candidate / 最终结果没有这个字段 → 立刻返回 null（不画红区，文案也不谎称标红）。
 *   · **最新者胜**：Worker 忙时新帧只记最后一帧（中间帧直接丢，反正画面已经换了），
 *     回包按 seq 比对，过期的丢弃 —— 不排长队、不堆积。
 *   · Worker 首次需要时才起；组件卸载即 terminate。
 *   · 环境没有 Worker（极少见）→ 同步算一次，功能不缺（计算仍是 overlaps.computeOverlaps 唯一 owner）。
 */
import { useEffect, useRef, useState } from "react";
import { computeOverlaps, type Ring, type WorldItem } from "./overlaps";
import type { OverlapsResponse } from "./overlaps.worker";

export function useLiveOverlaps(input: readonly WorldItem[] | null | undefined): Ring[][] | null {
    const [state, setState] = useState<{ input: readonly WorldItem[]; overlaps: Ring[][] } | null>(null);
    const ref = useRef<{ worker: Worker | null; busy: boolean; seq: number; pending: readonly WorldItem[] | null; inflight: readonly WorldItem[] | null }>({
        worker: null,
        busy: false,
        seq: 0,
        pending: null,
        inflight: null,
    });

    useEffect(() => {
        const r = ref.current;
        if (!input) {
            r.pending = null;
            return;
        }
        const post = (items: readonly WorldItem[]) => {
            r.busy = true;
            r.inflight = items;
            r.seq += 1;
            r.worker!.postMessage({ seq: r.seq, items });
        };
        if (!r.worker) {
            try {
                r.worker = new Worker(new URL("./overlaps.worker.ts", import.meta.url), { type: "module" });
            } catch {
                setState({ input, overlaps: computeOverlaps(input).overlaps });
                return;
            }
            r.worker.onmessage = (event: MessageEvent<OverlapsResponse>) => {
                if (event.data.seq !== r.seq) return;
                const done = r.inflight;
                r.busy = false;
                r.inflight = null;
                if (done) setState({ input: done, overlaps: event.data.overlaps });
                const next = r.pending;
                r.pending = null;
                if (next) post(next);
            };
            r.worker.onerror = () => {
                r.busy = false;
                r.inflight = null;
            };
        }
        if (r.busy) r.pending = input;
        else post(input);
    }, [input]);

    useEffect(
        () => () => {
            ref.current.worker?.terminate();
            ref.current.worker = null;
        },
        [],
    );

    if (!input) return null;
    /* 新帧的结果还没回来时，先沿用上一帧的红区（实时预览里比闪一下空白更真实）*/
    return state?.overlaps ?? null;
}
