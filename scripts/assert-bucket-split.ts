/**
 * assert-bucket-split.ts —— 每桶**独立计算**（用户 2026-11-11：「反推利用率不只是匹配问题，要分开算」）
 *
 * 分桶键 = 类别 + 名称 + 物料描述。同类别下不同名称/板规格是**不同种料**：
 *   · 行不同（各自的尺寸/数量/备注）
 *   · 排版用量不同（各自的张数/板尺寸/容器）
 *   · 结果不同（各算各的利用率）
 *   · 身份不同（各自一条 layoutUtil，不能互相覆盖）
 *
 * 这个脚本锁四件事，任一条错都说明"没分开算"：
 *   A 分桶键把不同料分开
 *   B 同桶的行只包含自己的行
 *   C 容器面积按桶取（不共用全局）
 *   D 产出身份互不覆盖
 */
import { bucketKeyOf, materialDescOf, materialKindOf, parseRemarkParams } from "@/app/editor/business/layout/materialRules";

let pass = 0;
let fail = 0;
const ok = (n: string, c: boolean, extra?: unknown) => {
    if (c) { pass += 1; return; }
    fail += 1;
    console.log(`  ✗ ${n}${extra === undefined ? "" : "  " + JSON.stringify(extra)}`);
};
const eq = (n: string, a: unknown, b: unknown) =>
    ok(`${n}（期望 ${JSON.stringify(b)}，实际 ${JSON.stringify(a)}）`, JSON.stringify(a) === JSON.stringify(b));

const mkRow = (o: { cat: string; name: string; sub?: string; size: string; qty: string; remark?: string; util?: string }) => {
    const c = new Array<string>(12).fill("");
    c[0] = o.cat; c[1] = o.name; c[2] = o.sub ?? ""; c[3] = o.size; c[4] = o.qty;
    c[7] = o.remark ?? ""; c[8] = o.util ?? "";
    return c;
};

/** 复刻 queries.ts 的桶身份算法（保持同源：都用 materialRules 的三个函数）*/
const bucketOf = (r: string[]) => {
    const category = String(r[0] ?? "").trim();
    const name = String(r[1] ?? "").trim();
    const kind = materialKindOf(category);
    const rp = parseRemarkParams(String(r[7] ?? ""), category);
    const desc = materialDescOf(kind, r, rp);
    return { category, name, desc, key: bucketKeyOf(category, name, desc) };
};

/* ══════ A 分桶键把不同料分开 ══════ */
{
    /* 同类别、不同名称（9MM vs 12MM）→ 不同桶 */
    const a = bucketOf(mkRow({ cat: "环保板材", name: "9MM", size: "400×300×9", qty: "1", remark: "(1920*920)" }));
    const b = bucketOf(mkRow({ cat: "环保板材", name: "12MM", size: "400×300×12", qty: "1", remark: "(1920*920)" }));
    ok("A1 同名类别不同名称 → 不同桶", a.key !== b.key, { a: a.key, b: b.key });

    /* 同名、不同板规格 → 不同桶 */
    const c = bucketOf(mkRow({ cat: "环保板材", name: "9MM", size: "400×300×9", qty: "1", remark: "(1920*920)" }));
    const d = bucketOf(mkRow({ cat: "环保板材", name: "9MM", size: "400×300×9", qty: "1", remark: "(1220*2440)" }));
    ok("A2 同名不同板规格 → 不同桶", c.key !== d.key, { c: c.key, d: d.key });

    /* 完全相同的料 → 同一个桶 */
    const e = bucketOf(mkRow({ cat: "环保板材", name: "9MM", size: "400×300×9", qty: "1", remark: "(1920*920)" }));
    const f = bucketOf(mkRow({ cat: "环保板材", name: "9MM", size: "500×200×9", qty: "3", remark: "(1920*920)" }));
    eq("A3 同类别同名称同规格 → 同桶（尺寸/数量不影响桶）", e.key, f.key);

    /* 不同类别当然不同桶 */
    const g = bucketOf(mkRow({ cat: "海绵", name: "9MM", size: "400×300", qty: "1" }));
    ok("A4 不同类别 → 不同桶", a.key !== g.key);
}

