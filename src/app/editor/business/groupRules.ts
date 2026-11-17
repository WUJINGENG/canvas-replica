/**
 * groupRules.ts —— 分组卡片的**业务规则层**（纯函数，零 React / 零 DOM）
 *
 * ══════════════ 口径（用户 2026-11-17 定稿）══════════════
 * 目的：打组是为了**减少连线、集中处理、提高效率**。
 *
 * ① **连线语义 = 标的的"折叠"**（不是"快捷创建 N 条线"）：
 *     画布上只有 1 条线（组 → 下游），下游实际收到组内**每一张**卡的数据。
 *     依据标的：`_a(t) = wr(t).map(to)`（L60591）与四处读输入的地方
 *     （L58866 / L58971 / L60634 / L60648）；解散时 `H1(y, c)`（L61004）把折叠还原成 N 条。
 *   ★ 为什么不选"快捷创建 N 条线"：那种做法下**后来加进组的卡不会自动连到下游**，
 *     用户以为"进组就生效"，实际要手动补线 —— 正是本项目最忌讳的
 *     "连了线、界面没报错、数据却没动"。
 *
 * ② **同角色才能成组**：一个组里只放同一类业务卡。
 *   好处不只是整齐：组的下游 = 该角色节点的下游，**永远唯一**，
 *   不会出现"混合成员导致下游是交集、交集为空、组连不出去"。
 *
 * ③ **组的下游不另写一张表**：既然成员同角色，组的下游就等于「该角色节点的下游」，
 *   直接查现成的 BUSINESS_FLOW。这里再抄一份就是第二个 owner（改一处忘一处必漂移）。
 *
 * ④ **组角色不存字段**：由子卡现算。存了就会有"成员变了、role 没跟着变"的两处真相。
 *
 * ⑤ **只有业务节点能入组**（用户："分组能力只给我们业务节点配"）：
 *   判定 = `businessRoleOfType(node.nodeType)` 非空，不靠 kind 猜。
 */
import type { NodeModel } from "../nodes/nodeModel";
import { visualHeightOf } from "../nodes/visualHeight";
import { BUSINESS_ROLE_LABEL, type BusinessRole } from "./types";
import { BUSINESS_FLOW, businessRoleOfType, nodeTypeOfRole } from "./businessFlow";

/* ══════════ 组框几何（逐条对应标的 L41640-41663）══════════ */

/** 四周留白（标的 `He = 18`）*/
export const GROUP_PAD = 18;
/** 组头部高度（标的 `mt = 52`）：子卡整体往下让出一个标题条 */
export const GROUP_HEAD = 52;
/** 最小宽 / 高（标的 `Math.max(280, …)` / `Math.max(180, …)`）*/
export const GROUP_MIN_W = 280;
export const GROUP_MIN_H = 180;
/**
 * 写回阈值（标的 `Math.abs(...) <= 1` 才不动）：
 *   子卡微调几像素时不写回 —— 否则每帧都改节点数据，画布一直"脏"，
 *   自动保存被无意义触发，撤销栈也被塞满。
 */
export const GROUP_EPS = 1;

export type GroupBounds = { x: number; y: number; w: number; h: number };

/**
 * 组角色（同角色才有值；混合成员 / 含非业务节点 → null）。
 *
 * ★ 现算不存字段（见文件头④）：成员进出组后角色自动跟着变，
 *   不会出现"组还标着核对表，里面已经混进轮廓"。
 */
export function groupRoleOf(children: readonly NodeModel[]): BusinessRole | null {
    let role: BusinessRole | null = null;
    for (const child of children) {
        const r = businessRoleOfType(child.nodeType);
        if (!r) return null; // 非业务节点不配组（用户口径⑤）
        if (role && role !== r) return null; // 混角色 → 不承认这个组
        role = r;
    }
    return role;
}

/**
 * 组允许的下游节点类型（= 该角色节点的下游，直接查 BUSINESS_FLOW）。
 *
 * 空数组 = 这个组连不出去（例如 BOM 是终点）；null = 组本身不合法（混角色等）。
 * 调用方必须区分这两者：前者要提示"这类卡没有下游"，后者要提示"组内成员不一致"。
 */
export function groupDownstreamOf(children: readonly NodeModel[]): readonly string[] | null {
    const role = groupRoleOf(children);
    if (!role) return null;
    const type = nodeTypeOfRole(role);
    if (!type) return null;
    return BUSINESS_FLOW[type] ?? [];
}

/**
 * 组框的应有几何（标的 L41646-41657 原式）。
 *
 * ⚠ 高度必须用 `visualHeightOf`（标的 rn(t)）而不是 node.h ——
 *   卡片有折叠态/媒体比例，写死 h 会让组框框不住实际显示内容。
 *
 * @param children 组内子卡（空数组返回 null：没有子卡就没有包围盒，不猜一个默认框）
 * @param visualH  取视觉高度的回调。默认 `visualHeightOf(node, null)` ——
 *   第二个参数是 llm 卡的**实测高**（源码 Ro.value[t.id]），规则层拿不到；
 *   组成员是业务卡（核对表/用料表/轮廓/排版…）没有 llm 实测这一路，传 null 走公式分支即可。
 *   留成参数是为了 S4 在视图层能把 measured 注入进来，不必在这里改签名。
 */
