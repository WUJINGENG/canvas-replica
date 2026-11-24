// review-rows.ts —— 识别结果 → 核对表结构化行（唯一转换入口）
//
// 输入：后端识别任务 items[].rawText（模型输出的 JSON 文本）+ 任务 id
// 输出：ReviewRow[]，每行 = { rid, c[12], box?, edited? }
//
// 口径（全部来自原项目，已核实出处）：
//   · 模型只识别 6 列（类别/名称/子部件/尺寸/数量/工艺），后 6 列由系统补 → 填空
//   · 每行可能带 text_bbox：该条文字在图里的**归一化**外接框 [左,上,右,下]（0~1，相对整张图）
//     出处：CostPro-Backend-V2/src/config/recognitionPrompt.js 附加字段第 2 条
//   · 行 id（rid）规则抄 CostPro-AI/src/utils/rowId.js：
//       - 号发一次、永不换；重提取 = 全新数据（新任务 → 新 rid 空间）
//       - 唯一域必须含"页/任务身份"，否则不同会话同位置会撞号
//       本仓库：一图一节点，页身份 = **识别任务 id**（一次提取 = 一页）
//       AI 行：`r{ri}-p{taskKey}x{ri}`；用户复制行：`r-1-{随机5位}`
//   · 解析失败不抛错，返回空数组（卡片显示"待识别"），避免把节点打崩

/** 文字框类型（唯一 owner 在 tableModel 的 RowBox） */
export type ReviewRowBox = import("../nodes/table/tableModel").RowBox;

export type ReviewRow = {
    /** 永久行 id（发一次永不换；重提取换新） */
    rid: string;
    /**
     * 行的来源（**类型契约的一部分**，不是附加信息）。
     *   · 由上游原始数据带来的行：src = { nodeId: 来源节点, identity: 来源身份 }
     *   · 人工行 / 导入行 / 复制行：**没有 src** → 任何重算都不会删它
     * 与 tableModel.TableRowSrc 同形（那边是存储形态，这里是工作视图）。
     */
    src?: { nodeId: string; identity: string };
    /** 12 列单元格 */
    c: string[];
    /** 归一化定位框 [左,上,右,下]（0~1）；模型没给就没有这个字段。**它是行的一部分**：复制行要沿用、读写要一路带着 */
    box?: ReviewRowBox;
    /** 人工改过 */
    edited?: boolean;
    /**
     * ★ 2026-11-20 **人工改过的列下标**（行的一部分，与 box 同性质）。
     * 由 `TableRowCard.touched` 原样带出；材料补全保护这些列。
     * 以前存在节点级 `business.touchedColumns`（按 rid 索引的旁路表），
     * 删核对表重建/复制行换 rid 后会与行失联 → 手改被覆盖，已下沉到行上。
     */
    touched?: number[];
    /** ★ 2026-11-24 拆分来源（同表 rid），与 TableRowCard.splitOf 同义；见 business/rowParts.ts */
    splitOf?: string;
    /**
     * 来源指针（**只有用料表的行才有**）：指向"这行来自哪张核对表的哪一行"。
     * 作用：连体同步按它对齐（核对表改/删 → 用料表跟）；点行按它回溯高亮模板图；
     *      用料表改格按它回写核对表。核对表的行没有这个字段。
     */
    origin?: { reviewNodeId: string; rid: string };
};

/* ─────────────── 12 列表格定义：**全项目唯一来源** ───────────────
 * 为什么集中在这里：DXF 解析、AI 识别、核对表渲染、子部件规则**都按同一套列**读写单元格。
 * 之前列定义散在两处（核对表组件 + 老项目 AUTO_FILL_HEADERS，且两边顺序不同），
 * 改一处列就要同步改多处 —— 所以收成这一处，**下标由 key 派生**，不再手写 0/1/2/3。
 *
 * 顺序（**以下方 REVIEW_COLUMNS 为准**）：
 *   0类别 1名称 2子部件名称 3尺寸 4数量 5包板 6等份 7备注 8利用率 9单价 10拆分 11工艺
 * ⚠「工艺」必须在最后一列 —— 后面核算函数按这个顺序取值（用户口径 2026-11-02）。
 * ⚠ 本注释此前写着"5工艺 6包板…9利用率"，与 REVIEW_COLUMNS 实际顺序矛盾（已按代码订正）。
 *   子部件规则是按**表头关键词**定位列的（sub-part-rules 里的 findCol），顺序不同也正确；
 *   但所有读写下标必须一律走下面的 COL。
 */
