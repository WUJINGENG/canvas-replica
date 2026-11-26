/**
 * synthFromRows.ts —— 用「用料表」的人工行**合成矩形轮廓**（纯函数，层 L1）
 *
 * ════════════════════════════════════════════════════════════════
 * 【要解决的问题】（用户 2026-11-13 提需求，逐条确认过）
 * ════════════════════════════════════════════════════════════════
 * 轮廓节点靠"上游给底图"建帧。用料表里有一部分行**没有底图**（人工行 / 汇总来的行），
 * 于是派生层 `flow/derivers/contour.ts` 找不到图片就 `continue` → **一张帧都没有** →
 * 这些零件在排版里拿不到几何，直接掉出算料。
 *
 * 本模块负责：把这些行**按尺寸合成矩形轮廓**，一个类别当一张"图"（虚拟帧），
 * 具体装箱/排样不做（用户："无需要排，就是轮廓列表"）。
 *
 * ════════════════════════════════════════════════════════════════
 * 【规则全部有出处，不自己发明】
 * ════════════════════════════════════════════════════════════════
 *   · 列序（类别0 / 名称1 / 尺寸3 / 数量4）
 *       → `algo/aiRead.ts:179-180` 的 C_CAT / C_NAME / C_SIZE / C_QTY
 *   · 尺寸串解析（`54*36` / `60×50` / `41*46.5空25*24` / 带括号说明）
 *       → **直接复用** `algo/aiRead.ts:183 parseSizeNums`（核算的权威口径）。
 *         ★不自己写解析器：那会造出第二个 owner，两边规则必然漂移。
 *         它天然只取**前两个数** → 板材 `400×300×9` 的厚度自动被忽略。
 *   · 件数解析 → 复用 `algo/aiRead.ts:194 parseQty`
 *   · 尺寸单位 = **cm**，换成 mm 要 ×10
 *       → `row-binding.ts:42-43`（ROW_UNIT="cm"）+ `aiRead.ts:214 toMm`
 *   · 轮廓对象的构造 → **复用** `pen/commitContour.ts:91 commitPenContour`
 *       ★不自己拼 ContourData：它有十几个必填项，第二个构造器必然漂移
 *   · 只看两类：环保板材 / 海绵（用户明确："只要环保板材、海绵这两类"）
 */

import { C_CAT, C_NAME, C_QTY, C_SIZE, parseQty, parseSizeNums } from "./algo/aiRead";
import type { ContourData } from "./algo/contourPipeline";
import { commitPenContour } from "../pen/commitContour";
import type { Anchor } from "../pen/geometry";

/** 只处理这两类（用户 2026-11-13：只要环保板材、海绵）*/
export const SYNTH_CATEGORIES = ["环保板材", "海绵"] as const;
export type SynthCategory = (typeof SYNTH_CATEGORIES)[number];

/**
 * 1 毫米 = 多少画布像素。
 * ★只影响**显示大小**，不影响导出/排版尺寸 —— 合成轮廓绑着行，真实 mm 按行尺寸长边定比例（geometry.partShapeOf）。
 * 取 1 的理由：虚拟画布没有任何真实图纸比例可依，1:1 最直观，也不会产生巨大坐标。
 */
export const SYNTH_PX_PER_MM = 1;

/** 矩形之间的间距（毫米）。只为看得清，不参与任何计算 */
export const SYNTH_GAP_MM = 20;
/** 虚拟画布四周留白（毫米）*/
export const SYNTH_PAD_MM = 20;

/** 尺寸列的 1 个单位 = 10 毫米（cm → mm，见 row-binding.ts:43）*/
const MM_PER_ROW_UNIT = 10;

/**
 * 用料表/核对表的一行（**结构化入参**）。
 *
 * ★为什么用 `{ rid, cells }` 而不是直接吃表格模型：
 *   纯函数不该依赖 `TableRowCard` / `ReviewRow` 这些上层类型（那会造成反向依赖）。
 *   调用方负责把行摊成 12 列的字符串数组 —— 与 `row-binding.ts` 摊成平行数组的思路一致。
 */
export type SynthSourceRow = {
    /** 行身份（表格的 row id，会写进 contour.partRowId）*/
    rid: string;
    /** 12 列单元格原文（列序见 COURSE：类别0 名称1 子部件2 尺寸3 数量4 …）*/
    cells: readonly string[];
};

/** 排布后的一个矩形（毫米尺寸 + 虚拟画布像素位置）*/
export type SynthRect = {
    rid: string;
    /** 零件名（表格「名称」列）*/
    name: string;
    /** 件数（表格「数量」列，读不到按 1）*/
    qty: number;
    wMm: number;
    hMm: number;
    /** 在虚拟画布里的位置与大小（像素，= mm × SYNTH_PX_PER_MM）*/
    xPx: number;
    yPx: number;
    wPx: number;
    hPx: number;
};

/** 一个类别 = 一张虚拟"图"（与图片帧语义相同）*/
export type SynthFramePlan = {
    category: SynthCategory;
    /** 虚拟画布尺寸（像素）*/
    imageWidth: number;
    imageHeight: number;
    rects: SynthRect[];
};

/** 被跳过的行（带原因，界面要提示条数）*/
export type SynthSkipped = {
    rid: string;
    /** no-size = 尺寸列空或解析不出两个数；not-target = 类别不在两类里 */
    reason: "no-size" | "not-target";
};

export type SynthPlan = {
    frames: SynthFramePlan[];
    /** 只记录**目标类别但用不了**的行；类别不对的行不算异常，不列 */
    skipped: SynthSkipped[];
};

/**
 * 判断一条行的类别是否属于要处理的两类。
 * ★用 `trim()` + **包含**匹配，不用全等：实测数据里类别文本可能带空格或后缀，
 *   全等会静默漏掉整类（这类"看着有数据却不生成"最难查）。
 */