export function groupBoundsOf(
    children: readonly NodeModel[],
    visualH: (node: NodeModel) => number = (n) => visualHeightOf(n as never, null),
): GroupBounds | null {
    if (!children.length) return null;
    const left = Math.min(...children.map((c) => c.x));
    const top = Math.min(...children.map((c) => c.y));
    const right = Math.max(...children.map((c) => c.x + c.w));
    const bottom = Math.max(...children.map((c) => c.y + visualH(c)));
    return {
        x: left - GROUP_PAD,
        y: top - GROUP_HEAD - GROUP_PAD,
        w: Math.max(GROUP_MIN_W, right - left + GROUP_PAD * 2),
        h: Math.max(GROUP_MIN_H, bottom - top + GROUP_HEAD + GROUP_PAD * 2),
    };
}

/** 是否需要把组框写回（标的 L41658 的 ±1px 判定，四个量都要比）*/
export function groupBoundsChanged(current: GroupBounds, next: GroupBounds, eps = GROUP_EPS): boolean {
    return (
        Math.abs(current.x - next.x) > eps ||
        Math.abs(current.y - next.y) > eps ||
        Math.abs(current.w - next.w) > eps ||
        Math.abs(current.h - next.h) > eps
    );
}

/**
 * 组摘要（对应标的 ux(l) 的**结构**，但口径换成业务角色）。
 *
 * 标的按媒体类型计数（图片/视频/音频…），我们的组成员是业务卡，
 * 所以按角色计数：「核对表 3 · 轮廓 2」。
 * 顺序固定按角色表声明顺序（不随 Map 插入顺序变），保证同一组成员永远同一串字。
 */
export function groupSummaryOf(children: readonly NodeModel[]): string {
    if (!children.length) return "暂无业务节点";
    const counts = new Map<BusinessRole, number>();
    for (const child of children) {
        const r = businessRoleOfType(child.nodeType);
        if (!r) continue;
        counts.set(r, (counts.get(r) ?? 0) + 1);
    }
    const order: BusinessRole[] = [
        "product",
        "template",
        "dxf",
        "review",
        "sheet",
        "contour",
        "nesting",
        "transform",
        "bom",
    ];
    const parts = order.filter((r) => counts.has(r)).map((r) => `${BUSINESS_ROLE_LABEL[r]} ${counts.get(r)}`);
    return parts.join(" · ") || "暂无业务节点";
}

/* ══════════ 建组校验（S4 用，这里先把规则定死）══════════ */

export type GroupCandidate = {
    /** 可以进组的（同角色且是业务节点）*/
    included: NodeModel[];
    /** 被排除的，带原因 —— 界面必须说出来，不能静默少卡 */
    excluded: Array<{ node: NodeModel; reason: "not-business" | "mixed-role" }>;
    /** 组角色；null = 不能建组 */
    role: BusinessRole | null;
    /** 给用户的结论 */
    ok: boolean;
    message: string;
};

/**
 * 框选后判断能不能建组。
 *
 * 规则顺序（每一步都可能拒绝，且提示语必须不同 —— 用户要知道自己该改哪里）：
 *   ① 少于 2 张业务卡 → 拒绝（标的同样要求 ≥2：「分组至少需要两个有效 nodeId」L43774）
 *   ② 有非业务节点 → **排除它们**，其余同角色就照常建组（提示"已排除 N 张"）
 *   ③ 剩下的混了不同角色 → 拒绝（口径②），并列出混了哪几类
 */
export function evaluateGroupMembers(selected: readonly NodeModel[]): GroupCandidate {
    const business = selected.filter((n) => businessRoleOfType(n.nodeType));
    const excluded: GroupCandidate["excluded"] = [];

    for (const n of selected) {
        if (!businessRoleOfType(n.nodeType)) excluded.push({ node: n, reason: "not-business" });
    }

    if (business.length < 2) {
        return {
            included: business,
            excluded,
            role: null,
            ok: false,
            message: "分组至少需要两张业务卡（核对表 / 用料表 / 轮廓 / 排版…）",
        };
    }

    const role = groupRoleOf(business);
    if (!role) {
        const kinds = [...new Set(business.map((n) => businessRoleOfType(n.nodeType)))].filter(Boolean) as BusinessRole[];
        return {
            included: [],
            excluded: [...excluded, ...business.map((n) => ({ node: n, reason: "mixed-role" as const }))],
            role: null,
            ok: false,
            message: `一个组只能放同一类卡（现在混了：${kinds.map((k) => BUSINESS_ROLE_LABEL[k]).join("、")}）`,
        };
    }

    const downstream = groupDownstreamOf(business);
    if (!downstream || downstream.length === 0) {
        return {
            included: [],
            excluded: business.map((n) => ({ node: n, reason: "mixed-role" as const })),
            role: null,
            ok: false,
            message: `「${BUSINESS_ROLE_LABEL[role]}」没有可批量连接的下游，打组没有意义`,
        };
    }

    return { included: business, excluded, role, ok: true, message: "" };
}