export const REVIEW_COLUMNS = [
    // 列顺序 = **老项目（CostPro-AI）的 12 列口径**（`AIAssistant.jsx:224`）：
    // 类别 名称 子部件名称 尺寸 数量 包板 等份 备注 利用率 单价 拆分 **工艺**
    // 工艺必须放最后一列 —— 后面核算函数按这个顺序取值（用户口径 2026-11-02：顺序不能改，老项目就是这个）。
    { key: "category", zh: "类别", recognized: true },
    { key: "name", zh: "名称", recognized: true },
    { key: "subPart", zh: "子部件名称", recognized: true },
    { key: "size", zh: "尺寸", recognized: true },
    { key: "qty", zh: "数量", recognized: true },
    { key: "board", zh: "包板", recognized: false },
    { key: "portions", zh: "等份", recognized: false },
    { key: "remark", zh: "备注", recognized: false },
    { key: "utilization", zh: "利用率", recognized: false },
    { key: "unitPrice", zh: "单价", recognized: false },
    { key: "split", zh: "拆分", recognized: false },
    { key: "process", zh: "工艺", recognized: true },
] as const;

export type ReviewColumn = (typeof REVIEW_COLUMNS)[number];
export type ReviewColumnKey = ReviewColumn["key"];
export const REVIEW_COLUMN_COUNT = REVIEW_COLUMNS.length;

/** 列下标：由列定义派生（改顺序自动跟着变，不会有人忘了改常量） */
export const COL = Object.fromEntries(REVIEW_COLUMNS.map((column, index) => [column.key, index])) as Record<ReviewColumnKey, number>;

/** 给"按表头关键词定位列"的函数（子部件规则）用的表头 */
export const REVIEW_HEADERS: string[] = REVIEW_COLUMNS.map((column) => column.zh);

/** 识别/解析会填的 6 列（模型只输出这 6 列，其余系统补空） */
const FIELD_ORDER = REVIEW_COLUMNS.filter((column) => column.recognized).map((column) => column.key) as ReviewColumnKey[];

type MaterialLike = Record<string, unknown>;

function pickMaterials(parsed: unknown): MaterialLike[] {
    if (!parsed || typeof parsed !== "object") return [];
    const record = parsed as Record<string, unknown>;
    const list = record.materials ?? record.rows ?? record.items;
    if (Array.isArray(list)) return list.filter((item): item is MaterialLike => Boolean(item) && typeof item === "object");
    // 有些模型直接给数组
    if (Array.isArray(parsed)) return parsed.filter((item): item is MaterialLike => Boolean(item) && typeof item === "object");
    return [];
}

/**
 * rid 生成规则**唯一 owner 在 nodes/table/tableModel.ts**（这里只是转发，
 * 避免"同一套发号规则两个文件各写一份"——那是第二 owner 的开头）。
 *
 * 一次性发放、不推导、不补号：
 *   · ridOfTaskRow —— 只给 DXF 用（内容确定性，允许确定性号）
 *   · ridOfUserRow —— 用户造行（一次性随机）
 *   · 图片识别的行号**由后端 uuid 发放**，不在这里生成
 */
export { taskKeyOf, ridOfTaskRow, ridOfUserRow } from "../nodes/table/tableModel";
/* 本文件内部也要用这两个（re-export 不会把名字带进本文件作用域） */
import { taskKeyOf, ridOfTaskRow, normalizeBox } from "../nodes/table/tableModel";

/**
 * 模型给的 text_bbox → 归一化框。
 * **校验规则唯一实现在 tableModel.normalizeBox**（clamp 到 0~1 + 丢弃空框/反向框），
 * 这里只做转发 —— 两处各写一份校验，迟早一处松一处严。
 */
export function boxFromRaw(raw: unknown): ReviewRowBox | undefined {
    return normalizeBox(raw);
}
/** 从一段 rawText 解析出结构化行 */
/**
 * 从一段 rawText 解析出结构化行。
 *
 * 行号（rid）来源优先级（2026-11-02 改造，行身份从"推导"改为"发放"）：
 *   ① `rowUids[n]` —— **后端识别时给每一行发的 uuid**（随机、全局唯一、永不变）。
 *      这是唯一可信的行身份：多图任务不会撞号，编辑/排序/拖动都不影响。
 *   ② 没有 rowUids（老数据/直接调用）→ 回退"任务+下标"派生。仅为兼容，不再用于新数据。
 */
