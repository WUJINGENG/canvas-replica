/**
 * 多维表格正文模型 —— 全部公式来自反编译源码，函数名对应注释行号：
 *   · nP(l)  L31218：表格配置归一化（列/行/格上限、列名修正、输入列补齐）
 *   · _l(l,i,isInput,fixed) L58306：列宽（存宽≥64→min(1600)；输入 112；输出自适应）
 *   · kb(l)  L58326：表宽 = Σ输入列宽 + Σ输出列宽 + 44
 *   · LI(l)  L58370：内容尺寸（宽 max(280, 表宽+2)；高 38 + Σ行高 + 2）
 *   · TL(l)  L58390：可滚 = 内容高 > 卡高 + 1
 *   · jX(cfg) L31166：自动行高 min/max（clamp 32..1200，默认 44/240）
 */
import type { NodeModel } from "../nodeModel";

export const TABLE_MIN_OUTPUT_COL_WIDTH = 132; // bbe（L39601）

/**
 * 表格**默认列宽**（按列序；超出长度的列用 DEFAULT_TABLE_COL_WIDTH_FALLBACK）。
 *
 * ★ 为什么收在这里：核对表与用料表必须长得一样（用户口径 2026-11-09）。
 *   以前核对表有自己一套（reviewTable.REVIEW_COLUMN_WIDTHS），用料表没有 →
 *   兜底成 240px，于是"用料表全屏很宽、核对表很紧凑"。现在只有这一份。
 */
export const DEFAULT_TABLE_COLUMN_WIDTHS = [64, 96, 132, 116, 64, 64, 64, 128, 64, 64, 64, 96];
/** 超出一览表长度的列（用户自加列）用这个宽度 */
export const DEFAULT_TABLE_COL_WIDTH_FALLBACK = 96;
export const TABLE_EXTRA_WIDTH = 44;         // t$（L39601）
export const TABLE_HEAD_HEIGHT = 38;         // wbe（L39601）
export const TABLE_EMPTY_ROWS_HEIGHT = 44;   // kbe（L39601）
export const TABLE_MAX_COLUMNS = 200;        // ek
export const TABLE_MAX_ROWS = 5000;          // tk
export const TABLE_MAX_CELL_CHARS = 20000;   // V0

/**
 * 行卡片 —— **一行的完整身份**（2026-11-07 换血：原先是 rows + rowRids 两个平行数组）。
 *
 * 为什么换：平行数组靠"第几行"对齐，任何一处漏写/插行/删行就静默错位
 * （实证：tableOps.writeShape 删行时 rows 少一行、rowRids 还是老长度 → 立即错位）。
 * 卡片把"内容 + 身份"焊在一个对象上 —— 行怎么挪都不会散，**结构上不可能错位**。
 *
 * 作用域：**表内唯一**即可，不需要全局唯一。
 *   定位一行用 `nodeId + rid` 组合（节点 id 在复制画布时会被后端重映射），
 *   所以 rid 可以短（`r0-pABCx0` / `r-1-k3f9a`），不必上 UUID。
 */
/**
 * 文字框：模型给的 text_bbox 归一化后 [左,上,右,下]（0~1，相对整张图）。
 * 只有"图片识别"产出的行才有；DXF 行 / 人工行没有这个字段。
 */
export type RowBox = [number, number, number, number];

/**
 * 行的**来源** —— 这一行的内容是哪份原始数据带来的。
 *
 * 定义（与 flow/source.ts 的 FlowSource 一一对应）：
 *   · nodeId   ：产出这份原始数据的节点（断线撤销、高亮定位都靠它）
 *   · identity ：那份原始数据自己的身份（图片=附件路径 / 图纸=sha256 / 表格行=来源行 rid）
 *
 * 没有 src 的行 = **人工行**（用户手输 / 导入 / 复制出来的独立行）：
 * 它们不是任何上游带来的，所以**永远不会被重算删除**。
 */
export type TableRowSrc = {
    nodeId: string;
    /**
     * 来源行的**语义身份**（= 上游 producer 给的 source.identity）。
     * ★ 2026-11-15：判据只比 `nodeId + rowId`，**不再比拼好的字符串**。
     */
    rowId?: string;
    /**
     * 兼容字段：历史数据里存的是 `<nodeId>|<rowId>` 整串（老判据拿它直接比）。
     * 现在它只是**派生显示/落盘**用；判据一律走 rowKeyOf(nodeId, rowId)。
     */
    identity: string;
};

