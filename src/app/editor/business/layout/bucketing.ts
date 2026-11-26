/**
 * layout/bucketing.ts —— ★ GB-16 P3 **分桶只算一次**（纯函数，零 React）
 *
 * 以前三处各分一遍桶：
 *   · flow/queries.layoutModelOf（二维，类别+名称+描述）
 *   · flow/producers 反写利用率时按「类别、名称、描述」再匹配一次行（还对版数求平均）
 *   · layout/useWood1D 自己读行、自己算木方桶键；producer 的一维又是另一条路（不吃行勾选）
 * 三套判断必然漂移（木方勾选与反写利用率对不上就是这么来的）。
 *
 * 现在：行 → 桶 只在这里算。layoutModelOf（卡片/排样）与 nestingProducer（反写）都调它，
 *   参与范围（排除桶 + 行勾选）也走同一个 participatingOf（layout/buckets.ts）。
 *
 * 桶身份（键/描述）按**注册表口径**的料种算（materialKindOf），用户给未识别料种指定料种（D10）
 *   只改排法与规格默认值，不改桶身份 —— 行勾选、已存结果的键都不漂。
 */
import { COL } from "../reviewRows";
import {
    bucketKeyOf,
    bucketSpecOf,
    materialDescOf,
    materialKindOf,
    nestMethodOf,
    parseRemarkParams,
    resolveKindOf,
    type BucketSpec,
    type MaterialKind,
    type NestMethod,
} from "./materialRules";

/** 一条行来源（排样数据口上收到的行；一行可能经多条来源到达，按出现顺序）*/
export type RowEntry = { rid: string; c: string[]; partKey?: string };

export type Bucket = {
    /** 桶身份：类别|名称|物料描述 */
    key: string;
    category: string;
    name: string;
    desc: string;
    /** 实际排法用的料种（未识别料种 = 用户指定的；没指定 = unknown）*/
    kind: MaterialKind;
    /** 这个料种是用户指定的（D10）*/
    assigned: boolean;
    method: NestMethod;
    /** 规格（备注解析；同桶必然相同 —— 与物料描述同源）*/
    spec: BucketSpec;
    /** 行来源（按出现顺序，未去重：一行经两条来源到达会出两次 part，与旧口径一致）*/
    entries: RowEntry[];
    /** 原始 12 列行（按 rid 去重）*/
    rows: Array<{ rid: string; c: string[] }>;
};

export type Bucketing = {
    /** 二维（定尺板 / 卷材 / 皮张）*/
    nest2d: Bucket[];
    /** 一维（木方）*/
    wood: Bucket[];
    /** 未识别料种（D10：单独成桶、标红、等用户指定）*/
    unknown: Bucket[];
    /** 已知、不排样（五金/辅料…）的行数 */
    generic: number;
};

/** 排样数据口上的来源 → 行（rid 缺省取来源身份）*/
export function rowEntriesOf(sources: ReadonlyArray<{ sourceKind: string; identity: string; payload: unknown }>): RowEntry[] {
    const out: RowEntry[] = [];
    for (const s of sources) {
        if (s.sourceKind !== "rows") continue;
        const p = s.payload as { rid?: string; c?: string[]; partKey?: string };
        const partKey = String(p.partKey ?? "").trim();
        out.push({ rid: String(p.rid ?? s.identity), c: (p.c ?? []).slice(), ...(partKey ? { partKey } : {}) });
    }
    return out;
}

/** 行 → 桶（唯一实现）*/
export function bucketRowsOf(entries: readonly RowEntry[], assigned?: Readonly<Record<string, MaterialKind>>): Bucketing {
    const byKey = new Map<string, Bucket>();
    const seen = new Set<string>();
    let generic = 0;
    for (const e of entries) {
        const cells = e.c;
        /* 空行（类别、名称都没填）不是一种料：不成桶、不计数（否则会冒出一个「未分类」红桶）*/
        if (!String(cells[COL.category] ?? "").trim() && !String(cells[COL.name] ?? "").trim()) continue;
        const category = String(cells[COL.category] ?? "").trim() || "未分类";
        const kind = resolveKindOf(category, assigned);
        if (kind === "generic") {
            generic += 1;
            continue;
        }
        const name = String(cells[COL.name] ?? "").trim();
        const remark = String(cells[COL.remark] ?? "");
        /* 身份：注册表口径（不随用户指定变）*/
        const baseKind = materialKindOf(category);
        const desc = materialDescOf(baseKind, cells, parseRemarkParams(remark, category, baseKind));
        const key = bucketKeyOf(category, name, desc);
        let b = byKey.get(key);
        if (!b) {
            b = {
                key,
                category,
                name,
                desc,
                kind,
                assigned: baseKind === "unknown" && kind !== "unknown",
                method: nestMethodOf(kind),
                spec: bucketSpecOf(kind, parseRemarkParams(remark, category, kind)),
                entries: [],
                rows: [],
            };
            byKey.set(key, b);
        }
        b.entries.push(e);
        if (!seen.has(`${key}\u0000${e.rid}`)) {
            seen.add(`${key}\u0000${e.rid}`);
            b.rows.push({ rid: e.rid, c: cells.slice() });
        }
    }
    const all = [...byKey.values()].sort((a, b) => a.category.localeCompare(b.category, "zh-CN"));
    return {
        nest2d: all.filter((b) => b.method === "sheet" || b.method === "roll" || b.method === "hide"),
        wood: all.filter((b) => b.method === "1d"),
        unknown: all.filter((b) => b.kind === "unknown"),
        generic,
    };
}

/** 一维桶（木方）：零件 = 行（勾选按行），与二维桶同形，走同一个 participatingOf */
export type WoodBucket = Omit<Bucket, "entries"> & {
    parts: Array<{ rid: string; name: string; size: string; qty: number }>;
};

export function woodBucketsOf(buckets: readonly Bucket[]): WoodBucket[] {
    return buckets.map(({ entries: _e, ...b }) => ({
        ...b,
        parts: b.rows.map((r) => ({
            rid: r.rid,
            name: String(r.c[COL.subPart] ?? "").trim() || String(r.c[COL.name] ?? "").trim(),
            size: String(r.c[COL.size] ?? "").trim(),
            qty: Math.max(0, Number(r.c[COL.qty]) || 0),
        })),
    }));
}

/** 一维真正参与的行（桶已按排除/勾选裁过 parts → 行按 parts 取）*/
export function woodPlanRowsOf(groups: readonly WoodBucket[]): string[][] {
    const out: string[][] = [];
    for (const g of groups) {
        const picked = new Set(g.parts.map((p) => p.rid));
        for (const r of g.rows) if (picked.has(r.rid)) out.push(r.c.slice());
    }
    return out;
}