export function synthCategoryOf(text: unknown): SynthCategory | null {
    const raw = String(text ?? "").trim();
    if (!raw) return null;
    for (const c of SYNTH_CATEGORIES) {
        if (raw === c || raw.includes(c)) return c;
    }
    return null;
}

/**
 * 尺寸原文 → 长宽（**毫米**）。
 *
 * 复用核算的 `parseSizeNums`（它已处理 × ✕ ＊ X x、括号说明、`空`挖空段），
 * 这里只做单位换算 cm → mm。
 */
export function parseRowSizeMm(text: unknown): { wMm: number; hMm: number } | null {
    const nums = parseSizeNums(String(text ?? ""));
    if (!nums) return null;
    /* parseSizeNums 返回 [长, 宽]；任一不为正数都不算可用（0 会让矩形退化）*/
    const [a, b] = nums;
    if (!(a > 0) || !(b > 0)) return null;
    return { wMm: a * MM_PER_ROW_UNIT, hMm: b * MM_PER_ROW_UNIT };
}

/**
 * 行 → 类别分组 + 纵向堆叠（不做排样）。
 *
 * 排布：同类别的矩形**按输入顺序从上往下堆**，宽度取该组最宽者，
 * 虚拟画布 = 最宽 × 总高 + 四周留白。
 * ★为什么不做排样：用户明确"无需要排，就是一个轮廓列表"；
 *   而且这里一旦排样，就会和真正的排版节点抢同一件事（第二个 owner）。
 */
export function planSynthFrames(rows: readonly SynthSourceRow[]): SynthPlan {
    const byCategory = new Map<SynthCategory, { rid: string; name: string; qty: number; wMm: number; hMm: number }[]>();
    const skipped: SynthSkipped[] = [];

    for (const row of rows) {
        const cat = synthCategoryOf(row.cells?.[C_CAT]);
        if (!cat) continue; // 不是目标类别：不算异常，静默忽略

        const size = parseRowSizeMm(row.cells?.[C_SIZE]);
        if (!size) {
            skipped.push({ rid: row.rid, reason: "no-size" });
            continue;
        }
        const list = byCategory.get(cat) ?? [];
        list.push({
            rid: row.rid,
            name: String(row.cells?.[C_NAME] ?? "").trim(),
            qty: parseQty(row.cells?.[C_QTY]),
            wMm: size.wMm,
            hMm: size.hMm,
        });
        byCategory.set(cat, list);
    }

    const frames: SynthFramePlan[] = [];
    /* 输出顺序固定按 SYNTH_CATEGORIES（环保板材在前），避免 Map 顺序影响界面顺序 */
    for (const cat of SYNTH_CATEGORIES) {
        const list = byCategory.get(cat);
        if (!list || list.length === 0) continue;

        const maxW = Math.max(...list.map((r) => r.wMm));
        let y = SYNTH_PAD_MM;
        const rects: SynthRect[] = list.map((r) => {
            /* 每个矩形水平居中（左侧留白 = 留白 + (最宽 - 自己宽)/2）*/
            const xMm = SYNTH_PAD_MM + (maxW - r.wMm) / 2;
            const rect: SynthRect = {
                rid: r.rid,
                name: r.name,
                qty: r.qty,
                wMm: r.wMm,
                hMm: r.hMm,
                xPx: xMm * SYNTH_PX_PER_MM,
                yPx: y * SYNTH_PX_PER_MM,
                wPx: r.wMm * SYNTH_PX_PER_MM,
                hPx: r.hMm * SYNTH_PX_PER_MM,
            };
            y += r.hMm + SYNTH_GAP_MM;
            return rect;
        });

        const imageWidth = (maxW + SYNTH_PAD_MM * 2) * SYNTH_PX_PER_MM;
        /* 最后一个矩形后面不留 gap：y 已多加了一次，减回去 */
        const totalH = y - SYNTH_GAP_MM + SYNTH_PAD_MM;
        frames.push({
            category: cat,
            imageWidth,
            imageHeight: Math.max(1, totalH * SYNTH_PX_PER_MM),
            rects,
        });
    }

    return { frames, skipped };
}

/** 矩形四角 → 锚点（顺序：左上 → 右上 → 右下 → 左下）*/
function rectAnchors(r: SynthRect): Anchor[] {
    return [
        { x: r.xPx, y: r.yPx },
        { x: r.xPx + r.wPx, y: r.yPx },
        { x: r.xPx + r.wPx, y: r.yPx + r.hPx },
        { x: r.xPx, y: r.yPx + r.hPx },
    ];
}

/**
 * 计划 → 真正的轮廓对象（每个矩形一条）。
 *
 * 构造**走 `commitPenContour`**（唯一构造器），因此产物与「有底图的轮廓」
 * 字段完全同构：points / _pathContent / rect / physicalWidth/Height / copyCount /
 * partRowId / partName 全都有 —— 用户要求"格式一样"就靠这条保证。
 */
export function buildSynthContours(plan: SynthPlan): { category: SynthCategory; contours: ContourData[] }[] {
    return plan.frames.map((frame) => ({
        category: frame.category,
        contours: frame.rects.map((r) =>
            commitPenContour(rectAnchors(r), true, {
                label: r.name || "矩形轮廓",
                partName: r.name,
                partRowId: r.rid,
                copyCount: r.qty,
                physicalWidth: r.wMm,
                physicalHeight: r.hMm,
                /* id 用行身份派生：重跑同一条行 → 同一个 id，天然幂等（不会越生成越多）*/
                contourId: `synth-${frame.category}-${r.rid}`,
            }),
        ),
    }));
}
