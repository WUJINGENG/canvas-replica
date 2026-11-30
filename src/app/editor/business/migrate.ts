/**
 * 旧业务契约 → 新业务契约的迁移（一次性，幂等）。
 *
 * 【背景 ①：业务数据曾经平铺在 params 上】
 *     params.businessRole / params.businessAttachment / params.businessDxf
 * 后来统一收口到一个命名空间：
 *     params.business = { role, attachment, dxf, rows, identity, sync }
 * 收口之后旧字段没清掉 → 出现「双轨」：写旧字段的代码，数据静默不通
 * （DXF 卡 / 核对表 / 下游全读不到）。这是 Agent 面板图片路径的老问题。
 *
 * 【背景 ②：业务节点缺 role（2026-11-08 实测的真 bug）】
 *   `businessOf()` 有意把"没有 role"当成"不是业务数据"（见 types.ts）。
 *   轮廓节点建卡时没人写过 role → 它 params.business.contour 里的来源/几何/状态
 *   **任何读取方都读不到**：卡片永远"未接底图"、提取器 0ms 返回 no-source、
 *   引擎写进去的 source 也白写。修复分两处：
 *     · 新节点：建卡入口按 BUSINESS_ROLE_OF_TYPE 写入（EditorStage）
 *     · 老节点：**本文件**在加载时按 nodeType 补 role（数据原样保留）
 *
 * 【为什么要在加载时迁移，而不是只改新代码】
 *   老画布（已存进服务端）里已经有旧字段 / 缺 role 的数据。
 *   只改新代码 = 老数据永久读不到。迁移一次，让老数据也活过来。
 *
 * 【幂等】已经正确的节点不会被二次改写（有 role 就跳过）。返回 null 表示无改动。
 */
import type { NodeModel } from "../nodes/nodeModel";
import { businessRoleOfType } from "./businessFlow";
import { groupReflowOnLoad } from "./groupRules";
import { BUSINESS_NODE_TYPES } from "./plugin";
import { frameIdOf } from "./contour/frames";
import {
    LEGACY_BUSINESS_KEYS,
    assertNoLegacyBusinessKeys,
    businessOf,
    withBusiness,
    type BusinessData,
} from "./types";
import { tableConfigOf } from "../nodes/table/tableModel";
import { setRowCards } from "../nodes/table/tableOps";
import { dxfRowIdOf, legacyDxfRowIdOf } from "./dxf/rowId";

/**
 * 老数据的 `touchedColumns`（已从 BusinessData 删除）。
 * 迁移时用窄类型读它 —— 老画布上还存着，读不到就没人把手改标记搬到行上。
 */
type LegacyTouchedColumns = { touchedColumns?: Record<string, number[]> };

export { LEGACY_BUSINESS_KEYS, assertNoLegacyBusinessKeys };

function hasLegacy(params: Record<string, unknown>): boolean {
    return LEGACY_BUSINESS_KEYS.some((k) => k in params);
}

/** `params.business` 的原始对象（只做形状判断，不看 role —— 正是要修 role） */
function rawBusiness(params: Record<string, unknown>): Partial<BusinessData> | null {
    const biz = params.business;
    if (!biz || typeof biz !== "object" || Array.isArray(biz)) return null;
    return biz as Partial<BusinessData>;
}

function hasRole(biz: Partial<BusinessData> | null): boolean {
    return !!biz && typeof biz.role === "string" && biz.role.length > 0;
}

/**
 * 把旧字段搬进 `params.business`，并给业务节点补上缺失的 `role`。
 *
 * @returns 有迁移时返回新的 nodes；无改动返回 null
 */