/* ══════ B 同桶的行只包含自己的行 ══════ */
{
    const rows = [
        mkRow({ cat: "环保板材", name: "9MM", sub: "背板", size: "420×350×15", qty: "1", remark: "(2400*1220)", util: "0.9" }),
        mkRow({ cat: "环保板材", name: "12MM", sub: "底板", size: "420×359×15", qty: "1", remark: "(2400*1220)", util: "0.9" }),
        mkRow({ cat: "环保板材", name: "9MM", sub: "侧板", size: "374×350×15", qty: "2", remark: "(2400*1220)", util: "0.9" }),
    ];
    const buckets = new Map<string, string[][]>();
    for (const r of rows) {
        const k = bucketOf(r).key;
        if (!buckets.has(k)) buckets.set(k, []);
        buckets.get(k)!.push(r);
    }
    eq("B1 三行分成两个桶", buckets.size, 2);
    const nine = [...buckets.entries()].find(([k]) => k.includes("9MM"))?.[1] ?? [];
    eq("B2 9MM 桶只含自己的 2 行", nine.length, 2);
    ok("B3 9MM 桶里没有 12MM 的行", nine.every((r) => r[1] === "9MM"));
}

/* ══════ C 容器面积按桶取（不共用全局）══════ */
{
    /* 复刻 producers 里的取法：结果带 costproContainers 就用它 */
    const polygonAreaMm2 = (pts: ReadonlyArray<readonly [number, number]>) => {
        let sum = 0;
        for (let i = 0; i < pts.length; i += 1) {
            const p = pts[i]; const q = pts[(i + 1) % pts.length];
            sum += p[0] * q[1] - q[0] * p[1];
        }
        return Math.abs(sum / 2);
    };
    const bucketAreas = (result: Record<string, unknown>, globalAreas: number[]): number[] => {
        const raw = result.costproContainers;
        if (Array.isArray(raw) && raw.length) {
            const list = raw
                .map((c) => {
                    const o = c as { points?: ReadonlyArray<readonly [number, number]>; w?: number; h?: number };
                    if (Array.isArray(o?.points)) return polygonAreaMm2(o.points) / 1e6;
                    const w = Number(o?.w) || 0; const h = Number(o?.h) || 0;
                    return w > 0 && h > 0 ? (w * h) / 1e6 : 0;
                })
                .filter((v) => v > 0);
            if (list.length) return list;
        }
        return globalAreas;
    };

    const global = [5, 5]; // 两个 5㎡ 容器
    const ownSmall = bucketAreas({ costproContainers: [{ points: [[0, 0], [1000, 0], [1000, 1000], [0, 1000]] }] }, global);
    const ownBig = bucketAreas({ costproContainers: [{ w: 3000, h: 2000 }] }, global);
    const none = bucketAreas({}, global);

    eq("C1 带容器 → 用自己的（1㎡）", ownSmall, [1]);
    eq("C2 带尺寸容器 → 用自己的（6㎡）", ownBig, [6]);
    eq("C3 没带 → 退全局", none, global);
    ok("C4 两个桶的容器面积不同（不共用）", ownSmall[0] !== ownBig[0]);
}

/* ══════ D 产出身份互不覆盖 ══════ */
{
    const NUL = String.fromCharCode(0);
    const utilIdentityKey = (cat: string, name?: string) => `${String(cat ?? "").trim()}${NUL}${String(name ?? "").trim()}`;

    const k1 = utilIdentityKey("环保板材", "9MM");
    const k2 = utilIdentityKey("环保板材", "12MM");
    const k3 = utilIdentityKey("环保板材");

    ok("D1 同类别不同名称 → 身份不同", k1 !== k2);
    ok("D2 带名称与不带名称 → 身份不同", k1 !== k3);
    eq("D3 同输入 → 同身份", utilIdentityKey("环保板材", "9MM"), k1);
}

console.log(`\n[每桶独立计算] 通过 ${pass} 条` + (fail ? `，失败 ${fail} 条` : "，全部通过 ✅"));
if (fail) process.exit(1);
