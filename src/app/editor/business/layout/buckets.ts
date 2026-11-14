/**
 * buckets.ts —— 分桶的「用户排除」纯函数（层 L1，零 React / 零 DOM）
 *
 * 【需求（用户 2026-11-14）】
 *   "每个分桶的删除按钮，点击标题就能删除，用户可以控制哪些数据需要排版、
 *    哪些不用 —— 不是所有数据都要，源头数据来，用户控制是否处理。"
 *
 * 【为什么单独一层，而不是散在卡片里】
 *   工程铁律：同一件事只有一个 owner。分桶的唯一 owner 是
 *   `flow/queries.layoutModelOf`（它按 类别+名称+物料描述 建桶）。
 *   排除是"分桶的过滤"，属于同一件事，所以：
 *     · 读侧过滤：只在 layoutModelOf 里调一次 filterBuckets
 *     · 写侧增删：只在卡片点击处调 toggleExcluded
 *   卡片桶条、排样执行、反推利用率全都消费 layoutModelOf 的输出 → 自动一致。
 *   若各消费方自己判名单，就是三处判，必漂移（这是本项目明令禁止的）。
 *
 * 【桶键为什么稳定】
 *   键 = 类别|名称|物料描述（materialRules.bucketKeyOf），
 *   不含行 id、不含坐标 —— 同一批料重算永远是同一个键，排除不会"今天生效明天失效"。
 */

/** 一个桶（只取过滤需要的字段，不依赖 LayoutGroup 全类型）*/
type BucketLike = { key: string };

/**
 * 排除后的可见桶（纯函数）。
 *
 * @param groups   全部桶（layoutModelOf 的输出）
 * @param excluded 被排除的桶键（节点里存的）
 * @returns 过滤后的桶数组；excluded 为空时原样返回（不制造新数组，省一次拷贝）
 */
export function filterBuckets<T extends BucketLike>(groups: readonly T[], excluded: readonly string[] | undefined): T[] {
    if (!excluded || excluded.length === 0) return groups as T[];
    const set = new Set(excluded);
    return groups.filter((g) => !set.has(g.key));
}

/**
 * 点标题切换某桶的排除状态（纯函数，返回新的排除名单）。
 *
 * @param excluded 当前排除名单
 * @param key      被点的桶键
 * @returns 新名单：没排除过 → 加入；已排除 → 移出。顺序稳定（追加在末尾）。
 */
export function toggleExcluded(excluded: readonly string[] | undefined, key: string): string[] {
    const list = excluded ?? [];
    return list.includes(key) ? list.filter((k) => k !== key) : [...list, key];
}

/**
 * 这个桶当前是否被排除（UI 用来决定标题样式）。
 * 单独一个小函数只为让"判据"也只有一个 owner —— 卡片不自己写 includes。
 */
export function isExcluded(excluded: readonly string[] | undefined, key: string): boolean {
    return (excluded ?? []).includes(key);
}