export function migrateLegacyBusiness(nodes: NodeModel[]): NodeModel[] | null {
    let changed = false;

    const next = nodes.map((node) => {
        const params = (node.params ?? {}) as Record<string, unknown>;
        const legacy = hasLegacy(params);
        const existing = rawBusiness(params);
        // 按 nodeType 查这张卡"应该是什么角色"（映射表唯一实现在 businessFlow.ts）
        const roleOfType = businessRoleOfType(node.nodeType);

        const needRole = !!roleOfType && !hasRole(existing);
        if (!legacy && !needRole) return node;

        /**
         * 只补缺，不覆盖已有新契约的值（新契约优先）。
         * role 的来源优先级：已有的 > 旧字段 businessRole（那是当时记录的真值）> nodeType 映射
         */
        const migrated: Partial<BusinessData> = { ...(existing ?? {}) };
        if (!hasRole(existing)) {
            migrated.role = ((params.businessRole as BusinessData["role"]) || roleOfType) as BusinessData["role"];
        }
        // 附件/DXF 只在"缺失且旧字段存在"时搬过来（保留原有语义，不删不改）
        if (!migrated.attachment && params.businessAttachment) {
            migrated.attachment = params.businessAttachment as BusinessData["attachment"];
        }
        if (!migrated.dxf && params.businessDxf) {
            migrated.dxf = params.businessDxf as BusinessData["dxf"];
        }

        const cleanParams: Record<string, unknown> = { ...params, business: migrated };
        for (const k of LEGACY_BUSINESS_KEYS) delete cleanParams[k];

        changed = true;
        return { ...node, params: cleanParams };
    });

    return changed ? next : null;
}

/**
 * 写业务数据前的守卫：禁止再往 params 上平铺旧字段。
 *
 * 【为什么要有】双轨之所以能存在，是因为「写错了也没人报错」。
 * 有了这道守卫，误用会在开发期当场炸，而不是等到用户发现数据不通。
 */


/**
 * 轮廓：单图模型 → **多帧模型**（2026-11-08 契约层铁律一/二的落地）。
 *
 * 老数据长这样（单数）：
 *   contour = { source: {nodeId,path,mimeType}, sourceKey, contours: [...], imageWidth, imageHeight, status, ... }
 * 新模型（复数，每张图一帧）：
 *   contour = { frames: [{ id, source, imageWidth, imageHeight, contours, status, bindSummary, alignSummary }], framesKey, ... }
 *
 * 为什么必须迁移：不迁移的话老画布上的轮廓**全部读不到**（卡片空白、预览没图），
 * 用户会以为数据丢了。迁移只做"结构搬家"，几何/名称/绑定一个字段都不改。
 *
 * 帧 id 口径与 frames.ts 一致（f-<来源节点 id>），保证与后续重连算出的 id 相同，
 * 这样用户重连同一张图时帧被"认领"而不是重建（轮廓不丢）。
 */
export function migrateContourFrames(nodes: NodeModel[]): NodeModel[] | null {
    let changed = false;

    const next = nodes.map((node) => {
        const params = (node.params ?? {}) as Record<string, unknown>;
        const biz = params.business as Record<string, unknown> | undefined;
        const contour = biz?.contour as Record<string, unknown> | undefined;
        if (!contour || Array.isArray(contour.frames)) return node;

        const legacySource = contour.source as { nodeId?: string; path?: string; mimeType?: string } | undefined;
        const legacyPath = String(legacySource?.path ?? contour.sourceKey ?? "").trim();
        const legacyContours = Array.isArray(contour.contours) ? (contour.contours as unknown[]) : [];

        // 完全空的老数据（没有图也没有轮廓）→ 直接换成空帧列表，避免留两套字段
        if (!legacyPath && !legacyContours.length) {
            changed = true;
            const cleaned: Record<string, unknown> = { ...contour, frames: [], framesKey: "" };
            delete cleaned.source;
            delete cleaned.sourceKey;
            delete cleaned.contours;
            delete cleaned.imageWidth;
            delete cleaned.imageHeight;
            delete cleaned.status;
            delete cleaned.error;
            delete cleaned.bindSummary;
            delete cleaned.alignSummary;
            return { ...node, params: { ...params, business: { ...biz, contour: cleaned } } };
        }

        // 帧 id 与 frames.ts 同口径（上游节点 + 图），否则引擎算出的身份对不上 → 老轮廓会被当"来源已消失"丢掉
        const frameId = frameIdOf({
            nodeId: String(legacySource?.nodeId ?? "") || "legacy",
            path: legacyPath,
            mimeType: String(legacySource?.mimeType || "image/png"),
        });
        const frame = {
            id: frameId,
            source: {
                nodeId: String(legacySource?.nodeId ?? ""),
                path: legacyPath,
                mimeType: String(legacySource?.mimeType || "image/png"),
            },
            imageWidth: Number(contour.imageWidth ?? 0),
            imageHeight: Number(contour.imageHeight ?? 0),
            contours: legacyContours,
            status: String(contour.status ?? "idle"),
            ...(contour.error ? { error: String(contour.error) } : {}),
            bindSummary: (contour.bindSummary ?? null) as never,
            alignSummary: (contour.alignSummary ?? null) as never,
        };
        const migrated: Record<string, unknown> = {
            ...contour,
            frames: [frame],
            framesKey: legacyPath,
            activeFrameId: frameId,
        };
        // 清掉老字段：不留两套真相
        delete migrated.source;
        delete migrated.sourceKey;
        delete migrated.contours;
        delete migrated.imageWidth;
        delete migrated.imageHeight;
        delete migrated.status;
        delete migrated.error;
        delete migrated.bindSummary;
        delete migrated.alignSummary;

        changed = true;
        return { ...node, params: { ...params, business: { ...biz, contour: migrated } } };
    });

    return changed ? next : null;
}

