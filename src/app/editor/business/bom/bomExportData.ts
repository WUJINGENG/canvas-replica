/**
 * bomExportData.ts —— BOM 导出的**数据层**（纯函数，不依赖任何库）
 *
 * 为什么单独一层：
 *   xlsx 写入要依赖外部库（xlsx-js-style），但"把画布上的 BOM 分组拍平成导出行"
 *   是纯数据变换 —— 与库无关、可被断言覆盖。分开后：
 *     · 数据错（行数/顺序/金额）能被脚本测出来，不用打开 Excel 比对
 *     · 将来换库或加 CSV 导出，这层不用改
 *
 * 结构照源项目 export.js 的 bomData（L164-170 按 system 分组、L242-261 逐行写）：
 *   { system, process, category, name, desc, unit, quantity, price, amount }
 *
 * ⚠ 顺序口径（源项目 L161-162 原话）：
 *   「顺序由用料表排序决定，导出层不再排一遍」→ 这里只按数据里 system 出现的先后成块，
 *     组内保持原有顺序，**不排序、不合并、不去重**。
 */
import type { BomSystemGroup, BomGroupItem } from "./bomModel";

/** 导出用的单条物料（= 源项目 bomData 的一项）*/
export type BomExportItem = {
    /** 系统名（块归属；源项目里数据行的系统列留空，块头已标明）*/
    system: string;
    /** 工序 */
    process: string;
    /** 物料类别 */
    category: string;
    /** 物料名称 */
    name: string;
    /** 物料描述（规格·参数）*/
    desc: string;
    /** 单位 */
    unit: string;
    /** 数量 */
    quantity: number;
    /** 单价 */
    price: number;
    /** 金额 = 数量 × 单价（源项目写活公式 G*H，缓存值取这个）*/
    amount: number;
};

/** 导出用的一个系统块（= 源项目 groups 的一项）*/
export type BomExportGroup = {
    sys: string;
    items: BomExportItem[];
    /** 本块金额合计（源项目 g.total，累加 amount）*/
    total: number;
};

const num = (v: unknown): number => {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
};

/** 6 位小数取整（源项目 round6 同款：避免浮点尾巴进 Excel）*/
export const round6 = (n: number): number => Math.round(n * 1e6) / 1e6;

/**
 * 把画布上的 BOM 分组拍平成导出块。
 *
 * @param groups 画布 BOM 分组（按系统，已按出现顺序）
 * @returns 导出块（顺序 = 入参顺序；块内顺序 = 明细顺序）
 */
export function buildBomExportGroups(groups: readonly BomSystemGroup[]): BomExportGroup[] {
    return groups.map((g) => {
        const items: BomExportItem[] = g.items.map((it: BomGroupItem) => {
            const quantity = num(it.quantity);
            const price = num(it.price);
            /* 金额：优先用数据里的 amount（引擎算好的），没有才算 quantity*price —— 
               与页面显示保持一致（页面也是读 it.amount）。*/
            const amount = Number.isFinite(Number(it.amount)) && Number(it.amount) !== 0
                ? num(it.amount)
                : round6(quantity * price);
            return {
                system: String(g.sys ?? ""),
                process: String(it.process ?? ""),
                category: String(it.category ?? ""),
                name: String(it.name ?? ""),
                desc: String(it.desc ?? ""),
                unit: String(it.unit ?? ""),
                quantity,
                price,
                amount: round6(amount),
            };
        });
        const total = round6(items.reduce((a, it) => a + it.amount, 0));
        return { sys: String(g.sys ?? ""), items, total };
    });
}

/** 拍平成单层（用于"面料材质"这类按物料挑值的字段，以及行数统计）*/
export function flattenBomExportItems(groups: readonly BomExportGroup[]): BomExportItem[] {
    return groups.flatMap((g) => g.items);
}

/**
 * 自检：导出数据与画布数据的一致性。
 * 返回问题清单（空数组 = 通过）。导出前可调，也可被断言脚本直接复用。
 */
export function checkBomExportGroups(
    srcGroups: readonly BomSystemGroup[],
    outGroups: readonly BomExportGroup[],
): string[] {
    const problems: string[] = [];
    if (srcGroups.length !== outGroups.length) {
        problems.push(`分组数不一致：源 ${srcGroups.length} / 导出 ${outGroups.length}`);
    }
    srcGroups.forEach((sg, i) => {
        const og = outGroups[i];
        if (!og) { problems.push(`第 ${i + 1} 组缺失`); return; }
        if (String(sg.sys ?? "") !== og.sys) {
            problems.push(`第 ${i + 1} 组系统名不一致：源「${sg.sys}」/ 导出「${og.sys}」`);
        }
        if (sg.items.length !== og.items.length) {
            problems.push(`「${og.sys}」明细数不一致：源 ${sg.items.length} / 导出 ${og.items.length}`);
        }
        og.items.forEach((it, j) => {
            const src = sg.items[j];
            if (!src) return;
            /* 金额校验：允许 1e-6 误差 */
            const expect = round6(num(src.amount) || num(src.quantity) * num(src.price));
            if (Math.abs(expect - it.amount) > 1e-6) {
                problems.push(`「${og.sys}」第 ${j + 1} 行金额不符：期望 ${expect} / 实际 ${it.amount}`);
            }
        });
    });
    return problems;
}