/**
 * ★ 2026-11-15：**行身份键的唯一拼接函数**。
 *
 * 为什么必须有（真实事故）：投影行的"来源还在吗"原来是拿**拼好的字符串**互相比 ——
 *   生成侧 `live.add(`${fromNodeId}|${identity}`)`、判据侧 `live.has(src.identity)`。
 *   于是拼接规则一变（11-14：DXF 从 `dxf-<序号>` 改成 `<rid>`），
 *   **全部老行都判成"来源断了"被删**，用户在核对表手改的内容跟着丢（用户实测：昨天的数据今天打开没了）。
 *
 * 现在：判据比的是 `nodeId` + `rowId` 两个**语义字段**，字符串只是它们的派生形式。
 *   以后拼接格式怎么改都不影响判据 —— 因为没人再拿格式比。
 *   格式定义只在这里出现一次，两侧共用。
 */
export function rowKeyOf(nodeId: string, rowId: string): string {
    return `${nodeId}|${rowId}`;
}

/**
 * ★ 2026-11-15：**唯一的反解**（与 rowKeyOf 成对）。
 *
 * 为什么必须收成一处：全项目有 3 份各自 `indexOf("|") + slice` 的拆法
 *   （`flow/commit.ts:32-38`、`business/sheet.ts:26-34`、`flow/derivers/sheet.ts:93`）。
 *   拼接规则一变，这三处就各自用各自的老理解去拆 → 有的能拆、有的拆错。
 *   现在：格式定义（rowKeyOf）与格式解析（rowKeyParse）都在本文件，别处只调用。
 *
 * 拆不出来返回 null（调用方按"无来源"处理，**不猜**）。
 */
export function rowKeyParse(key: string): { nodeId: string; rowId: string } | null {
    const s = String(key ?? "");
    const bar = s.indexOf("|");
    if (bar <= 0) return null;
    const nodeId = s.slice(0, bar);
    const rowId = s.slice(bar + 1);
    return nodeId && rowId ? { nodeId, rowId } : null;
}

/**
 * 从 src 拿语义 rowId：**优先字段，其次反解 identity**。
 *
 * 老数据只有 identity（没有 rowId）时走反解；
 * 两者都拿不到返回 null，调用方按"来源不明"处理，不回写、不猜。
 */
export function rowIdOf(src: TableRowSrc | undefined): string | null {
    if (!src) return null;
    if (src.rowId) return src.rowId;
    return rowKeyParse(src.identity)?.rowId ?? null;
}

export type TableRowCard = {
    /** 行身份（表内唯一；一次性发放，规则见 ridOfTaskRow / ridOfUserRow） */
    rid: string;
    /** 行内容（列数与 columns 对齐） */
    c: string[];
    /**
     * 来源（可选）：缺省 = 人工行。
     * ★ 这是**类型契约的一部分**：读函数必须原样带出来，不许挑字段。
     */
    src?: TableRowSrc;
    /**
     * 文字框（可选）—— **行的一部分，不是额外信息**：
     * 复制行要一并沿用，写盘/读盘要一路带着，否则"点行高亮原图"就定位不到。
     */
    box?: RowBox;
    /**
     * ★ 2026-11-20 **人工改过的列下标**（行的一部分，与 box 同性质）。
     *
     * 为什么必须放在行上，而不是节点级的 `Record<rid, number[]>`：
     *   那个旁路表按 rid 索引，一旦「行还在、节点没了」（删核对表重建、
     *   复制行换新 rid、复制画布重映射 rid、撤销恢复旧节点），
     *   标记就跟行对不上 → 材料补全把人工改过的列重新覆盖。
     *   放在行上后：所有搬运都是整行浅拷贝，标记自动跟随，不漂移。
     *
     * 语义：这些列是用户手打的，材料补全**一个字都不许动**（见 material-rules）。
     */
    touched?: number[];
    /**
     * ★ 2026-11-24 **拆分来源**：这行是从哪一行（同表 rid）拆出来的（复制行时写，见 business/rowParts.ts）。
     *   与 box/touched 同性质 —— 行的一部分，所有搬运整行带着；派生到下游表时换成下游的 rid 空间
     *   （derivers/sheet.ts）。零件身份由它**现算**（rowPartsOf），本字段只记血缘、不记"是不是同件"。
     */
    splitOf?: string;
    /**
     * @deprecated 旧口径（来源指针），已由 src 取代。
     * 保留只为读老数据时不炸；新写入一律写 src，读到 origin 时按 src 兜底解释。
     */
    origin?: { reviewNodeId: string; rid: string };
};