/**
 * 加载期迁移**唯一入口**（EditorStage 只调这个）。
 *
 * 为什么收成一个函数：迁移只要有两个入口，早晚会出现"这个入口跑了那个没跑"，
 * 于是同一种老数据在两条加载路径上表现不同（一边正常一边空白）。
 * 这里按固定顺序串起来，每一步都是幂等的（已迁移的数据原样返回 null）。
 */
/**
 * 排版节点尺寸对齐轮廓节点（360×520）。
 *
 * 历史默认值（只迁移这些，不动用户手动调整过的尺寸）：
 *   300×380 —— 2026-11-09 之前按「生成输入卡」设的
 *   360×560 / 360×375 —— 更早两版
 *
 * 为什么要迁：卡片高度读的是节点数据里的 h（visualHeight.ts 分支 7 返回 node.h），
 *   改 defaultSize 只影响新建卡，老卡不迁就永远和轮廓卡不一样高。
 */
const LEGACY_LAYOUT_SIZES: ReadonlyArray<readonly [number, number]> = [
    [300, 380],
    [360, 560],
    [360, 375],
];
const LAYOUT_SIZE = { w: 360, h: 520 };

function migrateLayoutSize(nodes: NodeModel[]): NodeModel[] | null {
    let changed = false;
    const next = nodes.map((node) => {
        if (node.nodeType !== BUSINESS_NODE_TYPES.nesting) return node;
        const isLegacy = LEGACY_LAYOUT_SIZES.some(([w, h]) => node.w === w && node.h === h);
        if (!isLegacy) return node;
        changed = true;
        return { ...node, w: LAYOUT_SIZE.w, h: LAYOUT_SIZE.h };
    });
    return changed ? next : null;
}

export function migrateAllBusiness(nodes: NodeModel[]): NodeModel[] | null {
    let current = nodes;
    let changed = false;
    const first = migrateLegacyBusiness(current);
    if (first) {
        current = first;
        changed = true;
    }
    const second = migrateContourFrames(current);
    if (second) {
        current = second;
        changed = true;
    }
    const third = migrateLayoutSize(current);
    if (third) {
        current = third;
        changed = true;
    }
    const fourth = migrateGroupReflow(current);
    if (fourth) {
        current = fourth;
        changed = true;
    }
    /* ★ 2026-11-20 第五步：手改列标记从节点级旁路表下沉到行上 */
    const fifth = migrateTouchedColumns(current);
    if (fifth) {
        current = fifth;
        changed = true;
    }
    /* ★ 2026-11-25 第六步：DXF 真身行号统一到完整 sha 那一套（见 migrateDxfRowIds）*/
    const sixth = migrateDxfRowIds(current);
    if (sixth) {
        current = sixth;
        changed = true;
    }
    return changed ? current : null;
}

