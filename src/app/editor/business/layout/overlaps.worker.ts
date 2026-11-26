/**
 * overlaps.worker.ts —— live 帧重叠区域的**后台线程**（GB-16 P6）。
 *
 * 为什么要下放：两两 polygon-clipping 求交是 O(n²)，实测（合成数据）40 / 120 / 300 件
 * 每帧 16 / 41 / 103 ms —— 主线程上做会让实时预览掉帧、拖拽卡顿。
 * 计算本身仍是 overlaps.computeOverlaps（唯一 owner），这里只是换个线程跑。
 *
 * 协议：收 { seq, items: WorldItem[] } → 回 { seq, overlaps: Ring[][] }（seq 原样带回，调用方丢弃过期回包）。
 */
import { computeOverlaps, type Ring, type WorldItem } from "./overlaps";

export type OverlapsRequest = { seq: number; items: WorldItem[] };
export type OverlapsResponse = { seq: number; overlaps: Ring[][] };

self.onmessage = (event: MessageEvent<OverlapsRequest>) => {
    const { seq, items } = event.data;
    const reply: OverlapsResponse = { seq, overlaps: computeOverlaps(items).overlaps };
    (self as unknown as { postMessage: (m: OverlapsResponse) => void }).postMessage(reply);
};