export type TableConfig = {
    kind?: string;
    version?: number;
    columns: string[];
    /**
     * 视图投影：纯内容二维。**所有渲染/量尺/LLM 读取方用这个**（形状与以前完全一致，
     * 所以他们一行都不用改）。它是 rowCards 的投影，与 rowCards 严格同长同序。
     */
    rows: string[][];
    /** 存储真相：与 rows 严格一一对应（同长、同序）。写入层只认它 */
    rowCards: TableRowCard[];
    columnWidths?: (number | string)[];
    inputColumnWidths?: (number | string)[];
    rowHeights?: (number | string)[];
    selectedRows?: number[];
    mergedGroups?: unknown[];
};

/* ══════════ 行身份（rid）生成规则 —— 全项目唯一实现 ══════════
 * reviewRows.ts 从这里 re-export（保持既有 import 不变），别处不许自己拼 rid。
 */

/**
 * 种子 → 8 位域标识（djb2 哈希）。
 *
 * ★ 2026-11-07 改哈希（原先是"删掉非字母数字后取前 8 位"）：
 *   新口径要求种子带上画布标识（`${canvasId}|${来源}`），而"取前 8 位"会让
 *   **同一画布的 uuid 前缀吃掉全部 8 位** → 同画布不同图纸得到同一个域 → 行号撞车。
 *   哈希让整串参与运算，任意两位不同都会散开。
 *
 * 确定性：同一输入永远同一输出（所以同一来源重复同步，行身份不变）。
 */
export function taskKeyOf(taskId: string): string {
    const s = String(taskId || "");
    if (!s) return "notask";
    let h = 5381;
    for (let i = 0; i < s.length; i += 1) {
        // djb2：h * 33 + c（>>> 0 保证 32 位无符号）
        h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
    }
    return h.toString(36).padStart(7, "0").slice(0, 8);
}

/**
 * AI/DXF 行号：**确定性** —— 同一任务同一行永远同一个号。
 * 所以同一份图纸重复同步，行的身份不变（下游引用不会断）。
 */
export function ridOfTaskRow(taskId: string, rowIndex: number): string {
    return `r${rowIndex}-p${taskKeyOf(taskId)}x${rowIndex}`;
}

/** 用户造的行号前缀（插入 / 复制 / 粘贴补行）。rowParts 靠它认"用户造的行"，与发号同一个常量 */
export const USER_ROW_PREFIX = "r-1-";

/** 用户造的行号（插入 / 复制 / 粘贴补行）：随机尾段，且避开已用集合 */
export function ridOfUserRow(existing?: Iterable<string>): string {
    const seen = new Set(existing || []);
    let id = "";
    do {
        id = `${USER_ROW_PREFIX}${Math.random().toString(36).slice(2, 7)}`;
    } while (seen.has(id));
    return id;
}

/* ══════════ 行卡片工厂 —— 所有"行诞生"的唯一入口 ══════════
 * 纪律：行一诞生就在**出生地**发号（插入 / 粘贴 / 复制 / 同步 / AI 写入都调这里）。
 * 别处不许自己拼 { rid, c } —— 拼漏一次就是身份错位。
 */

/** 用户造的新行（插入行 / 复制行 / 粘贴补行）：随机号，避开已用集合 */
export function newUserRow(columns: readonly string[], existing: Iterable<string> = [], cells: readonly string[] = []): TableRowCard {
    return {
        rid: ridOfUserRow(existing),
        c: columns.map((_c, i) => String(cells[i] ?? "")),
    };
}

