/**
 * transformModel.ts —— 7 种变换的执行层（**纯函数，逐字移植**）
 *
 * 来源：CostPro-AI/src/labor-test/costingTransform.js L226-487 + L415-453
 *
 * 数据形状：`Table1Data = string[][]`，第 0 行是表头，之后每行 11~12 个值。
 *   这就是引擎输入表（bom/table1.ts 的 table1Of 产物）—— 所以变换可以工作在它上面，
 *   算法一行不用改；我们只在两端做形状转换（rows → table1 → rows）。
 *
 * 唯一改动：源项目写 `r[5]`，我们写 `r[COL.board]`（reviewRows.ts 的唯一列定义）。
 *   两边的列顺序已核对逐位一致（我们只多 index 11「工艺」）。
 *
 * ⚠ 数量规则（源注释原文）：**数量 ÷ 组件数 = 每个组件的需求量**，所有变换保持它不变。
 */
import { COL, REVIEW_HEADERS } from "../reviewRows";
/* 物料描述 = 备注解析出来的那把"桶键"的第三段（唯一实现，不在此重写规则）*/
import { materialKindOf, parseRemarkParams, materialDescOf } from "../layout/materialRules";
import {
    splitSpecs,
    sortSpecs,
    expandSpecList,
    removeSpecFrom,
    joinLenBase,
    trim,
    round2,
} from "./transformSpec";

/** 引擎输入表（第 0 行表头）*/
export type Table1Data = string[][];

/** 评审区（产品规格/尺寸）—— 变换后要同步给下游 */
export type ReviewLike = {
    productSpec?: string;
    productSize?: string;
    [key: string]: unknown;
};

/* ══════════════════════════════════════════════════════════════════════
   「比例缩放」类物料（源文件 L43-51，10 类，逐条照抄）

   加减尺寸时这类物料的长**按包板比例缩放**，而不是线性 ±delta/等份。
   理由（源注释 L34-42）：
     · 充包棉 —— 卷材，比例缩放
     · 记号笔/车缝线/耗材/钉架枪钉/打底枪钉/扪工枪钉/胶水/螺丝（净用量 = N/size1*J）
       —— 用户 2026-09-15 口径：与充包棉「一样的算法」
     · 弹簧 —— 净用量 = ROUND(N/size1*jSize, 0)，与上面 8 类同构（此前漏在集合外）
   ⚠ 数量**不再按长度重摊**：会让公式里的「长」再乘一次 → 平方放大（源注释 L38）。
   ══════════════════════════════════════════════════════════════════════ */
export const PROP_SCALE_CATEGORIES = new Set<string>([
    "充包棉",
    "记号笔", "车缝线", "耗材", "钉架枪钉", "打底枪钉", "扪工枪钉", "胶水", "螺丝",
    "弹簧",
]);

/* ══════ 行守卫（源文件 L229）══════ */

/**
 * 该行是否**原样保留、不参与变换**：下标 0（表头）/ 空行 / 列数 < 10（缺列）。
 * 收敛成唯一实现，避免"改了一处忘一处"导致某种变换悄悄失效。
 */
export const isPassthroughRow = (r: string[] | undefined, i: number): boolean =>
    i === 0 || !r || r.length < 10;

/**
 * 单行变换的唯一循环（源文件 L238-247）：
 *   · 命中行守卫 → 原样保留
 *   · fn 返回 null → **删除该行**（例：删规格后已无剩余规格）
 *   · 其余用 fn 的返回值替换
 * ⚠ expandSpecRows 是唯一的「1 行 → N 行」，塞不进这个模型，单独保留显式循环。
 */
function mapDataRows(data: Table1Data, fn: (r: string[]) => string[] | null): Table1Data {
    const out: Table1Data = [];
    for (let i = 0; i < data.length; i += 1) {
        const r = data[i];
        if (isPassthroughRow(r, i)) { out.push(r); continue; }
        const next = fn(r);
        if (next) out.push(next);
    }
    return out;
}

const cloneRow = (r: string[]): string[] => r.slice();

