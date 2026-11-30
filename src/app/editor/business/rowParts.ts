/**
 * rowParts.ts —— 「一行拆成几行」的**零件身份**（唯一实现，纯函数）
 *
 * 用户场景（2026-11-24）：一行数量 6，复制一行改成 4 + 2。两行是**同一个零件**，
 *   只是数量分开记。以前复制行换了新号、和原行没有任何关系，传到轮廓卡后：
 *   自动配对一行配一条轮廓、两行文字框一模一样 → 只有原行配上（×4），
 *   那 2 件没有几何，排版报缺几何。
 *
 * ══════════ 口径（用户定稿）══════════
 *   ① 复制行自动算拆分：复制时在新行上记 `splitOf` = 源行的零件身份（行上的持久字段）。
 *   ② 名称 + 子部件名称 + 尺寸 与原行一致 → 同一个零件；改了任何一项 → 自动变独立零件。
 *      （**现算**，不回写数据：改回去又自动归队。）
 *   ③ 老数据（没有 splitOf 的复制行）：文字框 + 子部件名称 + 尺寸 与前面某行完全一致
 *      → **推断**为拆分（只现算、不改存储，界面标「推断」）。
 *      只认**用户造的行**（`r-1-` 号，或来源行是 `r-1-` 号），AI 识别出的行不推断（不猜）。
 *   ④ 合计只显示（4+2=6），不校验、不存原数量。
 *
 * ══════════ 零件身份 partKey ══════════
 *   = 这个零件"代表行"的 rid（原行的 rid）。原行被删了也沿用这个号：
 *     只要还有一行活着，这个号就有效（轮廓绑定、排版找几何都认它，不会因删原行而断）。
 *   没拆过的行 partKey = 自己的 rid —— 与以前完全一样（单行行为零变化）。
 *
 * ══════════ 谁用 ══════════
 *   · producers（核对表/用料表/图片 rows）：给每行算 partKey 随行下发（下游拿不到整表）
 *   · contour/row-binding：同 partKey 的行合成一个零件再配对（mergePartRows）
 *   · 轮廓卡下拉 / 手动绑定 / 按行合成轮廓：都吃 mergePartRows 的结果
 *   · 排版：几何按 rid 找不到再按 partKey 找
 *   · 表格复制行：splitCopyOf
 */
import { COL, type ReviewRow } from "./reviewRows";
import { USER_ROW_PREFIX, rowIdOf, type TableRowSrc } from "../nodes/table/tableModel";
import { normalizeBox } from "./contour/algo/box";
import { parseQty } from "./contour/algo/aiRead";

/** 算零件身份需要的最小行形状（TableRowCard / ReviewRow / 图片 business.rows 都满足）*/
export type PartSourceRow = {
    rid: string;
    c: readonly string[];
    box?: unknown;
    splitOf?: string;
    src?: TableRowSrc;
};

export type RowPartInfo = {
    /** 零件身份（代表行 rid）*/
    partKey: string;
    /** 是按老数据规则推断出来的（界面标「推断」）*/
    inferred: boolean;
    /**
     * ★ 2026-11-25 **借来的文字框**：这一行的 box 是从别的行继承来的，不是它自己被识别出来的位置。
     *
     * 规则（用户定稿「box 只属于它被识别出来的那一行」）：
     *   同一个 box 出现在多行时，组内的**主人** = 第一条非用户造的行（AI/DXF 识别的）；没有则第一条。
     *   其余行里，**用户造的**（复制/插入/粘贴，见 isUserMadeRow）且**已成独立零件**（partKey = 自己）
     *   的行 → boxBorrowed = true。
     * 合并成同一零件的复制行不算（它和原行本就是一个零件，配对用的是合件后的代表行）。
     * 用途：自动配对时这类行**不用 box**（等同无框，留给手动绑定）；box 本身保留，点行照样亮框。
     */
    boxBorrowed: boolean;
};

/** 带零件身份的行（下游收到的形状；partKey/partInferred **不落盘**，只在派生路径上流动）*/
export type PartRow = ReviewRow & {
    partKey?: string;
    partInferred?: boolean;
    /** 见 RowPartInfo.boxBorrowed（同样不落盘，只在派生路径上流动）*/
    boxBorrowed?: boolean;
};