/**
 * ★ 2026-11-25：DXF 真身 `business.rows[i].rid` 从「sha 前 8 位」旧号 → `dxfRowIdOf(完整 sha, i)`。
 * 设计与证据：docs/DXF行身份统一-设计与改动.md §1–§4。
 *
 * 两件事（同一次遍历，幂等）：
 *   ① 改号：`rid === legacyDxfRowIdOf(sha, i)` 的行改成新号；用户复制/插入行（别的 rid）不动。
 *   ② 去重：旧版本下核对表每次提交都会把整批行（完整 sha 号）**追加**进真身（commit.ts appendRowsIntoRoot，
 *      因为真身里查不到这些 rid）。改号后同一 rid 会出现多次 →
 *        · 位置 = **第一次出现**（下标与 partIds/pieceKeys 对齐，不能移）
 *        · 内容 = **最后一次出现**（追加的那份来自之后的编辑提交，是用户最新改动）
 *        · touched 取并集；box / splitOf 取最后一份，缺则沿用第一份
 *
 * 不处理：没有 sha（未解析完）、非 DXF 节点。无改动返回 null（打开画布不脏写）。
 */
export function migrateDxfRowIds(nodes: NodeModel[]): NodeModel[] | null {
    type Row = { rid?: string; c?: string[]; box?: unknown; touched?: number[]; splitOf?: string; [k: string]: unknown };
    let changed = false;
    const next = nodes.map((node) => {
        const biz = businessOf(node);
        if (biz?.role !== "dxf") return node;
        const sha = String(biz.dxf?.sourceSha256 ?? "").trim();
        const rows = (biz.rows ?? []) as Row[];
        if (!sha || !rows.length) return node;

        /* ① 改号 */
        let renamed = false;
        const mapped = rows.map((row, i) => {
            const rid = String(row?.rid ?? "");
            if (rid && rid === legacyDxfRowIdOf(sha, i)) {
                renamed = true;
                return { ...row, rid: dxfRowIdOf(sha, i) };
            }
            return row;
        });

        /* ② 去重（首位保位置，末位给内容）*/
        const firstAt = new Map<string, number>();
        const merged: Row[] = [];
        let deduped = false;
        for (const row of mapped) {
            const rid = String(row?.rid ?? "");
            const at = rid ? firstAt.get(rid) : undefined;
            if (at === undefined) {
                if (rid) firstAt.set(rid, merged.length);
                merged.push(row);
                continue;
            }
            deduped = true;
            const keep = merged[at];
            const touched = [...new Set([...(keep.touched ?? []), ...(row.touched ?? [])])].sort((a, b) => a - b);
            merged[at] = {
                ...keep,
                ...(Array.isArray(row.c) ? { c: row.c.slice() } : {}),
                ...(row.box !== undefined ? { box: row.box } : {}),
                ...(row.splitOf ? { splitOf: row.splitOf } : {}),
                ...(touched.length ? { touched } : {}),
            };
        }

        if (!renamed && !deduped) return node;
        changed = true;
        return withBusiness(node, { rows: merged } as never);
    });
    return changed ? next : null;
}

/**
 * ★ 2026-11-20：把老的节点级 `business.touchedColumns`（按 rid 索引的旁路表）
 * 并入**行上**的 `touched` 字段。
 *
 * 【为什么必须迁移，不能只改新代码】
 *   旁路表按 rid 索引，与行分居两处。删核对表重建、复制行换 rid、复制画布重映射 rid
 *   之后，标记与行失联 → 材料补全把人工改过的列重新覆盖（用户实测："有的手改没被覆盖，
 *   有的被覆盖了"）。下沉到行上后，所有搬运都是整行浅拷贝，标记自动跟随，不漂移。
 *
 * 【做法】
 *   ① 先收集全画布 rid → 列下标（rid 是 uuid，全局唯一，不会串）
 *   ② 应用到每个节点的行：核对表写 rowCards、图片/图纸写真身 business.rows
 *   ③ 删掉旧字段
 *
 * @returns 有迁移返回新数组；没有老字段返回 null（调用方跳过 setState）
 */