/* ══════ 行身份槽（2026-12-11）══════
 *
 * 【为什么】变换算法工作在纯二维表上（逐字移植源项目），表里没有 rid。
 *   原先算完再按「类别+名称+子部件」回原表**猜** rid：一行拆成 N 个单规格子行时
 *   N 行指纹完全相同 → 只有第一行认回原 rid，其余变成按位置编号的 `t-new-k`
 *   → 操作一改编号就漂，BOM 报错会高亮错行。
 *
 * 【做法】rid 放在 12 列之后的**第 13 格**，跟着行一起被 slice / 删除 / 拆分，
 *   不靠事后匹配。所有变换只读写 COL.* 列，碰不到这一格；
 *   出口 applyTransformsToRows 负责把它剥掉，**永远不会进核算引擎**。
 *   直接调 applyTransforms（不带这一格）的老调用方行为完全不变。
 */
const ID_SLOT = REVIEW_HEADERS.length;

/** 派生行身份：只在行带身份槽时改写（`原rid#后缀`，同一输入永远同一结果）*/
function deriveRowId(row: string[], suffix: string): void {
    if (row.length > ID_SLOT && row[ID_SLOT]) row[ID_SLOT] = `${row[ID_SLOT]}#${suffix}`;
}

/* ══════ 规格展开成单规格子行（源文件 L251-268）══════ */

/**
 * 把拆分列含多个规格的行拆成 N 个单规格子行（数量 = Q/N，保证每规格套数不变）。
 * 用于「按规格单独加减尺寸」—— 多规格行共享同一尺寸，不拆行无法只改一个规格。
 */
function expandSpecRows(data: Table1Data): Table1Data {
    const out: Table1Data = [];
    for (let i = 0; i < data.length; i += 1) {
        const r = data[i];
        if (isPassthroughRow(r, i)) { out.push(r); continue; }
        const splits = splitSpecs(r[COL.split]);
        if (splits.length <= 1) { out.push(r); continue; }
        const Q = parseFloat(r[COL.qty]) || 0;
        const per = Q / splits.length;
        /* 同一规格出现多次（`中单，中单` = 两个组件）→ 第 2 个起加序号，保证子行 rid 互不相同 */
        const seen = new Map<string, number>();
        for (const s of splits) {
            const row = cloneRow(r);
            row[COL.qty] = String(per);
            row[COL.split] = s;
            const k = (seen.get(s) ?? 0) + 1;
            seen.set(s, k);
            deriveRowId(row, k === 1 ? s : `${s}~${k}`);
            out.push(row);
        }
    }
    return out;
}

/**
 * 部件分类（源文件 L173-179，与 parser.classifyPart 一致）。
 * 放在本文件而不是 select 层：源项目它就在 costingTransform.js 里，
 * 且 filterPart 直接调它 —— 通过参数注入会让调用方多背一个必填参数。
 */
export function classifyPart(subPartName: unknown): string {
    const sub = trim(subPartName);
    if (sub.includes("屏") || sub.includes("拼") || sub.includes("并") || sub.includes("头枕") || sub.includes("床头")) return "屏架";
    if (sub.includes("座") || sub.includes("坐") || sub.includes("底架")) return "座架";
    if (sub.includes("手") || sub.includes("扶")) return "手架";
    return "";
}

/* ══════ 7 种变换 ══════ */

/**
 * 删规格（源文件 L271-284）：拆分字段去掉 spec。
 *   · 无剩余 → **整行删除**（这行只为该规格服务）
 *   · 有剩余 → 数量按比例调整：`Q × 剩余组件数 ÷ 原组件数`（每组件需求量不变）
 */
function deleteSpec(data: Table1Data, spec: string): Table1Data {
    return mapDataRows(data, (r) => {
        const splits = splitSpecs(r[COL.split]);
        if (splits.length === 0 || !splits.includes(spec)) return r;
        const rest = splits.filter((s) => s !== spec);
        if (rest.length === 0) return null;
        const row = cloneRow(r);
        const Q = parseFloat(row[COL.qty]) || 0;
        if (Q > 0 && splits.length > 1) row[COL.qty] = String(Q * (rest.length / splits.length));
        row[COL.split] = sortSpecs(rest).join("，"); // 写回前排序：保证左→中→右
        return row;
    });
}

/**
 * 规格 ×N（源文件 L293-305）：把目标规格在拆分字段里展开。
 *   数量口径：**每组件需求量不变** → `新 Q = (Q ÷ 原组件数) × 新组件数`
 *   例：删左单后 拆分=右双 Q=1.5 → ×2 → 拆分=左双，右双 Q=3（每组件仍 1.5）
 */