/**
 * DXF 解析造的行：**确定性号**（种子 = 图纸指纹，行号参与）。
 *
 * 为什么这里允许确定性（全项目唯一允许的地方）：
 *   DXF 是**前端纯函数解析** —— 同一份文件 + 同一解析器版本 → 输出逐字一致，
 *   所以"重复解析得到同一批号"不会让号换主人（不存在漂移）。
 *
 * ⚠ 图片识别**不许**走这里：模型产内容是**不确定的**（排法/行数每次可能不同），
 *   必须用后端下发的一次性 uuid（`items[].rowUids`）。判据见 docs/数据归属规范.md。
 */
export function newTaskRow(columns: readonly string[], taskId: string, rowIndex: number, cells: readonly string[] = []): TableRowCard {
    return {
        rid: ridOfTaskRow(taskId, rowIndex),
        c: columns.map((_c, i) => String(cells[i] ?? "")),
    };
}

export function protocolParamsOf(node: NodeModel): Record<string, unknown> {
    return ((node.params as Record<string, unknown> | undefined)?.protocolParams ?? {}) as Record<string, unknown>;
}

/**
 * 文字框归一化（**全项目唯一校验实现**，口径与源项目 boxFromRaw 逐字一致）：
 *   ① 必须正好 4 个有限数字；
 *   ② **先 clamp 到 0~1**（模型偶尔给 1.02 这种越界值 —— 夹回来还是可用框，直接丢反而丢信息）；
 *   ③ 再判"空框 / 反向框"：宽或高 ≤ 0.001 一律丢弃（**错框比没框更糟**，这是源项目原话）。
 * 不合法 = "没有这个字段"，绝不猜一个框出来。
 */
export function normalizeBox(raw: unknown): RowBox | undefined {
    if (!Array.isArray(raw) || raw.length !== 4) return undefined;
    const nums = raw.map((v) => Number(v));
    if (nums.some((n) => !Number.isFinite(n))) return undefined;
    const c = (n: number): number => Math.min(Math.max(n, 0), 1);
    const box: RowBox = [c(nums[0]), c(nums[1]), c(nums[2]), c(nums[3])];
    if (box[2] - box[0] <= 0.001 || box[3] - box[1] <= 0.001) return undefined;
    return box;
}
/**
 * 等价 nP(l)：取表格配置并做与源码一致的最小归一化（列/行/格上限、列名兜底）。
 *
 * 【2026-11-07 卡片化 + 零兜底口径（用户裁定）】
 *   铁律：**号只有一种来源 —— 一次性发放的 UUID/随机号；不许推导、不许补号。**
 *     · 行一律读 `rowCards`（内容 + 身份一体的唯一真相），`rows` 只是它的投影；
 *     · **无号的行 = 非法数据 → 直接丢弃**（不派生 m-{i}、不猜）；
 *     · **重复号 = 非法数据 → 只保留第一条，后来的丢弃**（唯一性优先于"尽量不丢数据"）；
 *     · 只有老式 `rows`、没有 `rowCards` 的节点 → **空表**（老数据不管，不迁移、不派生）；
 *     · 纯函数：不修改节点里的对象。
 *   为什么这么硬：任何"推导出来的号"都依赖输入（行号/任务/来源），输入一变号就换主人，
 *   而且是静默的 —— 这就是之前漂移的根。宁可少一行可见的数据，也不要一行指错人的数据。
 */