export function rowsFromRawText(rawText: string, taskId = "", rowUids: readonly string[] = []): ReviewRow[] {
    const text = String(rawText || "").trim();
    if (!text) return [];
    let parsed: unknown = null;
    try {
        parsed = JSON.parse(text);
    } catch {
        // 兜底：从文本里截第一个 { 到最后一个 }
        const start = text.indexOf("{");
        const end = text.lastIndexOf("}");
        if (start >= 0 && end > start) {
            try {
                parsed = JSON.parse(text.slice(start, end + 1));
            } catch {
                return [];
            }
        } else {
            return [];
        }
    }
    return pickMaterials(parsed).map((material, rowIndex) => {
        const c = new Array<string>(REVIEW_COLUMN_COUNT).fill("");
        FIELD_ORDER.forEach((field, index) => {
            const value = material[field];
            c[index] = value === null || value === undefined ? "" : String(value);
        });
        const box = boxFromRaw(material.text_bbox);
        // 优先用后端发的 uuid；缺失才回退下标派生（兼容）
        const issued = typeof rowUids?.[rowIndex] === "string" ? rowUids[rowIndex] : "";
        const rid = issued || ridOfTaskRow(taskId, rowIndex);
        return { rid, c, ...(box ? { box } : {}) };
    });
}

/** 从识别任务 items 汇总所有行（多图：每项都带自己的 rowUids，行身份不会互相撞） */
export function rowsFromRecognition(items: unknown, taskId = ""): ReviewRow[] {
    if (!Array.isArray(items)) return [];
    const rows: ReviewRow[] = [];
    for (const item of items) {
        const record = item as { rawText?: string; rowUids?: unknown };
        const rawText = record?.rawText;
        if (typeof rawText !== "string") continue;
        const rowUids = Array.isArray(record?.rowUids) ? (record.rowUids as string[]) : [];
        rows.push(...rowsFromRawText(rawText, taskId, rowUids));
    }
    return rows;
}

/**
 * 旧数据规范化（幂等）：历史节点里 reviewRows 是 string[][]，没有 rid/box。
 * · 已有 rid → 原样保留（一个字节都不动）
 * · 缺 rid   → 用 fallbackKey + 行下标补发（稳定，不随内容变）
 * · 缺 box   → 不写字段
 * fallbackKey：节点 id 前 8 位（老数据没有 taskId）
 */
export function normalizeReviewRows(raw: unknown, fallbackKey: string): ReviewRow[] {
    if (!Array.isArray(raw)) return [];
    const seed = taskKeyOf(fallbackKey);
    return raw.map((row, index) => {
        // 已经结构化
        if (row && typeof row === "object" && !Array.isArray(row) && Array.isArray((row as ReviewRow).c)) {
            const record = row as ReviewRow;
            const rid = typeof record.rid === "string" && record.rid ? record.rid : `r${index}-p${seed}x${index}`;
            const box = record.box ? boxFromRaw(record.box) : undefined;
            return { ...record, rid, ...(box ? { box } : {}) };
        }
        // 旧结构 string[]
        const c = Array.isArray(row) ? (row as unknown[]).map((cell) => (cell === null || cell === undefined ? "" : String(cell))) : [];
        return { rid: `r${index}-p${seed}x${index}`, c };
    });
}

/**
 * 构造「外形空内孔」尺寸串（cm，与源项目 units.js 的 formatSizeCm 同口径）。
 * DXF「算空余」写回核对表尺寸列时调用 —— 串形如 `41*46.5空25*24`。
 *
 * 放这里（纯模块）而不是组件文件里：数据同步层 sync.ts 要用它，
 * 数据层不该反向依赖组件（reviewNode.tsx）。
 * 内部先 split("空")[0] 取外形再拼，重复调用不会产生「…空…空…」叠加 → 幂等。
 */
export function sizeWithWaste(mainSize: string, wasteWMm: number, wasteHMm: number): string {
    const cm = (mm: number) => String(Math.round((mm / 10) * 10) / 10);
    const base = String(mainSize || "").split("空")[0];
    if (!wasteWMm || !wasteHMm) return base;
    return `${base}空${cm(wasteWMm)}*${cm(wasteHMm)}`;
}