function multiplySpec(data: Table1Data, spec: string, factor: number, overrideSpecs?: readonly string[] | null): Table1Data {
    return mapDataRows(data, (r) => {
        const splits = splitSpecs(r[COL.split]);
        if (!splits.includes(spec)) return r;
        const grown = expandSpecList(splits, spec, factor, overrideSpecs);
        if (!grown.matched || !grown.changed) return r; // factor=1 / 无变化 → 原样
        const Q = parseFloat(r[COL.qty]) || 0;
        const row = cloneRow(r);
        row[COL.split] = grown.list.join("，");
        row[COL.qty] = String((Q / splits.length) * grown.list.length);
        return row;
    });
}

/**
 * 部件过滤（源文件 L308-316）：排除非目标部件行；**规格含「全套」的行始终保留**。
 * 部件分类口径见 transformSelect.classifyPart（与源项目 parser.classifyPart 一致）。
 */
function filterPart(data: Table1Data, part: string): Table1Data {
    if (!part) return data;
    return mapDataRows(data, (r) => {
        const splits = splitSpecs(r[COL.split]);
        if (splits.includes("全套")) return r; // 全套通用件始终保留
        if (classifyPart(r[COL.subPart]) === part) return r;
        return null;
    });
}

/**
 * 加减尺寸（源文件 L360-396）—— **最容易算错的一处**，两个分支：
 *
 * 前置：只看「包板列」有数值且 ≠ 'G' 的行；只改尺寸（列 3）的**第一个数字**（只改「长」）。
 *   等份 = 列 6（缺省 1）；统一长 = 包板列数值（缺省 83）；E = −delta（界面 +delta → E<0 → 变长）
 *
 * 分支一 · 类别 ∈ PROP_SCALE_CATEGORIES（比例缩放）：
 *   新长 = **当前长** ÷ 统一长 × (统一长 − E/等份)
 *   并把**最初原长**以 `新长#原长` 写回尺寸串（已有标记则沿用，保证比例不漂移）
 *   ⚠ 必须按当前长缩放（连续两次变换比例相乘）；拿原长算会让第二次变换原地不动（源注释 L381-383 点名）
 *
 * 分支二 · 其余物料（线性）：
 *   新长 = 当前长 + delta/等份
 *
 * spec 参数：空 → 全部包板非 G 行；指定规格 → 先 expandSpecRows 拆成单规格子行，再只调该规格。
 */