export function tableConfigOf(node: NodeModel): TableConfig {
    const raw = protocolParamsOf(node).table as Record<string, unknown> | undefined;
    const fromData = node.data as unknown as { columns?: string[]; rowCards?: unknown[] } | undefined;
    const usable = (cand: Record<string, unknown> | undefined): boolean =>
        !!cand && Array.isArray(cand.columns) && Array.isArray(cand.rowCards);
    const src: Record<string, unknown> = usable(raw)
        ? raw!
        : usable(fromData as unknown as Record<string, unknown>)
          ? (fromData as unknown as Record<string, unknown>)
          : { columns: [], rowCards: [] };

    const columns = (src.columns as unknown[])
        .slice(0, TABLE_MAX_COLUMNS)
        .map((c) => String(c ?? "").trim() || "未命名列");
    const normalizeCells = (cells: unknown[]): string[] =>
        columns.map((_x, i) => String((cells as unknown[])[i] ?? "").slice(0, TABLE_MAX_CELL_CHARS));

    const rawCards = Array.isArray(src.rowCards) ? (src.rowCards as unknown[]) : [];
    const rowCards: TableRowCard[] = [];
    const used = new Set<string>();
    for (const card of rawCards.slice(0, TABLE_MAX_ROWS)) {
        const o = card && typeof card === "object" ? (card as { rid?: unknown; c?: unknown }) : {};
        const rid = String(o.rid ?? "").trim();
        if (!rid) continue;                 // 无号行：非法，丢弃（不补号）
        if (used.has(rid)) continue;        // 重复号：非法，丢弃后来的（唯一性优先）
        used.add(rid);
        const box = normalizeBox((card as { box?: unknown }).box);
        /**
         * ★ 2026-11-08：origin 必须**读出来保留**。
         *   它是"这行从哪张表哪一行来的"来源指针；用料表的连体同步靠它判"派生行"。
         *   sheetRowSource 文件头写明「读的时候保留、写的时候也保留，否则连体同步立刻失效」，
         *   而这里以前只搬 rid/c/box → 读一次就丢 → 派生行被判成人工行 → 内容永不更新。
         */
        const srcRaw = (card as { src?: unknown }).src;
        const src =
            srcRaw && typeof srcRaw === "object"
                ? {
                      nodeId: String((srcRaw as { nodeId?: unknown }).nodeId ?? ""),
                      identity: String((srcRaw as { identity?: unknown }).identity ?? ""),
                      /*
                       * ★ 2026-11-15：`rowId` 必须一起带出来。
                       *   本函数一直是"挑字段"的写法 —— 上面注释就写着当年丢过 src/box 的教训。
                       *   这次加语义字段 rowId 时我又漏了它：读一次就丢，
                       *   判据退回比 identity 整串，等于白改（断言抓到）。
                       *   规则：**src 加字段，这里必须同步加**，不许漏。
                       */
                      ...(((srcRaw as { rowId?: unknown }).rowId ?? "") !== ""
                          ? { rowId: String((srcRaw as { rowId?: unknown }).rowId) }
                          : {}),
                  }
                : undefined;
        const originRaw = (card as { origin?: unknown }).origin;
        const origin =
            originRaw && typeof originRaw === "object"
                ? {
                      reviewNodeId: String((originRaw as { reviewNodeId?: unknown }).reviewNodeId ?? ""),
                      rid: String((originRaw as { rid?: unknown }).rid ?? ""),
                  }
                : undefined;
        /*
         * ★ 2026-11-20：`touched`（手改过的列）同样必须读出来保留。
         *   本函数是**挑字段**写法（上面 src/box/origin 都栽过同一个坑），
         *   新加的字段不在这里搬一次 → 读一次就丢 → 材料补全把手改列重新覆盖。
         *   ⚠ 规则：**行上加字段，这里必须同步加**（顺序：rid → c → box → touched → splitOf → src → origin）。
         */
        const touchedRaw = (card as { touched?: unknown }).touched;
        const touched = Array.isArray(touchedRaw)
            ? touchedRaw.map((n) => Number(n)).filter((n) => Number.isFinite(n) && n >= 0)
            : undefined;
        rowCards.push({
            rid,
            c: normalizeCells(Array.isArray(o.c) ? o.c : []),
            ...(box ? { box } : {}),
            ...(touched && touched.length ? { touched } : {}),
            /* ★ 2026-11-24 拆分来源（同上，挑字段写法必须同步加）*/
            ...(typeof (card as { splitOf?: unknown }).splitOf === "string" && (card as { splitOf: string }).splitOf.trim()
                ? { splitOf: (card as { splitOf: string }).splitOf.trim() }
                : {}),
            ...(src && src.nodeId && src.identity ? { src } : {}),
            ...(origin && origin.reviewNodeId && origin.rid ? { origin } : {}),
        });
    }

    return {
        kind: "table",
        version: 1,
        columns,
        rows: rowCards.map((card) => card.c),
        rowCards,
        columnWidths: src.columnWidths as (number | string)[] | undefined,
        inputColumnWidths: src.inputColumnWidths as (number | string)[] | undefined,
        rowHeights: src.rowHeights as (number | string)[] | undefined,
        selectedRows: Array.isArray(src.selectedRows) ? (src.selectedRows as number[]) : [],
        mergedGroups: Array.isArray(src.mergedGroups) ? (src.mergedGroups as unknown[]) : [],
    };
}

