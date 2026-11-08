/**
 * box.ts — 轮廓配对用的**文字定位框归一化**（从旧项目 utils/aiAutoFill.js 的 normalizeBox 移植）
 *
 * 为什么不复用我们的 `lib/review-rows.ts` 的 `boxFromRaw`：
 *   两者**语义不同**，不能合并：
 *     · boxFromRaw   = 校验模型输出，**反向框/空框直接丢弃**（错框比没框更糟）
 *     · normalizeBox = 配对前的**容错修正**，反向框会被翻正（旧项目实测需要这个宽容度，
 *                      否则模型偶尔给反向坐标时整个零件配不上对）
 *   强行合并会让其中一个场景行为改变 —— 所以各留各的，注释写清区别。
 */

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

/**
 * 归一化一个文字定位框（`[x0, y0, x1, y1]`，坐标 0~1）。
 *
 * 规则（照旧项目原样）：
 *   · 结构不对 / 有非数字 → 返回 null（不猜）
 *   · 反向框（x1 < x0 或 y1 < y0）→ **翻正**（x1 = x0 + |x1|）
 *   · 全部夹到 0~1，保留 4 位小数
 *   · 宽或高为 0 → 返回 null
 */
export function normalizeBox(raw: unknown): [number, number, number, number] | null {
    if (!Array.isArray(raw) || raw.length < 4) return null;
    const nums = raw.slice(0, 4).map(Number);
    if (nums.some((n) => !Number.isFinite(n))) return null;
    let [x0, y0, x1, y1] = nums;
    if (x1 < x0 || y1 < y0) {
        x1 = x0 + Math.abs(x1);
        y1 = y0 + Math.abs(y1);
    }
    const r4 = (v: number) => Math.round(v * 10000) / 10000;
    const box: [number, number, number, number] = [r4(clamp01(x0)), r4(clamp01(y0)), r4(clamp01(x1)), r4(clamp01(y1))];
    if (box[2] - box[0] <= 0 || box[3] - box[1] <= 0) return null;
    return box;
}