function adjustSize(data: Table1Data, delta: number, spec: string | undefined): Table1Data {
    if (!delta) return data;
    const source = spec ? expandSpecRows(data) : data;
    return mapDataRows(source, (r) => {
        if (spec && !splitSpecs(r[COL.split]).includes(spec)) return r; // 只改目标规格
        const bb = trim(r[COL.board]);
        if (bb === "G" || !bb) return r; // 只改包板非 G 行

        const row = cloneRow(r);
        const fen = parseFloat(row[COL.portions]) || 1;
        const unifyLen = parseFloat(bb) || 83;
        const E = -delta;
        const cat = trim(row[COL.category]);
        const size = String(row[COL.size] == null ? "" : row[COL.size]);

        if (PROP_SCALE_CATEGORIES.has(cat)) {
            row[COL.size] = size.replace(
                /^(\d+(?:\.\d+)?)(#\d+(?:\.\d+)?)?/,
                (_m, cur: string, marked?: string) => {
                    const curLen = parseFloat(cur);
                    const srcLen = parseFloat(marked ? marked.slice(1) : cur);
                    const newLen = (curLen / unifyLen) * (unifyLen - E / fen);
                    return joinLenBase(newLen, srcLen);
                },
            );
        } else {
            row[COL.size] = size.replace(/^(\d+(?:\.\d+)?)/, (m) => String(parseFloat(m) + delta / fen));
        }
        return row;
    });
}

/**
 * 统一改单价（源文件 L323-335）：按「类别（+名称）」定位，把这些行的**单价列**改成给定值。
 *   · price 是**用料表那个单价**（公式里的原料价）；袋/箱/卷绵/木方/海绵等按体积长度计价的类别，
 *     核算后显示的是换算后单价 —— 预期行为，本函数不做反解。
 *   · name 为空 = 不限名称（该类别全部行）。
 *   · 参数无效（类别空 / 单价非有限数）→ **原样返回**，避免产生空操作把整表白重算。
 */
function setPrice(data: Table1Data, category: string, name: string | undefined, price: number): Table1Data {
    const cat = trim(category);
    const nm = trim(name);
    const p = parseFloat(String(price));
    if (!cat || !Number.isFinite(p)) return data;
    return mapDataRows(data, (r) => {
        if (trim(r[COL.category]) !== cat) return r;
        if (nm && trim(r[COL.name]) !== nm) return r;
        const row = cloneRow(r);
        row[COL.unitPrice] = String(p);
        return row;
    });
}

/**
 * 统一改利用率（源文件 L339-349）：只按「类别」定位，把这些行的**利用率列**改成给定值（小数，0.85=85%）。
 * 与 setPrice 同样的空操作保护。
 */
function setUtilization(
    data: Table1Data,
    category: string,
    util: number,
    name?: string,
    desc?: string,
): Table1Data {
    const cat = trim(category);
    const nm = trim(name ?? "");
    const ds = trim(desc ?? "");
    const u = parseFloat(String(util));
    if (!cat || !Number.isFinite(u)) return data;
    return mapDataRows(data, (r) => {
        if (trim(r[COL.category]) !== cat) return r;
        /* 限定规格名（一维排版逐原料规格写回）→ 只改同名行；不传 = 整类别 */
        if (nm && trim(r[COL.name]) !== nm) return r;
        /*
         * 限定物料描述（用户 2026-11-12 定稿：利用率一律按 类别+名称+描述 对齐）。
         * 描述 = 备注现算的物料描述（materialDescOf），与排版分桶用的同一实现。
         * 不传 desc = 该维度不限定（兼容手工"整类别改率"的旧操作）。
         */
        if (ds) {
            const rp = parseRemarkParams(String(r[COL.remark] ?? ""), cat);
            if (materialDescOf(materialKindOf(cat), r, rp) !== ds) return r;
        }
        const row = cloneRow(r);
        row[COL.utilization] = String(u);
        return row;
    });
}

/* ══════ 变换操作定义（唯一来源）══════ */

/** 加减尺寸（源项目有两个 type，语义相同，都是走 adjustSize）*/
export type TransformOp =
    | { type: "deleteSpec"; spec: string; segmentLength?: number }
    | { type: "multiplySpec"; spec: string; factor: number; overrideSpecs?: string[]; segmentLength?: number }
    | { type: "adjustSize" | "adjustSizeBySpec"; delta: number; spec?: string }
    | { type: "filterPart"; part: string }
    | { type: "setPrice"; category: string; name?: string; price: number }
    /**
     * 统一改利用率。
     * 对齐粒度 = 类别 + 名称 + 描述（用户 2026-11-12 定稿；描述=备注解析的物料描述）。
     * 排版利用率**不再自动生效**：它只是上游建议，用户在变换卡点「采用」才变成这条操作，
     * 所以 fromLayout 标记已删除（不再有"自动条目"）。
     */
    | { type: "setUtil"; category: string; name?: string; desc?: string; util: number };

/**
 * 按序执行变换列表（源文件 L474-487）。
 *
 * ⚠ 执行顺序 = **用户添加（点按钮）的顺序**，不是界面控件的先后（源注释 L4 原文）。
 * ⚠ 规格类变换（删规格 / ×N）与 applyReviewTransforms **走同一套规格函数** → 两边必然一致。
 */
export function applyTransforms(
    table1Data: Table1Data,
    transforms: readonly TransformOp[] | null | undefined,
): Table1Data {
    let data = table1Data;
    for (const t of transforms ?? []) {
        if (!t) continue;
        if (t.type === "deleteSpec" && t.spec) data = deleteSpec(data, t.spec);
        else if (t.type === "multiplySpec" && t.spec) data = multiplySpec(data, t.spec, t.factor, t.overrideSpecs);
        else if (t.type === "filterPart" && t.part) data = filterPart(data, t.part);
        else if (t.type === "adjustSize" && t.delta) data = adjustSize(data, t.delta, t.spec);
        else if (t.type === "adjustSizeBySpec" && t.delta) data = adjustSize(data, t.delta, t.spec);
        else if (t.type === "setPrice" && t.category) data = setPrice(data, t.category, t.name, t.price);
        else if (t.type === "setUtil" && t.category) data = setUtilization(data, t.category, t.util, t.name, t.desc);
    }
    return data;
}

/**
 * 评审区同步（源文件 L415-453）：规格 / 尺寸 基于变换结果动态计算。
 *
 * **与主表共用同一套规格规则**（sortSpecs / removeSpecFrom / expandSpecList）。
 *   ⚠ 尺寸改成与规格同一个循环、按变换顺序执行 —— 源实现分两个循环，
 *     算尺寸时用的是"全部规格处理完之后"的最终规格数 → 先加减尺寸、后删规格时少算一段。
 *
 * 尺寸规则（源注释 L411-414 的 A+B 口径）：
 *   · 加减尺寸 → `total += delta × 执行到该步时的规格数`
 *   · 删规格   → `total −= segmentLength`（用户弹层输入；不写 = 不改总长）
 *   · ×N 展开  → `total += segmentLength`（新增组件 → 总长加这一段）
 */
export function applyReviewTransforms(
    reviewData: ReviewLike | null | undefined,
    transforms: readonly TransformOp[] | null | undefined,
): ReviewLike | null | undefined {
    if (!reviewData) return reviewData;
    const out: ReviewLike = { ...reviewData };
    let specList = splitSpecs(reviewData.productSpec);
    let deltaTotal = 0;

    for (const t of transforms ?? []) {
        if (!t) continue;
        if (t.type === "deleteSpec" && t.spec) {
            const r = removeSpecFrom(specList, t.spec);
            if (!r.matched) continue; // 规格不存在 → 规格、尺寸都不动（UI 负责提示）
            specList = r.list;
            const seg = Number(t.segmentLength);
            if (Number.isFinite(seg) && seg) deltaTotal -= seg;
        } else if (t.type === "multiplySpec" && t.spec) {
            const r = expandSpecList(specList, t.spec, t.factor, t.overrideSpecs);
            if (!r.matched || !r.changed) continue;
            specList = r.list;
            const seg = Number(t.segmentLength);
            if (Number.isFinite(seg) && seg) deltaTotal += seg;
        } else if ((t.type === "adjustSize" || t.type === "adjustSizeBySpec") && t.delta) {
            const n = t.spec ? 1 : (specList.length || 1); // 指定规格 → 1；全部 → **此刻**的规格数
            deltaTotal += t.delta * n;
        }
    }
    out.productSpec = specList.join("+");

    const sizeText = String(reviewData.productSize || "").trim();
    /* 总长不一定在开头（"315*104*87" / "W315*D104*H87" / "长3150mm" 都出现过）→
       取文本中第一处数字、按原位替换。源实现要求数字在开头 → 格式不符时计算静默失效。*/
    const sizeMatch = sizeText.match(/(\d+(?:\.\d+)?)/);
    if (sizeMatch && deltaTotal !== 0) {
        const newLen = parseFloat(sizeMatch[1]) + deltaTotal;
        // 钳制 ≥0：减过头不会出现 "-10*104*87" 这种荒唐尺寸
        out.productSize = sizeText.replace(sizeMatch[1], String(round2(Math.max(0, newLen))));
    }
    return out;
}


/* ══════ 带行身份的入口（2026-12-11）══════ */

/** 带身份的一行（与 flow 的 rows 源同形）*/
export type IdentifiedRow = { rid: string; c: string[] };

/**
 * 对「带 rid 的行」执行变换（**画布侧唯一入口**，producer 用它）。
 *
 *   · 自己垫表头、自己剥表头 —— 调用方不用知道 applyTransforms 会跳过第 0 行
 *   · rid 跟着行走：没被删的行保留原 rid；按规格拆出的子行 = `原rid#规格`
 *   · 输出每行恰好 12 列（身份槽已剥掉）
 */
export function applyTransformsToRows(
    rows: readonly IdentifiedRow[],
    transforms: readonly TransformOp[] | null | undefined,
): IdentifiedRow[] {
    const head = new Array<string>(ID_SLOT).fill("");
    const body = rows.map((r) => {
        const c = new Array<string>(ID_SLOT);
        for (let i = 0; i < ID_SLOT; i += 1) {
            const v = r.c?.[i];
            c[i] = v == null ? "" : String(v);
        }
        c.push(String(r.rid ?? ""));
        return c;
    });
    const out = applyTransforms([head, ...body], transforms).slice(1);
    return out.map((row) => ({ rid: String(row[ID_SLOT] ?? ""), c: row.slice(0, ID_SLOT) }));
}

/* ══════ 逐条诊断：这条操作到底有没有起作用（2026-12-11）══════ */

/**
 * 一条操作的执行报告（与 ops 下标一一对应）。
 * effective=false → 这条执行前后数据**完全一样**（没命中 / 值本来就是这样）。
 * warning 有值 → 界面要提示（未生效的原因，或"生效了但多半不是你想要的"）。
 */
export type OpReport = { effective: boolean; warning?: string };

/** 可读数据行（与 isPassthroughRow 同口径，只是反过来）*/
function dataRowsOf(data: Table1Data): string[][] {
    return data.filter((r, i) => !isPassthroughRow(r, i));
}

const tableSig = (d: Table1Data): string => d.map((r) => r.join("\u0001")).join("\u0002");

/** 没起作用时的原因（按操作类型说人话，告诉用户该去查什么）*/
function noEffectReason(data: Table1Data, t: TransformOp): string {
    const rows = dataRowsOf(data);
    const hasSpec = (spec: string) => rows.some((r) => splitSpecs(r[COL.split]).includes(spec));
    switch (t.type) {
        case "deleteSpec":
            return hasSpec(t.spec) ? `删「${t.spec}」后数据没有变化` : `此时没有任何行的「拆分」里含「${t.spec}」（上游改名或已被前面的操作删掉）`;
        case "multiplySpec":
            return hasSpec(t.spec) ? `「${t.spec}」×${t.factor} 后规格没有变化` : `此时没有任何行的「拆分」里含「${t.spec}」（上游改名或已被前面的操作删掉）`;
        case "filterPart":
            return `所有行本来就是「${t.part}」类或「全套」，没有可去掉的行`;
        case "adjustSize":
        case "adjustSizeBySpec":
            return `没有可改长度的行：只改「包板」列有数且不是 G 的行${t.spec ? `，并且「拆分」要含「${t.spec}」` : ""}`;
        case "setPrice": {
            const hit = rows.some((r) => trim(r[COL.category]) === trim(t.category) && (!t.name || trim(r[COL.name]) === trim(t.name)));
            const who = `${t.category}${t.name ? " / " + t.name : ""}`;
            return hit ? `「${who}」的单价本来就是 ${t.price}` : `此时没有「${who}」的行（上游改名或已被前面的操作删掉）`;
        }
        case "setUtil": {
            const who = `${t.category}${t.name ? " / " + t.name : ""}${t.desc ? " / " + t.desc : ""}`;
            const hitCat = rows.some((r) => trim(r[COL.category]) === trim(t.category) && (!t.name || trim(r[COL.name]) === trim(t.name)));
            return hitCat
                ? `「${who}」没有可改的行（物料描述对不上，或利用率本来就是 ${Number((Number(t.util) * 100).toFixed(2))}%）`
                : `此时没有「${who}」的行（上游改名或已被前面的操作删掉）`;
        }
        default:
            return "无法识别的操作";
    }
}

/**
 * 按顺序逐条执行并给每条出报告（**与 applyTransforms 结果逐位一致**：同样一条一条跑）。
 *
 * 判定"没起作用"= 这一条执行前后整表内容完全相同 —— 不另写一套"命中规则"，
 *   所以不会出现"诊断说命中、实际没改"的第二口径。
 */
export function diagnoseTransforms(
    table1Data: Table1Data,
    transforms: readonly TransformOp[] | null | undefined,
): { data: Table1Data; reports: OpReport[] } {
    let data = table1Data;
    const reports: OpReport[] = [];
    for (const t of transforms ?? []) {
        if (!t) {
            reports.push({ effective: false, warning: "这条操作数据损坏，已跳过" });
            continue;
        }
        const next = applyTransforms(data, [t]);
        /*
         * 按规格加减尺寸会**先把多规格行拆成子行**（数量平分，金额不变），
         * 即使没有一行改了长度，表也"变了"。拿拆行后的表当基准，才能判出"其实没改到长度"。
         */
        const baseline = (t.type === "adjustSize" || t.type === "adjustSizeBySpec") && t.spec ? expandSpecRows(data) : data;
        const effective = next.length !== baseline.length || tableSig(next) !== tableSig(baseline);
        if (!effective) {
            reports.push({ effective: false, warning: noEffectReason(data, t) });
        } else if (t.type === "filterPart" && !dataRowsOf(data).some((r) => classifyPart(r[COL.subPart]) === t.part)) {
            /* 生效了，但上游根本没有这个部件 → 只剩「全套」行，多半是选错了 */
            reports.push({ effective: true, warning: `上游没有「${t.part}」类部件，结果只剩「全套」行` });
        } else {
            reports.push({ effective: true });
        }
        data = next;
    }
    return { data, reports };
}