/** 等价 Kn(l)：输入通道（tableInputChannels） */
export function inputChannelsOf(node: NodeModel): { id: string; items: unknown[] }[] {
    const e = protocolParamsOf(node).tableInputChannels;
    if (!Array.isArray(e)) return [];
    return e.filter(
        (g): g is { id: string; items: unknown[] } =>
            !!g && typeof g === "object" && typeof (g as { id?: string }).id === "string" && Array.isArray((g as { items?: unknown[] }).items),
    );
}

function storedWidth(arr: (number | string)[] | undefined, i: number): number | null {
    const v = Number(arr?.[i]);
    return Number.isFinite(v) && v >= 64 ? Math.min(1600, v) : null;
}

/** 等价 _l(l, index, isInput, fixed)：列宽 */
export function columnWidth(node: NodeModel, index: number, isInput: boolean, fixed = false): number {
    const cfg = tableConfigOf(node);
    const stored = storedWidth(isInput ? cfg.inputColumnWidths : cfg.columnWidths, index);
    if (stored !== null) return stored;
    /**
     * 全屏/固定模式：没有存过列宽时用**统一默认列宽**（不再一律 240）。
     * 240 会让用料表／未存列宽的核对表显得很宽，与"紧凑 12 列"的观感不一致。
     */
    if (fixed) {
        return isInput ? 112 : (DEFAULT_TABLE_COLUMN_WIDTHS[index] ?? DEFAULT_TABLE_COL_WIDTH_FALLBACK);
    }
    if (isInput) return 112;
    const inputTotal = inputChannelsOf(node).reduce((acc, _c, i) => acc + columnWidth(node, i, true), 0);
    const storedOutputTotal = (cfg.columnWidths ?? []).reduce((acc: number, v) => {
        const n = Number(v);
        return acc + (n >= 64 ? Math.min(1600, n) : 0);
    }, 0);
    const autoColumns = cfg.columns.filter((_, i) => !(Number(cfg.columnWidths?.[i]) >= 64)).length;
    return Math.max(
        TABLE_MIN_OUTPUT_COL_WIDTH,
        (node.w - inputTotal - storedOutputTotal - TABLE_EXTRA_WIDTH - 2) / Math.max(1, autoColumns),
    );
}

/** 等价 kb(l)：表宽 */
export function tableWidth(node: NodeModel, fixed = false): number {
    const output = tableConfigOf(node).columns.reduce((acc, _c, i) => acc + columnWidth(node, i, false, fixed), 0);
    const input = inputChannelsOf(node).reduce((acc, _c, i) => acc + columnWidth(node, i, true, fixed), 0);
    return output + input + TABLE_EXTRA_WIDTH;
}

/** 等价 jX(cfg)：自动行高上下限 */
export function autoRowHeightLimits(node: NodeModel): { min: number; max: number } {
    const cfg = tableConfigOf(node) as TableConfig & { minRowHeight?: number; maxRowHeight?: number };
    const clamp = (v: unknown, fallback: number) =>
        typeof v === "number" && Number.isFinite(v) ? Math.round(Math.max(32, Math.min(1200, v))) : fallback;
    const min = clamp(cfg.minRowHeight, 44);
    return { min, max: Math.max(min, clamp(cfg.maxRowHeight, 240)) };
}

/** 等价 LI(l)：内容尺寸（行高合计由 measure.ts 提供） */
export function contentSize(node: NodeModel, totalRowHeight: number, hasRows: boolean): { width: number; height: number } {
    return {
        width: Math.max(280, tableWidth(node) + 2),
        height: TABLE_HEAD_HEIGHT + (hasRows ? totalRowHeight : TABLE_EMPTY_ROWS_HEIGHT) + 2,
    };
}

/** 等价 TL(l)：是否需要滚动 */
export function isTableScrollable(node: NodeModel, contentHeight: number): boolean {
    return contentHeight > node.h + 1;
}

/** 单元格绑定（源码 YI 返回的 item） */
export type CellBinding = { type?: "media" | "text" | string; text?: string; nodeId?: string; media?: unknown } | null;