const cell = (row: PartSourceRow, col: number) => String(row.c?.[col] ?? "").trim();
/** 判"同一个零件"的三列：名称 + 子部件名称 + 尺寸 */
const sameIdentityCells = (a: PartSourceRow, b: PartSourceRow) =>
    cell(a, COL.name) === cell(b, COL.name) && cell(a, COL.subPart) === cell(b, COL.subPart) && cell(a, COL.size) === cell(b, COL.size);
/** 文字框键（规则 3 老数据推断：文字框 + sameIdentityCells 三列）*/
const boxKeyOf = (row: PartSourceRow) => {
    const box = normalizeBox(row.box);
    return box ? box.join(",") : "";
};
/** 用户造的行（复制/插入/粘贴）：自己是 r-1- 号，或它投影自一条 r-1- 行 */
const isUserMadeRow = (row: PartSourceRow) =>
    row.rid.startsWith(USER_ROW_PREFIX) || (rowIdOf(row.src) ?? "").startsWith(USER_ROW_PREFIX);

/**
 * 一张表（同一 rid 空间）里每行的零件身份。按表内顺序算，结果与顺序无关的部分是确定的。
 *
 * 规则（依次判，命中即停）：
 *   1. 有 splitOf 且原行还在：三列一致 → 归原行的零件；不一致 → 独立（自己的 rid）
 *   2. 有 splitOf 但原行已删：三列与同一 splitOf 的兄弟一致 → 沿用 splitOf；否则独立
 *   3. 没有 splitOf、是用户造的行、有文字框：与**前面**某行 文字框 + 三列（名称/子部件/尺寸）全同 → 推断归那行的零件
 *      ★ GB-16 P2：以前只比 文字框+子部件+尺寸、不比物料名称 → 换了料的复制行被并进原零件（料种都不同，
 *        进不了同一个桶）；现在与规则 1/2 同一个 sameIdentityCells 判据（check:boxborrow A7）。
 *   4. 其余：自己的 rid
 */
export function rowPartsOf(rows: readonly PartSourceRow[]): Map<string, RowPartInfo> {
    const byRid = new Map(rows.map((r) => [r.rid, r] as const));
    const out = new Map<string, RowPartInfo>();
    /** 已算过的行，供"与前面某行比"用（推断只往前找 → 原行总排在复制行前面）*/
    const earlier: PartSourceRow[] = [];
    for (const row of rows) {
        const own: RowPartInfo = { partKey: row.rid, inferred: false, boxBorrowed: false };
        let info = own;
        const splitOf = String(row.splitOf ?? "").trim();
        if (splitOf && splitOf !== row.rid) {
            const root = byRid.get(splitOf);
            if (root) {
                info = sameIdentityCells(row, root) ? { partKey: out.get(root.rid)?.partKey ?? root.rid, inferred: false, boxBorrowed: false } : own;
            } else {
                const sibling = earlier.find((r) => String(r.splitOf ?? "") === splitOf);
                info = !sibling || sameIdentityCells(row, sibling) ? { partKey: splitOf, inferred: false, boxBorrowed: false } : own;
            }
        } else if (!splitOf && isUserMadeRow(row)) {
            const key = boxKeyOf(row);
            const twin = key
                ? earlier.find((r) => boxKeyOf(r) === key && sameIdentityCells(r, row))
                : undefined;
            if (twin) info = { partKey: out.get(twin.rid)?.partKey ?? twin.rid, inferred: true, boxBorrowed: false };
        }
        out.set(row.rid, info);
        earlier.push(row);
    }

    /*
     * ★ 2026-11-25 借来的文字框（见 RowPartInfo.boxBorrowed）。
     * 单独一遍、与行序无关：主人按「非用户造优先，其次表内第一条」选，
     * 所以复制行被粘到原行上方、或用料表行序不同，都不会让复制行抢走 box。
     */
    const byBox = new Map<string, PartSourceRow[]>();
    for (const row of rows) {
        const key = boxKeyOf(row);
        if (!key) continue;
        const list = byBox.get(key);
        if (list) list.push(row);
        else byBox.set(key, [row]);
    }
    for (const group of byBox.values()) {
        if (group.length < 2) continue;
        const owner = group.find((r) => !isUserMadeRow(r)) ?? group[0];
        for (const row of group) {
            if (row === owner || !isUserMadeRow(row)) continue;
            const info = out.get(row.rid);
            if (!info || info.partKey !== row.rid) continue; // 已合并成同一零件 → 不算借
            out.set(row.rid, { ...info, boxBorrowed: true });
        }
    }
    return out;
}

