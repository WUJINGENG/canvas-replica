/**
 * buckets.ts —— 分桶的「用户排除」+「行级参与选择」纯函数（层 L1，零 React / 零 DOM）
 *
 * 【需求（用户 2026-11-14）】
 *   "每个分桶的删除按钮，点击标题就能删除，用户可以控制哪些数据需要排版、
 *    哪些不用 —— 不是所有数据都要，源头数据来，用户控制是否处理。"
 *
 * 【需求（用户 2026-11-15）】
 *   桶级还不够：要能只排桶里的**某几行**（一个或几个零件），反写利用率也只针对这几行。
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

/* ═══════════════════════════════════════════════════════════════════
 * 行级参与选择（2026-11-15，用户定稿「选甲」）
 *
 * 【与上面 excludedBuckets 是同一件事的两级粒度】
 *   桶级：整桶排不排；行级：桶里哪几件排。
 *   所以放在同一个文件、同一层（L1 纯函数），判定同样**只在 layoutModelOf 生效一次**。
 *
 * 【语义（唯一口径，别处不许再解释一遍）】
 *   · `selection[桶键]` **不存在** → 该桶全部行参与（老数据就是这个状态，行为不变）
 *   · `selection[桶键]` **存在** → 严格按名单：名单里的参与，其余不参与；
 *     空名单 = 该桶本次一件都不排（用户明确取消过勾选，不等于"没设置"）
 *   · 只存白名单。全选/清空/反选产出的都是白名单 —— 数据层不区分"模式"，
 *     避免出现"两处各按一种模式判"的第二个 owner。
 *
 * 【一维木方也要走这里】
 *   一维不走 layoutModelOf（useWood1D 自己读 rows），所以那条路必须单独调
 *   filterRowsBySelection —— 否则木方不受选择控制，就是边界 bug。
 * ═══════════════════════════════════════════════════════════════════ */

/** 行选择表：桶键 → 参与排样的行 rid 白名单 */
export type RowSelection = Record<string, readonly string[]>;

/** 一个带零件的桶（只取过滤需要的字段，不绑死 LayoutGroup 全类型）*/
type BucketWithParts = BucketLike & { parts: ReadonlyArray<{ rid: string }> };

/**
 * 按行选择裁剪桶的零件（纯函数）—— **桶形态的过滤唯一实现**。
 *
 * @param groups    桶数组（已按 excludedBuckets 过滤过）
 * @param selection 行选择表；undefined/空对象 = 全部参与，原样返回（不制造新数组）
 * @returns 零件被裁剪后的新桶数组；没被裁的桶保持原引用（省拷贝）
 */
export function pickRows<T extends BucketWithParts>(groups: readonly T[], selection: RowSelection | undefined): T[] {
    if (!selection || Object.keys(selection).length === 0) return groups as T[];
    return groups.map((g) => {
        const list = selection[g.key];
        if (!Array.isArray(list)) return g; // 没设置过 → 全参与，原引用返回
        const set = new Set(list);
        const parts = g.parts.filter((p) => set.has(p.rid));
        if (parts.length === g.parts.length) return g; // 一个没少 → 不制造新对象
        return { ...g, parts } as T;
    });
}

/**
 * 这一行在这个桶里是否参与（UI 勾选框的唯一判据）。
 * 名单不存在 = 全参与 → true。
 */
export function isRowPicked(selection: RowSelection | undefined, bucketKey: string, rid: string): boolean {
    const list = selection?.[bucketKey];
    if (!Array.isArray(list)) return true;
    return list.includes(rid);
}

/**
 * 这个桶是否被用户单独选择过（决定 UI 显示「仅排 N/M 行」还是「全部」）。
 * 判据只有一个 owner：卡片不许自己写 `key in selection`。
 */
export function isBucketFiltered(selection: RowSelection | undefined, bucketKey: string): boolean {
    return Array.isArray(selection?.[bucketKey]);
}