/** 等价 od(l)：tableInputCellOverrides（只留合法对象） */
export function cellOverridesOf(node: NodeModel): Record<string, unknown> {
    const a = protocolParamsOf(node).tableInputCellOverrides;
    if (!a || typeof a !== "object" || Array.isArray(a)) return {};
    return Object.fromEntries(
        Object.entries(a as Record<string, unknown>).filter(([, v]) => v && typeof v === "object" && !Array.isArray(v)),
    );
}

/** 等价 Ol(chId,row)：cell:<encodeURIComponent(chId)>:<row> */
export function cellKeyOf(channelId: string, row: number): string {
    return `cell:${encodeURIComponent(channelId)}:${row}`;
}

/** 等价 YI(l,ch,row)：先查覆盖表，再用通道 items（sequence 按下标，否则 clamp 到最后一项） */
export function cellBindingOf(node: NodeModel, chIndex: number, row: number): CellBinding {
    const ch = inputChannelsOf(node)[chIndex];
    if (!ch) return null;
    const override = cellOverridesOf(node)[cellKeyOf(ch.id, row)] as { item?: CellBinding } | undefined;
    if (override) return override.item ?? null;
    const items = ch.items ?? [];
    if (!items.length) return null;
    const mode = (ch as { mode?: string }).mode;
    return (mode === "sequence" ? items[row] : items[Math.min(row, items.length - 1)]) as CellBinding;
}

/** 等价 Eu(l,ch,row)：媒体格判定 */
export function isMediaCell(node: NodeModel, chIndex: number, row: number): boolean {
    const b = cellBindingOf(node, chIndex, row);
    if (!b || b.type !== "media") return false;
    if (b.media) return true;
    return (node.inputs ?? []).some((g) => (g as { nodeId?: string }).nodeId === b.nodeId);
}

/** 等价 Rp(l,ch,row)：文本输出（非 text 返回空串） */
export function textOutputOf(node: NodeModel, chIndex: number, row: number): string {
    const b = cellBindingOf(node, chIndex, row);
    return b?.type === "text" ? String(b.text ?? "") : "";
}

/** 批量起始行（源码 Pb L59641） */
export function batchStartRowOf(node: NodeModel): number {
    return Math.max(1, Math.floor(Number(protocolParamsOf(node).tableBatchStartRow) || 1));
}

/** 并发数（源码 _1 L59634，上限 Yp=20） */
export const TABLE_BATCH_MAX_CONCURRENCY = 20;
export function batchConcurrencyOf(node: NodeModel): number {
    const n = Math.floor(Number(protocolParamsOf(node).tableBatchConcurrency) || 1);
    return Number.isFinite(n) ? Math.max(1, Math.min(TABLE_BATCH_MAX_CONCURRENCY, n)) : 1;
}

/** 手动选择模式（源码 za L59644） */
export function isBatchManual(node: NodeModel): boolean {
    return protocolParamsOf(node).tableBatchManualSelection === true;
}

export type BatchRow = { rowNumber: number; text: string; media: unknown[] };

/** 预览行（源码 Ll L59694）：手动模式取选中行，否则取 rowNumber >= 起始行；都要求有媒体或文本 */
export function batchRowsOf(node: NodeModel): BatchRow[] {
    const cfg = tableConfigOf(node);
    const rows: BatchRow[] = cfg.rows.map((row, i) => ({
        rowNumber: i + 1,
        text: row.join(" "),
        media: [],
    }));
    const picked = isBatchManual(node) ? rows : rows.filter((r) => r.rowNumber >= batchStartRowOf(node));
    return picked.filter((r) => r.media.length > 0 || !!r.text);
}

/** 是否并发行（源码 nx L59705） */
export function isConcurrentRow(node: NodeModel, rowNumber: number): boolean {
    const rows = batchRowsOf(node);
    const idx = rows.findIndex((r) => r.rowNumber === rowNumber);
    return idx >= 0 && idx < batchConcurrencyOf(node);
}

/** 该行媒体（源码 A1 L59715）：inputs + row.media 按 nodeId 去重 */
export function batchMediaOf(node: NodeModel, row: BatchRow): unknown[] {
    const all = [...(node.inputs ?? []), ...row.media] as { nodeId?: string }[];
    return all.filter((o, i, arr) => arr.findIndex((c) => c.nodeId === o.nodeId) === i);
}