/** 一个零件 = 同 partKey 的几行合在一起 */
export type MergedPart = {
    partKey: string;
    /** 合成后的"代表行"：rid = partKey，内容取代表行，数量 = 合计，文字框取第一个有框的 */
    row: PartRow;
    /** 组成它的行（表内顺序）*/
    rows: PartRow[];
    /** 每行数量（与 rows 同序；按 parseQty 口径，空 = 1）*/
    qtys: number[];
    total: number;
    /** 组里有推断出来的成员 */
    inferred: boolean;
};

/**
 * 把带 partKey 的行按零件合并（轮廓配对 / 下拉 / 手动绑定 / 按行合成轮廓**共用这一份**）。
 * 没有 partKey 的行按自己的 rid 当一个零件（= 以前的行为）。
 */
export function mergePartRows(rows: readonly PartRow[]): MergedPart[] {
    const order: string[] = [];
    const groups = new Map<string, PartRow[]>();
    for (const r of rows) {
        const key = String(r.partKey || r.rid);
        const list = groups.get(key);
        if (list) list.push(r);
        else {
            groups.set(key, [r]);
            order.push(key);
        }
    }
    return order.map((partKey) => {
        const members = groups.get(partKey)!;
        const rep = members.find((r) => r.rid === partKey) ?? members[0];
        const qtys = members.map((r) => parseQty(r.c?.[COL.qty]));
        const total = qtys.reduce((a, b) => a + b, 0);
        const box = (normalizeBox(rep.box) ? rep : members.find((r) => normalizeBox(r.box)))?.box;
        const c = (rep.c ?? []).slice();
        /* 只有真的合并了才改数量格；单行原样（空数量保持空，不把"空"写成 1）*/
        if (members.length > 1) c[COL.qty] = String(total);
        return {
            partKey,
            /* 代表行的 boxBorrowed 随行带出：合件组的代表行是原行（不借），独立的复制行自己就是代表行 */
            row: { rid: partKey, c, ...(box ? { box } : {}), partKey, ...(rep.boxBorrowed ? { boxBorrowed: true } : {}) },
            rows: members,
            qtys,
            total,
            inferred: members.some((r) => r.partInferred),
        };
    });
}

/** 按身份找零件：零件身份本身，或零件里某一行的 rid（老绑定指向的是某一行）都认 */
export function findPart(parts: readonly MergedPart[], rid: string): MergedPart | null {
    const id = String(rid ?? "").trim();
    if (!id) return null;
    return parts.find((p) => p.partKey === id) ?? parts.find((p) => p.rows.some((r) => r.rid === id)) ?? null;
}

/** 下拉/提示用的一句话：「×6（4+2，共 2 行）」；单行返回空串 */
export function partBreakdownText(part: Pick<MergedPart, "rows" | "qtys" | "total">): string {
    if (part.rows.length <= 1) return "";
    return `×${part.total}（${part.qtys.join("+")}，共 ${part.rows.length} 行）`;
}

/**
 * 复制一行（表格「复制行」的唯一构造）：整条沿用源行，只换身份，并记下拆分来源。
 *   · src 必须去掉（复制行是自有行，不是上游投影 —— 见 TableEditorCore.duplicateRow 的历史注释）
 *   · splitOf = 源行的**零件身份**：复制一条已拆过/推断过的行，仍指回最初那一行
 *     （源行若已改成独立零件，partKey 就是它自己 → 新行跟它走）
 */
export function splitCopyOf<R extends PartSourceRow>(source: R, rows: readonly PartSourceRow[], rid: string): R {
    const partKey = rowPartsOf(rows).get(source.rid)?.partKey ?? source.rid;
    const copy = { ...source, rid, c: [...source.c], splitOf: partKey } as R & { src?: unknown };
    delete copy.src;
    return copy;
}