/**
 * 点一行 → 切换它的参与状态。
 *
 * ★ 关键细节：从"全参与"（名单不存在）切第一下时，先把**其余所有行**铺成白名单，
 *   否则"取消一行"会变成"只剩这一行"—— 与用户直觉完全相反。
 *
 * @param allRids 该桶当前全部行 rid（顺序稳定，由调用方按桶内顺序给）
 */
export function toggleRowPicked(
    selection: RowSelection | undefined,
    bucketKey: string,
    rid: string,
    allRids: readonly string[],
): RowSelection {
    const cur = selection?.[bucketKey];
    if (!Array.isArray(cur)) {
        /* 未单独选择过：默认全参与 → 取消这一行 = 其余参与 */
        return { ...(selection ?? {}), [bucketKey]: allRids.filter((x) => x !== rid) };
    }
    const raw = cur.includes(rid) ? cur.filter((x) => x !== rid) : [...cur, rid];
    /*
     * 按桶内行序重排 —— 名单顺序不影响过滤（内部用 Set），但影响**落库字节**：
     *   不排序的话，同样一组勾选会因为点击次序不同存成不同 JSON，
     *   于是"改了又改回来"仍被判定为数据变化（画布会脏、diff 噪音）。
     */
    const order = new Map(allRids.map((r, i) => [r, i] as const));
    const next = raw.slice().sort((a, b) => (order.get(a) ?? Number.MAX_SAFE_INTEGER) - (order.get(b) ?? Number.MAX_SAFE_INTEGER));
    return { ...(selection ?? {}), [bucketKey]: next };
}

/**
 * 整桶批量设置（全选 / 清空都走这里，产出的都是白名单）。
 *
 * @param rids 该桶要参与的行 rid。传全部 = 全选；传 [] = 该桶一件都不排。
 */
export function setBucketRows(
    selection: RowSelection | undefined,
    bucketKey: string,
    rids: readonly string[],
): RowSelection {
    return { ...(selection ?? {}), [bucketKey]: [...rids] };
}

/**
 * 反选：当前参与的换成不参与，反之亦然。
 * 未单独选择过的桶，反选结果 = 空（全参与取反 = 全不参与）。
 */
export function invertBucketRows(
    selection: RowSelection | undefined,
    bucketKey: string,
    allRids: readonly string[],
): RowSelection {
    const cur = selection?.[bucketKey];
    const picked = new Set(Array.isArray(cur) ? cur : allRids);
    return setBucketRows(selection, bucketKey, allRids.filter((r) => !picked.has(r)));
}

/**
 * 这个桶实际参与的行数（UI 显示「仅排 N/M 行」用）。
 * 未单独选择 → N = M（全部）。
 */
export function pickedRowCount(selection: RowSelection | undefined, bucketKey: string, total: number): number {
    const list = selection?.[bucketKey];
    if (!Array.isArray(list)) return total;
    return list.length;
}

/**
 * 一维木方那条路的过滤（行数组形态）。
 *
 * 【为什么单独一个函数】
 *   一维不消费 layoutModelOf 的 groups，它自己从上游取 12 列行
 *   （useWood1D.ts:90-95），所以拿不到"桶 + parts"结构，只有 rows。
 *   但**判据必须与 pickRows 同一套**：名单不存在=参与，存在=严格按名单。
 *   所以这里按「这一行的桶键」查名单 —— 桶键由调用方用同一个 bucketKeyOf 算出来
 *   （木方的物料描述与一维组键都是 `原料长*宽*厚`，同一把尺子）。
 *
 * @param rows        带行身份的行（rid + 12 列 + 该行的桶键）
 * @param keyOf       取桶键的小函数（调用方提供，避免本文件依赖 materialRules）
 * @param selection   行选择表
 * @returns 参与排样的行；selection 为空 → 原样返回
 */
export function filterRowsBySelection<T extends { rid: string }>(
    rows: readonly T[],
    selection: RowSelection | undefined,
    keyOf: (row: T) => string,
): T[] {
    if (!selection || Object.keys(selection).length === 0) return rows as T[];
    return rows.filter((r) => isRowPicked(selection, keyOf(r), r.rid));
}