export function migrateTouchedColumns(nodes: NodeModel[]): NodeModel[] | null {
    const byRid = new Map<string, number[]>();
    for (const node of nodes) {
        const tc = (businessOf(node) as LegacyTouchedColumns | null)?.touchedColumns;
        if (!tc) continue;
        for (const [rid, cols] of Object.entries(tc)) {
            const list = Array.isArray(cols) ? cols.map(Number).filter((n) => Number.isFinite(n)) : [];
            if (rid && list.length) byRid.set(rid, list);
        }
    }
    if (!byRid.size) return null;

    let changed = false;
    const next = nodes.map((node) => {
        const biz = businessOf(node);
        /* 只处理「还带着老旁路表」的节点；biz 为 null 时没有老字段可言 */
        const legacyCols = (biz as LegacyTouchedColumns | null)?.touchedColumns;
        if (!legacyCols) return node;
        let out = node;

        /* ① 表格节点：写到 rowCards 上 */
        const cfg = tableConfigOf(node);
        if (cfg.rowCards.length) {
            let hit = false;
            const cards = cfg.rowCards.map((card) => {
                const t = byRid.get(card.rid);
                if (!t) return card;
                hit = true;
                return { ...card, touched: t };
            });
            if (hit) out = setRowCards(out, cards);
        }

        /* ② 图片/图纸节点（真身）：写到 business.rows 上 */
        const ownRows = biz?.rows;
        if (Array.isArray(ownRows) && ownRows.length) {
            let hit = false;
            const rows = ownRows.map((row) => {
                const t = byRid.get(String(row?.rid ?? ""));
                if (!t) return row;
                hit = true;
                return { ...row, touched: t };
            });
            if (hit) out = withBusiness(out, { rows } as never);
        }

        /* ③ 删掉旧字段（数据已经搬到行上了） */
        const rest = { ...(businessOf(out) ?? {}) } as Record<string, unknown>;
        delete rest.touchedColumns;
        out = {
            ...out,
            params: { ...((out.params ?? {}) as Record<string, unknown>), business: rest },
        };
        changed = true;
        return out;
    });
    return changed ? next : null;
}

/**
 * ★ 2026-11-17（P3）：组框与成员脱节时自动收纳 —— 照标的 `zA` L50997-51049。
 *
 * 落点为什么在这里：标的 `zA` 的调用点在 **L48207**，那一排是打开画布时的数据修复串
 *   （`Y_(c) / BA(c) / zA(c) / LL(c) / NL(c) / rX(c) / EL(c) / _9(c)`）。
 *   所以"收纳"是**修历史脏数据**，不是拖入时的行为 —— 我原先把它排到拖入提交里，
 *   读完调用点才确认归位错了。拖入后组框不包围的真因是原地改对象，已在 P2 修掉。
 *
 * ⚠ 视觉高度的取法与局限（登记，不当已解决）：
 *   标的用 `rn(M)`（运行时视觉高度），而**载入阶段 DOM 还没渲染、拿不到实测高**，
 *   只能用节点里的 `h`。对折叠态卡片 `h` 与显示高不同 → 判"是否脱节"可能偏保守
 *   （本该判脱节的没判到）。因为判据是"完全不相交才动"（L51025），
 *   偏差只会少动不会多动，不会把没脱节的画布搞乱 —— 这是可接受的取舍。
 *   真要精确，得在首帧渲染后再跑一次；那属于另一件事，本次不做。
 *
 * @returns null = 没有脱节的组（调用方据此不写盘，避免打开一次画布就脏一遍）
 */
export function migrateGroupReflow(nodes: NodeModel[]): NodeModel[] | null {
    const result = groupReflowOnLoad(nodes, (n) => Number(n.h) || 0);
    return result ? result.nodes : null;
}
