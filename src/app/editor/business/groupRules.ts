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
import { businessRoleOfType } from "./businessFlow";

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
 * ⚠ **这不是"组的业务角色"。** 组没有自己的业务角色 —— 用户 2026-11-17 口径：
 *   「组不改变任何业务逻辑和流程，只是集中连线而已」。
 *
 *   本函数只回答一个**用于建组校验**的问题："这些成员是不是同一类卡"。
 *   它**不参与**任何下游判定 / 连线契约 / 数据流 —— 那些一律靠**穿透**：
 *   把组还原成成员，用成员自己的 nodeType 去问（见 businessFlow.allowedDownstreamOf）。
 *
 *   （历史上我在这里写过 groupDownstreamOf，给组算了一套"组的下游"，
 *     与标的 `Group → [Sheet]` 那行硬编码同属一类错误 —— 已删除。）
 *
 * ★ 现算不存字段（见文件头④）：成员进出组后角色自动跟着变，
 *   不会出现"组还标着核对表，里面已经混进轮廓"。
/**
 * 组内**业务角色是否唯一**（`null` = 混了不同类型，或含非业务卡）。
 *
 * ★ 2026-11-23 语义变更（用户定稿）：
 *   这个函数**不再**用来"拒绝建组/拒绝入组" —— 异类卡可以自由打组（组 = 纯整理容器）。
 *   它现在的唯一用途是：**决定这个组能不能用「组线」**。
 *
 *   为什么组线必须要求单角色：
 *     组线的端口清单是从**成员**投影出来的（upstreamTypeOf / upstreamPortsOf）。
 *     混角色时 → 类型不确定（该用哪一类？）、端口清单多套（合并即错），
 *     连线会静默挂错口 → 数据串。所以混角色组一律不许拉组线。
 *
 *   成员卡自己的线**不受影响**：成员是独立业务节点，它连谁与组无关。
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
 * ★ 2026-11-17：**组对业务透明** —— 把节点穿透成"真正承载业务语义的那张卡"。
 *
 * 用户口径：「该节点原来是什么样的打组后就是什么样，打组不改变任何业务逻辑和流程，
 *            只是集中连线而已」。
 *
 * 所以业务判定（右键下游候选、连线契约、数据流）**一律不该看到"组"**，
 * 而应看到组成员。本函数就是这件事的**唯一实现**：
 *   · 单卡      → 返回它自己
 *   · 组卡      → 返回其成员（可能多张，同一类）
 *   · 空组      → 空数组（组里没东西 → 没有任何业务语义，菜单自然没有候选）
 *
 * 为什么返回数组而不是一个：组的"集中连线"替代表达的是**一批同类卡**，
 *   下游判定要拿它们全部去问（虽然同角色强制后结论相同，但不能靠这个巧合）。
 */
export function businessNodesOf<T extends { id: string; kind?: string; nodeType?: string; groupId?: string }>(
    node: T,
    all: readonly T[],
): T[] {
    if (node.kind !== "group") return [node];
    return all.filter((n) => n.groupId === node.id && n.kind !== "group");
}
/**
 * ★ 2026-11-23 **掀到底**版穿透（嵌套组专用）。
 *
 * 与 `businessNodesOf` 的区别，一句话：
 *   `businessNodesOf`  只掀一层（组 → 直接子卡）；
 *   `leafBusinessNodesOf` 一直掀到**叶子**（组 → 子组 → 子组的子组 → … → 真正的业务卡）。
 *
 * ══════════ 为什么必须有两个版本，不能只留递归的 ══════════
 *   只掀一层是**拖拽/命中判定**需要的：把卡拖进"外层大组"时，要判断它落在哪一层，
 *   用递归会把层级抹平。
 *   而"这个组真是什么业务类型"必须掀到底：嵌套后只看一层，看到的是"子组卡"，
 *   它的类型是 builtin.group（不是业务类型）→ 所有投影都会误判。
 *
 * ══════════ 防环 ══════════
 *   脏数据可能让 groupId 成环（A 的父是 B，B 的父是 A）。用 Set 挡住，
 *   与 `wouldCycle` / `healGroupBoundsOf` 同一防护口径。
 *
 * @returns 叶子业务卡（顺序稳定：深度优先、按 all 的原顺序）；空组 → 空数组
 */
export function leafBusinessNodesOf<T extends { id: string; kind?: string; nodeType?: string; groupId?: string }>(
    node: T,
    all: readonly T[],
): T[] {
    if (node.kind !== "group") return [node];
    const out: T[] = [];
    const seen = new Set<string>();
    const walk = (groupId: string): void => {
        if (seen.has(groupId)) return;
        seen.add(groupId);
        for (const n of all) {
            if (n.groupId !== groupId) continue;
            if (n.kind === "group") walk(n.id);
            else out.push(n);
        }
    };
    walk(node.id);
    return out;
}

/**
 * 节点在**业务意义上**是什么角色（组 → 掀到底后的叶子共同角色）。
 *
 * ★ 2026-11-23 新增，专治嵌套组的两个误判：
 *   ① 「组里混没混类型」判错 —— 原来把一个"纯核对表的子组"看成"组卡 vs 核对表" ⇒ 误判为混；
 *   ② 「组线该用哪一类的端口」拿不到 —— 看到的是 builtin.group，不是业务类型。
 *
 *   · 单卡          → 它自己的角色
 *   · 组（掀到底）  → 叶子角色；叶子为空 → null；叶子混角色 → null；含非业务卡 → null
 *
 * null 的含义 = **这个节点没有可用的业务语义**（空组 / 混角色 / 叶子全是便签）。
 * 调用方据此决定"能不能当上游连线"，不要自己再判一遍。
 */
export function businessRoleOfNode(
    node: { id: string; kind?: string; nodeType?: string; groupId?: string } | null | undefined,
    all: readonly { id: string; kind?: string; nodeType?: string; groupId?: string }[],
): BusinessRole | null {
    if (!node) return null;
    if (node.kind !== "group") return businessRoleOfType(String(node.nodeType ?? ""));
    return groupRoleOf(leafBusinessNodesOf(node, all) as never);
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
export function groupBoundsOf<T extends { x: number; y: number; w: number }>(
    children: readonly T[],
    visualH: (node: T) => number = (n) => visualHeightOf(n as never, null),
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

/* ══════════════════════════════════════════════════════════════════
 * ★ 2026-11-21 组的**折叠**与**背景色**（等价移植小云雀，用户要求）
 *
 * ══════════ 小云雀的做法（反编译取证：rspack 模块 405226）══════════
 *   setGroupCollapsed: (nodeId, collapsed) => store.transact(e => {
 *     const node = e.nodes[nodeId];
 *     isGroup(node) && ($E(node, collapsed), syncToAsset(node, collapsed))
 *   })
 *
 *   同步到资产时做两件事：
 *     data.collapsed = collapsed.data.collapsed === true
 *     const size = getGroupSize(collapsed);        // C7
 *     if (size) data.expandedSize = {...size};     // ★ 记住展开尺寸
 *     else delete data.expandedSize;
 *
 * ══════════ 我们的等价实现（差异点）══════════
 *   · 它把状态放 `asset.content.data`；我们放 `node.params.business`（现有分组字段的唯一家）
 *   · 它用 `transact` 事务；我们走调用方的 `patchNodes`（同一个原子入口）
 *   · 它折叠后组框**自己缩**；我们同样要缩，但缩成多少由本文件的常量决定
 *
 * ══════════ 为什么必须记 expandedSize ══════════
 *   折叠时组框被改小，展开时必须回到原尺寸。若不留旧值，
 *   展开只能靠"重新按成员算" —— 而成员可能被移动过，尺寸就变了（用户会发现"展开后组变大了"）。
 *   小云雀专门存 expandedSize 就是为这个。照搬。
 * ══════════════════════════════════════════════════════════════════ */

/**
 * 折叠后组卡的**宽度**与**高度** —— 对齐小云雀（用户 2026-11-21 定）。
 *
 * ★ 三次变更记录：
 *   ① 最初写 40（照抄错了，小云雀是 180）
 *   ② 后来按"我们的卡片"改成「宽度不变 + 高 172」—— 用户否掉
 *   ③ 本版：**回到小云雀原值 320 × 180**（用户明确「折叠尺寸要对齐小云雀，不要用我们项目的」）
 *
 * 依据：小云雀模块 12249 的两个常量 x2=320（宽）、yq=180（高），
 *   折叠函数 `$E` 里无条件 `e.w=320; e.h=180`，与组原尺寸无关。
 *   实测也一致（CDP 读到 style.width=320px / style.height=180px）。
 */
export const GROUP_COLLAPSED_W = 320;
export const GROUP_COLLAPSED_H = 180;
/**
 * 折叠后的最小宽度 —— 保留但**不参与正常路径**。
 * 折叠已经是固定 320，这个常量只在销毁/异常数据时兜底用（保持导出兼容）。
 */
export const GROUP_COLLAPSED_MIN_W = 200;

/**
 * ★ 2026-11-21 组背景色板（等价小云雀模块 509171 的 h7 数组）。
 *
 * 用户决策：「用小云雀的」。
 * 8 个色 + default（无 color 字段 = 清除），色值与源码逐字一致：
 *   default/red/brown/olive/green/teal/blue/purple
 *
 * ⚠ 为什么不与便签共用 STICKY_COLORS：
 *   便签是 6 个浅色（#fff1a8 等，为可读文本设计的纸色），
 *   组背景是 8 个深色（#964243 等，为 30% 透明叠加设计的底色）。
 *   两套色板语义不同，混用会让组背景看起来像"贴了张便签"。
 *   上一版我按"共用"实现是错的，已按用户第二次决策改为独立色板。
 *
 * `swatchColor` 是色块展示色；`color` 是实际写入值（default 没有 color = 清除）。
 */
export const GROUP_BACKGROUND_PALETTE = [
    { id: "default", label: "默认背景色", swatchColor: "#E8E8E8" },
    { id: "red", label: "红色", color: "#964243", swatchColor: "#964243" },
    { id: "brown", label: "棕色", color: "#834915", swatchColor: "#834915" },
    { id: "olive", label: "橄榄", color: "#8F8030", swatchColor: "#8F8030" },
    { id: "green", label: "绿色", color: "#3D7344", swatchColor: "#3D7344" },
    { id: "teal", label: "青色", color: "#337282", swatchColor: "#337282" },
    { id: "blue", label: "蓝色", color: "#2B5284", swatchColor: "#2B5284" },
    { id: "purple", label: "紫色", color: "#763886", swatchColor: "#763886" },
] as const;

/**
 * 组背景色的不透明度。
 *
 * ★ 小云雀实测：展开态 surface 的 `opacity: 0.3`；
 *   折叠态走 `::before` 伪元素 + `--xyq-collapsed-group-background-opacity: 0.3`。
 *   两态同一个值，所以提成常量，避免渲染层写两次。
 */
export const GROUP_BACKGROUND_OPACITY = 0.3;

/**
 * 组背景色默认底色（小云雀 `--xyq-group-node-surface-bg: #4848490a`）。
 * 没设颜色时用这个 —— 比全透明多一点层次，让组框在浅色画布上仍可辨识。
 */
export const GROUP_SURFACE_DEFAULT_BG = "rgba(72, 72, 73, 0.04)";

/** 组的展示状态（存在 node.params.business.group 上）*/
export type GroupDisplay = {
    /** 是否折叠。undefined/false = 展开 */
    collapsed?: boolean;
    /** 折叠前的尺寸，展开时恢复。只在折叠期间有意义 */
    expandedSize?: GroupBounds;
    /** 背景色 id（GROUP_BACKGROUND_PALETTE 的 id）*/
    background?: string;
};

/** 读组的展示状态（唯一读入口；不猜默认值，缺省即 undefined）*/
export function groupDisplayOf(node: { params?: unknown }): GroupDisplay {
    const biz = (node.params as { business?: unknown } | undefined)?.business;
    if (!biz || typeof biz !== "object") return {};
    const g = (biz as { group?: unknown }).group;
    if (!g || typeof g !== "object") return {};
    const raw = g as Record<string, unknown>;
    const out: GroupDisplay = {};
    if (raw.collapsed === true) out.collapsed = true;
    const es = raw.expandedSize;
    if (es && typeof es === "object") {
        const e = es as Record<string, unknown>;
        const nums = [e.x, e.y, e.w, e.h].map((v) => Number(v));
        if (nums.every((v) => Number.isFinite(v))) {
            out.expandedSize = { x: nums[0]!, y: nums[1]!, w: nums[2]!, h: nums[3]! };
        }
    }
    if (typeof raw.background === "string" && raw.background) out.background = raw.background;
    return out;
}

/** 组是否折叠（渲染层最常用的一个判定，单独导出避免各处解构）*/
export function isGroupCollapsed(node: { params?: unknown }): boolean {
    return groupDisplayOf(node).collapsed === true;
}

/**
 * ★ 2026-11-24 **「被折叠藏起来」的唯一口径**（原来 EditorStage 里写了两份：
 *   positionedNodes 的 hiddenByCollapse、painter 注入的 collapsedGroupOf）。
 *
 * 沿 groupId 逐级上溯（组可嵌套），返回遇到的**第一个已折叠的组**的 id；
 *   · 不在组里 / 一路都没折叠 → null
 *   · 父链断了（groupId 指向不存在或非组的卡 = 孤儿）→ null（按顶层处理，不藏）
 *   · 成环脏数据 → seen 挡住，不死循环
 *
 * 只读、纯函数：不改任何节点。
 */
export function collapsedAncestorOf(
    node: Pick<NodeModel, "groupId">,
    byId: ReadonlyMap<string, Pick<NodeModel, "id" | "kind" | "groupId" | "params">>,
): string | null {
    let gid = node.groupId;
    const seen = new Set<string>();
    while (gid && !seen.has(gid)) {
        seen.add(gid);
        const owner = byId.get(gid);
        if (!owner || owner.kind !== "group") return null;
        if (isGroupCollapsed(owner)) return owner.id;
        gid = owner.groupId;
    }
    return null;
}

/**
 * 这张卡此刻是否**不在画面上**（被折叠的组藏起来）。
 *
 * 口径与渲染完全一致：**组卡本身永远不藏**（折叠的是"组里的东西"，组卡要留着显示标题条；
 *   嵌套时里层组卡也照旧显示，与原 positionedNodes 行为一致）。
 *
 * 用途（全部走这一个函数，不许再写第二份）：
 *   · 渲染：positionedNodes 只渲染不藏的卡
 *   · 框选 / 吸附：只拿不藏的卡做几何求交（藏起来的卡坐标还在原处，
 *     不过滤就会被框扫到 → 用户框旁边一张卡，组内看不见的成员也被选中
 *     → 打组报「不在同一层」、Delete 误删、拖动误带）
 *   · 选中集：折叠 / 撤销后把已藏起来的卡从选中里去掉（visibleSelectionOf）
 */
export function isHiddenByCollapse(
    node: Pick<NodeModel, "kind" | "groupId">,
    byId: ReadonlyMap<string, Pick<NodeModel, "id" | "kind" | "groupId" | "params">>,
): boolean {
    return node.kind !== "group" && collapsedAncestorOf(node, byId) !== null;
}

/**
 * 选中集里只留**画面上看得见**的卡（不存在的 id 也一并去掉）。
 * 没有要去掉的 → 原样返回同一个数组（调用方可用引用相等判断"没变"，避免无谓重渲染）。
 */
export function visibleSelectionOf(ids: readonly string[], nodes: readonly NodeModel[]): string[] {
    const byId = new Map(nodes.map((n) => [n.id, n] as const));
    const kept = ids.filter((id) => {
        const n = byId.get(id);
        return !!n && !isHiddenByCollapse(n, byId);
    });
    return kept.length === ids.length ? (ids as string[]) : kept;
}

/**
 * 折叠/展开时，组框该变成什么样。
 *
 * @param current 组当前几何
 * @param display 当前展示状态
 * @param nextCollapsed 目标状态
 * @returns 新的几何 + 新的展示状态（调用方一次性写回，避免中间态）
 *
 * ⚠ 展开时优先用 `expandedSize`（用户折叠前的真实尺寸）；
 *   没有记录（老数据/异常）才退回"按成员重算" —— 由调用方传 fallback。
 */
export function groupCollapseGeometry(args: {
    current: GroupBounds;
    display: GroupDisplay;
    nextCollapsed: boolean;
    /** 展开但没记 expandedSize 时的兜底尺寸（通常是 groupBoundsOf 的结果）*/
    fallbackExpanded?: GroupBounds;
}): { bounds: GroupBounds; display: GroupDisplay } {
    const { current, display, nextCollapsed, fallbackExpanded } = args;

    if (nextCollapsed) {
        /* 已经折叠 → 幂等返回 */
        if (display.collapsed) return { bounds: current, display };
        return {
            bounds: {
                x: current.x,
                y: current.y,
                /*
                 * ★ 小云雀原值：折叠后固定 320×180（模块 12249 的 x2/yq），
                 *   与组原尺寸无关（$E 里是无条件赋值）。
                 *   用户 2026-11-21：「折叠尺寸要对齐小云雀，不要用我们项目的」。
                 */
                w: GROUP_COLLAPSED_W,
                h: GROUP_COLLAPSED_H,
            },
            /* ★ 记住展开尺寸（小云雀 C7 的等价）*/
            display: { ...display, collapsed: true, expandedSize: { ...current } },
        };
    }

    /* 展开 */
    const target = display.expandedSize ?? fallbackExpanded ?? current;
    const nextDisplay: GroupDisplay = { ...display, collapsed: false };
    /* 展开后 expandedSize 不再有意义 → 删掉，避免下次折叠时读到过期值 */
    delete nextDisplay.expandedSize;
    return { bounds: { ...target }, display: nextDisplay };
}

/**
 * 背景色 id/色值 → 实际可渲染的 CSS 色值。
 *
 * ★ 2026-11-21 修了一个真实 bug（用户报「背景色没有生效」）：
 *   原实现只按 **id** 查（`palette.find(c => c.id === display.background)`），
 *   但 `setGroupBackground` 写入的是**色值**（`"#964243"` 而不是 `"red"`），
 *   于是永远查不到 → 返回 null → 渲染层拿不到色 → 不生效。
 *
 *   对齐小云雀（模块 509171）：它把色值直接写进 `node.style.background`，
 *   读的时候先 `HB` 校验（isSafeGroupBackground）再直接用。
 *   所以这里：
 *     ① 先当**色值**校验 → 合法就直接返回（正常路径）
 *     ② 不是合法色值 → 再当 **id** 反查（兼容早期按 id 存的数据）
 *
 * @returns CSS 色值；未设色 / 两种格式都不认 → null（渲染层走默认底色）
 */
export function groupBackgroundOf(
    display: GroupDisplay,
    palette: readonly { id: string; color?: string }[] = GROUP_BACKGROUND_PALETTE,
): string | null {
    const v = display.background;
    if (!v) return null;
    /* ① 存的是色值（对齐小云雀，正常路径）*/
    if (isSafeGroupBackground(v)) return v.trim();
    /* ② 兼容旧数据：存的是色板 id */
    const hit = palette.find((c) => c.id === v);
    return hit?.color ?? null;
}

/**
 * 色值 → 色板项（等价小云雀的 kV：反查当前色属于哪个预设）。
 * 用于弹窗里高亮"当前选中项"、以及按钮上的色块显示。
 *
 * @returns 匹配项（含 swatchColor 供 UI 用）；色值非法或不匹配任何预设 → default 项
 */
export function groupBackgroundOptionOf(
    color: string | null | undefined,
    palette: readonly { id: string; color?: string; swatchColor: string }[] = GROUP_BACKGROUND_PALETTE,
): { id: string; color?: string; swatchColor: string } {
    const fallback = palette[0]!;
    if (!color) return fallback;
    const norm = color.trim().toLowerCase();
    return palette.find((c) => c.color && c.color.toLowerCase() === norm) ?? fallback;
}

/**
 * 校验颜色值是否可安全写入（等价小云雀的 HB）。
 *
 * 拒绝 `url(` / `var(` / `image-set(` —— 这三个能把 CSS 注入进 style，
 * 小云雀原式就是这么防的（见模块 509171 的正则）。
 */
export function isSafeGroupBackground(value: unknown): value is string {
    if (typeof value !== "string") return false;
    const t = value.trim();
    if (!t || t.length > 128) return false;
    if (/(?:url|var|image-set)\s*\(/i.test(t)) return false;
    return /^(#[0-9a-f]{3,8}|rgba?\([^)]*\)|hsla?\([^)]*\)|hwb\([^)]*\)|lab\([^)]*\)|lch\([^)]*\)|oklab\([^)]*\)|oklch\([^)]*\)|color\([^)]*\)|transparent|currentcolor)$/i.test(
        t,
    );
}

/** 一张卡的矩形（高度必须用视觉高度，标的 `rn(t)`；用 node.h 会算错折叠卡）*/
export type Rect = { x: number; y: number; w: number; h: number };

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

;



/**
 * 拖动的卡片落在哪个组框里 —— **命中判定唯一实现**。
 *
 * ══════════ 判据：卡片【中心点】在组框内 ══════════
 *   来源：标的的**开源祖先** `Infinite-Canvas/static/js/canvas.js` L15502-15505
 *   （带中文注释的原始设计）：
 *     return cr.cx >= gr.x && cr.cx <= gr.x + gr.w
 *         && cr.cy >= gr.y && cr.cy <= gr.y + gr.h;
 *
 *   为什么不用标的现状（DXOS L64664 的 AABB 相交）：
 *     DXOS 把这里改成"矩形相交"，1px 重叠就算入组 —— 用户实测抱怨
 *     「把其他成员一下子拖进去」。祖先版才是设计原意，且恰好解决该问题。
 *     这是**唯一**一处我们跟更早的原始设计、而不是跟 DXOS 现状。
 *
 * ══════════ 防循环：候选组不能是被拖卡片的后代 ══════════
 *   标的 `vC`（L64661）里有 `!Cw(s, t.id)`，`Cw`（L64666）沿 `group.groupId`
 *   上溯，命中被拖卡片 id 就排除 —— 防止把父组拖进自己的子组。
 *
 *   ⚠ 早前这里写了「Cw 恒为 false」并把它删掉，那是**误读**：
 *     拖**普通卡**时确实恒 false（组的祖先链里只有组）；
 *     但拖**组卡**时成立（组的祖先链可能就是那张被拖的组）。
 *
 * @param card      被拖动卡片的当前矩形（已含拖动位移，高度用视觉高）
 * @param groups    候选组（调用方只传 kind === "group"）
 * @param nodeById  按 id 取节点（上溯祖先用；不传则不做防循环检查）
 */
export function groupHitOf(
    card: { id: string } & Rect,
    groups: readonly ({ id: string } & Rect)[],
    nodeById?: (id: string) => { groupId?: string } | undefined,
): { id: string } | null {
    const cx = card.x + card.w / 2;
    const cy = card.y + card.h / 2;
    for (const g of groups) {
        if (g.id === card.id) continue;
        /* ★ 防循环（标的 Cw）：候选组是被拖卡片的后代 → 不能放 */
        if (nodeById && wouldCycle(g.id, card.id, nodeById)) continue;
        /* ★ 中心点判定（祖先 L15502） */
        if (cx >= g.x && cx <= g.x + g.w && cy >= g.y && cy <= g.y + g.h) return g;
    }
    return null;
}

/**
 * `groupId` 祖先链上是否出现 `targetId`（标的 `Cw` L64666 的等价实现）。
 *
 * 用途：判断「把 a 放进 b」会不会形成循环嵌套。
 * 分支覆盖：自引用、多级祖先、链断裂（祖先 id 已不存在）、成环脏数据（用 Set 挡住）。
 */
export function wouldCycle(
    groupId: string | undefined | null,
    targetId: string,
    nodeById: (id: string) => { groupId?: string } | undefined,
): boolean {
    if (!groupId) return false;
    const seen = new Set<string>();
    let cur: string | undefined | null = groupId;
    while (cur && !seen.has(cur)) {
        if (cur === targetId) return true;
        seen.add(cur);
        cur = nodeById(cur)?.groupId;
    }
    return false;
}

/**
 * 拖入前能不能进这个组（用户口径①：同角色才能成组）。
 *
 * 标的**没有这个限制**（任何卡都能进任何组），是我们加的 ——
 * 因为组的下游 = 成员角色的下游（查 BUSINESS_FLOW），混角色会让组的下游变成不确定。
 * 所以拖入时必须校验；被拒时调用方必须 toast，不能静默不进（否则用户以为进去了）。
 *
 * @returns null = 可以入组；字符串 = 拒绝原因（直接给用户看）
/**
 * 拖入前能不能进这个组。
 *
 * ★ 2026-11-23 用户定稿变更：**取消「同角色」限制**。
 *   标的本就没有这个限制（任何卡都能进任何组），我们当初加它是为了让"组的下游"有唯一答案。
 *   现在用户明确：组是**纯整理容器**，异类卡允许混在一起；
 *   代价是**混角色组不能用组线**（由 groupRoleOf + connectionSnap 三投影共同保证）。
 *
 * 仍然唯一的拦路条件：**非业务节点不能进组**（组卡、便签没有业务含义，进组算不出任何东西）。
 *
 * @returns null = 可以入组；字符串 = 拒绝原因（直接给用户看）
 */
export function canDropIntoGroup(draggedRoles: readonly (BusinessRole | null)[]): string | null {
    if (draggedRoles.some((r) => !r)) return "分组只收业务节点（核对表 / 用料表 / 轮廓 / 排版…）";
    return null;
}

/**
 * ★ 2026-11-17（P1）成员排序 —— **逐行照抄标的 `RH` L6724-6738**（全量存档见
 *   docs/标的分组连线全量.md）。
 *
 * 为什么不能用简单的 `(y, x)` 硬排序（我之前就是这么写的，是错的）：
 *   标的先把成员按 y 排，然后**从每行第一个元素的 y 起**，把
 *   `a[p].y - 行首y <= 24` 的都归为**同一行**，行内再按 `x, y, id` 重排。
 *
 * 也就是说"同一排"允许 24px 的参差 —— 用户摆卡片不可能像素对齐，
 *   硬按 y 排序会把明明同排的卡拆成好几行，网格列数、行高、组框尺寸全都跟着算错。
 *
 * 三处排序键都照原文：
 *   ① 预排序 `d.y - p.y || d.x - p.x || d.id.localeCompare(p.id)`
 *   ② 归行判据 `a[p].y - d <= 24`（注意是与**行首**比，不是与上一个元素比）
 *   ③ 行内重排 `v.x - h.x || v.y - h.y || v.id.localeCompare(h.id)`
 *
 * 不改动入参数组（先浅拷贝再 sort）—— 标的也是 `[...n]`。
 */
export const GROUP_ROW_TOLERANCE = 24;

export function groupOrderOf<T extends { x: number; y: number; id: string }>(members: readonly T[]): T[] {
    const rest = [...members].sort((a, b) => a.y - b.y || a.x - b.x || a.id.localeCompare(b.id));
    const out: T[] = [];
    while (rest.length) {
        const rowTop = rest[0].y;
        let take = 1;
        while (take < rest.length && rest[take].y - rowTop <= GROUP_ROW_TOLERANCE) take += 1;
        out.push(...rest.splice(0, take).sort((a, b) => a.x - b.x || a.y - b.y || a.id.localeCompare(b.id)));
    }
    return out;
}

/* ══════════ 2026-11-17（S7）组卡顶部的「一键整理分组内容」══════════
 *
 * ★ 为什么必须单独一套算法，不能复用画布整理（用户实测指出、已核对原文）：
 *   画布整理 Qh 的作用域是 `cards.filter(be => !be.groupId && …)`（L41608）——
 *   **组内成员因为有 groupId 而被排除**，所以拿画布整理去整理组，等于整理不到东西。
 *   标的给组卡单开了 `FA`（L50934-50969）：自适应**网格**排布，完全不看连线。
 *   这正是用户说的"分组里面卡片不连续性"—— 组里几张核对表之间本来就没有连线。
 */

/** 网格间距（标的 `FA` L50958-50959 的 `Ne * 16`）*/
export const GROUP_GRID_GAP = 16;

/** 参与网格排布的一张成员卡（必须有 id 才能回报落位）*/
export type GroupMemberRect = { id: string } & Rect;

export type GroupGridResult = {
    /** 每张成员的新位置（相对世界坐标）*/
    positions: Array<{ id: string; x: number; y: number }>;
    /** 整理后组框应有的尺寸（照标的 L50963-50964，不是包围盒推导）*/
    bounds: { w: number; h: number };
    columns: number;
    rows: number;
};

/**
 * 组内自适应网格（照标的 `FA` L50938-50964 逐行）。
 *
 * 步骤与标的完全一致：
 *   ① 成员按 **(y, x)** 排序（L50938）—— 阅读顺序，不是 id 也不是插入序
 *   ② 用现有分布算组框宽高比 `T`，钳到 [0.5, 3]（L50945-50949）
 *      —— 为什么用"整理前的分布"定比例：组框现在是扁的就排成多列、是高的就排成多行，
 *         尊重用户摆出来的形状，而不是强行排成正方阵。
 *   ③ 列数 `E = clamp(round(sqrt(n·T)), 1, n)`（L50950），行数 `L = ceil(n/E)`（L50951）
 *   ④ 每列宽 = 该列成员最大 w；每行高 = 该列成员最大 **视觉高度**（L50954-50957）
 *      —— 用最大值而不是平均值：卡片大小不一时不能互相压叠
 *   ⑤ 前缀和 + 16px 间距得到每列 x、每行 y（L50958-50959）
 *   ⑥ 第 i 张放到 (组x + 18 + colX[i%E], 组y + 52 + 18 + rowY[floor(i/E)])（L50961）
 *      —— `52` 是组头部高度，成员永远排在头部下方
 *   ⑦ 组框尺寸按公式重算（L50963-50964），**不是**取成员包围盒
 *
 * 不实现的一条：标的 L50942 对 `imageEditorResultGroup === true` 的组走另一个函数 `Gg`。
 * 我们的组不来自图片编辑结果，那条分支不适用（已登记在十问⑨）。
 *
 * @returns null = 组内没有成员（调用方提示「分组内没有需要整理的节点」，照 L50940）
 */
export function groupGridArrange(
    group: { x: number; y: number },
    members: readonly GroupMemberRect[],
): GroupGridResult | null {
    const n = members.length;
    if (!n) return null;
    /* ① 排序照标的 RH（分行容差 24px），不是硬 (y,x) —— 见 groupOrderOf 注释 */
    const ordered = groupOrderOf(members);

    /* ② 现有分布的宽高比 */
    const gLeft = Math.min(...ordered.map((c) => c.x));
    const gTop = Math.min(...ordered.map((c) => c.y));
    const gRight = Math.max(...ordered.map((c) => c.x + c.w));
    const gBottom = Math.max(...ordered.map((c) => c.y + c.h));
    const spanW = Math.max(1, gRight - gLeft);
    const spanH = Math.max(1, gBottom - gTop);
    const ratio = Math.max(0.5, Math.min(3, spanW / spanH));

    /* ③ 列数 / 行数 */
    const columns = Math.max(1, Math.min(n, Math.round(Math.sqrt(n * ratio))));
    const rows = Math.ceil(n / columns);

    /* ④ 每列最大宽、每行最大高（列按 i%columns 归，行按 slice 归 —— 与标的同）*/
    const colW: number[] = [];
    for (let j = 0; j < columns; j += 1) {
        const inCol = ordered.filter((_c, i) => i % columns === j);
        colW.push(inCol.length ? Math.max(...inCol.map((c) => c.w)) : 0);
    }
    const rowH: number[] = [];
    for (let i = 0; i < rows; i += 1) {
        const inRow = ordered.slice(i * columns, i * columns + columns);
        rowH.push(inRow.length ? Math.max(...inRow.map((c) => c.h)) : 0);
    }

    /* ⑤ 前缀和 + 间距 */
    const colX = colW.map((_w, j) => colW.slice(0, j).reduce((a, b) => a + b, 0) + j * GROUP_GRID_GAP);
    const rowY = rowH.map((_h, i) => rowH.slice(0, i).reduce((a, b) => a + b, 0) + i * GROUP_GRID_GAP);

    /* ⑥ 落位 */
    const positions = ordered.map((c, i) => ({
        id: c.id,
        x: group.x + GROUP_PAD + colX[i % columns],
        y: group.y + GROUP_HEAD + GROUP_PAD + rowY[Math.floor(i / columns)],
    }));

    /* ⑦ 组框尺寸（标的原式：36 = 18*2 左右留白，88 = 52 头部 + 18*2 上下留白）*/
    const sumW = colW.reduce((a, b) => a + b, 0);
    const sumH = rowH.reduce((a, b) => a + b, 0);
    return {
        positions,
        bounds: {
            w: Math.max(GROUP_MIN_W, GROUP_PAD * 2 + sumW + Math.max(0, columns - 1) * GROUP_GRID_GAP),
            h: Math.max(GROUP_MIN_H, GROUP_HEAD + GROUP_PAD * 2 + sumH + Math.max(0, rows - 1) * GROUP_GRID_GAP),
        },
        columns,
        rows,
    };
}

/* ══════════ 2026-11-17（P3）自动收纳 —— 画布载入后的数据修复 ══════════
 *
 * ★ 落点是「载入修复」而不是「拖入提交」：标的 `zA` 的调用点在 L48207，
 *   那一排是**打开画布时的数据修复串**（`Y_ / BA / zA / LL / NL / rX / EL / _9`）。
 *   拖入后组框不包围的真因是原地改对象（已在 P2 修），与 zA 无关 ——
 *   我原先的方案把 zA 接到拖入里，是理解错了，这里按原文归位。
 *
 * 它修的是这种情况：历史数据里组框和成员已经脱节（比如成员被别的画布操作挪走、
 *   或者老版本重算失败），打开时把**成员平移回组框内**，而不是把框放大去够成员。
 */

/** 收纳所需的最小节点形态（用泛型避免和 NodeModel 绑死，migrate 层可直接用）*/
export type ReflowNode = {
    id: string;
    kind?: string;
    x: number;
    y: number;
    w: number;
    h: number;
    groupId?: string;
    updatedAt?: number;
};

/**
 * 照标的 `zA` L50997-51049 逐行实现。
 *
 * 关键顺序与判据（都有原文行号）：
 *   ① 组按**嵌套深度降序**排（L51015 `sort((M,T)=>y(T)-y(M))`，深度 = `pg` L43965 沿 groupId 上溯带防环）
 *      —— 先收纳最深层，父组之后才能量到正确的成员包围盒
 *   ② 成员包围盒与组框**相交就跳过**（L51025：`!(W<=M.x || E>=M.x+M.w || de<=M.y || L>=M.y+rn(M))` → continue）
 *      —— 只在真的脱节时才动，正常画布一次都不会平移任何东西
 *   ③ 脱节时把成员整体平移：偏移 `M.x + 18 - E` / `M.y + 52 + 18 - L`（L51031-51032）
 *      —— 目标是让成员左上角落在「组框 + 18 留白 + 52 头部」处，与 `zy` 的公式互为逆运算
 *   ④ 平移走 `kp`（L50798-50825）语义：**成员里如果还是组，递归带着它的子组一起走**
 *   ⑤ 组框尺寸按成员跨度重算（L51036-51037）
 *   ⑥ 被改动过的组的父组，最后统一再算一次（L51040-51047 的 `Kg` 队列）
 *
 * 不实现：标的 L51028 的结果组分支（`generatedFrom` / `canvasAgentSkillOutput` → `qy`），
 *   理由见重构方案 §六裁剪清单（我们没有生成器结果组）。
 *
 * @returns null = 没有任何改动（调用方据此**不写盘**，避免打开一次画布就脏一遍）
 */
export function groupReflowOnLoad<T extends ReflowNode>(
    nodes: readonly T[],
    visualH: (node: T) => number,
): { nodes: T[]; movedCards: number; resizedGroups: number } | null {
    /* 工作副本：全程只改这份的字段，最后一次性返回新数组 */
    const work: T[] = nodes.map((n) => ({ ...n }));
    const workById = new Map(work.map((n) => [n.id, n]));
    const kidsOf = (gid: string) => work.filter((n) => n.groupId === gid);

    /* ① 嵌套深度（照 pg L43965-43976：沿 groupId 上溯 + seen 防环）*/
    const depthOf = (n: T): number => {
        let d = 0;
        let cur = n.groupId;
        const seen = new Set<string>();
        while (cur && !seen.has(cur)) {
            seen.add(cur);
            d += 1;
            const owner = workById.get(cur);
            cur = owner?.kind === "group" ? owner.groupId : undefined;
        }
        return d;
    };
    const groups = work
        .filter((n) => n.kind === "group")
        .sort((a, b) => depthOf(b) - depthOf(a));

    /* ④ 移动一张卡；组成员若是组，递归带它的子组一起位移（照 kp L50798-50825）*/
    const moveNode = (node: T, x: number, y: number): void => {
        const dx = x - node.x;
        const dy = y - node.y;
        node.x = x;
        node.y = y;
        node.updatedAt = Date.now();
        if (node.kind !== "group" || (!dx && !dy)) return;
        const stack = [node.id];
        const seen = new Set<string>();
        while (stack.length) {
            const gid = stack.pop() as string;
            if (seen.has(gid)) continue;
            seen.add(gid);
            for (const child of kidsOf(gid)) {
                child.x += dx;
                child.y += dy;
                child.updatedAt = Date.now();
                if (child.kind === "group") stack.push(child.id);
            }
        }
    };

    let movedCards = 0;
    let resizedGroups = 0;
    const parentQueue = new Set<string>();

    for (const g of groups) {
        const kids = kidsOf(g.id);
        if (!kids.length) continue;
        const E = Math.min(...kids.map((c) => c.x));
        const L = Math.min(...kids.map((c) => c.y));
        const W = Math.max(...kids.map((c) => c.x + c.w));
        const de = Math.max(...kids.map((c) => c.y + visualH(c)));
        /* ② 相交（没脱节）→ 不动 */
        if (!(W <= g.x || E >= g.x + g.w || de <= g.y || L >= g.y + visualH(g))) continue;
        /* ③ 平移成员回框内（照 L51031-51032 的偏移公式）*/
        const ce = g.x + GROUP_PAD - E;
        const O = g.y + GROUP_HEAD + GROUP_PAD - L;
        for (const le of kids) {
            moveNode(le, le.x + ce, le.y + O);
            movedCards += 1;
        }
        /* ⑤ 组框按成员跨度重算（跨度没变，所以尺寸就是原来的跨度公式）*/
        g.w = Math.max(GROUP_MIN_W, W - E + GROUP_PAD * 2);
        g.h = Math.max(GROUP_MIN_H, de - L + GROUP_HEAD + GROUP_PAD * 2);
        g.updatedAt = Date.now();
        resizedGroups += 1;
        /* ⑥ 父组要跟着重算 */
        if (g.groupId) parentQueue.add(g.groupId);
    }

    if (!movedCards) return null;

    /* ⑥ 沿 groupId 逐层重算祖先包围盒（照 Kg L51062-51072：qy + 递归 + 防环）*/
    const queue = [...parentQueue];
    const seenG = new Set<string>();
    while (queue.length) {
        const gid = queue.shift() as string;
        if (seenG.has(gid)) continue;
        seenG.add(gid);
        const g = workById.get(gid);
        if (!g || g.kind !== "group") continue;
        const b = groupBoundsOf(work.filter((c) => c.groupId === gid), visualH);
        if (b && groupBoundsChanged({ x: g.x, y: g.y, w: g.w, h: g.h }, b)) {
            /*
             * ⚠ 这里的 `Object.assign` **不是** P2 那个 bug：
             *   函数开头已经把整份 nodes 复制成 `work`（`nodes.map(n => ({ ...n }))`），
             *   `g` 是副本，不是调用方的 state 对象 → 原地改不会让引用不变，
             *   因为返回的是全新的 work 数组，React 拿到的每个元素都是新引用。
             *   （P2 的错在于当时 `g` 直接来自 `prev` 数组 —— 那才是原地改 state。）
             *   这个区别必须写清楚，否则下一个读代码的人会以为又踩同一个坑。
             */
            Object.assign(g, b, { updatedAt: Date.now() });
            resizedGroups += 1;
        }
        if (g.groupId) queue.push(g.groupId);
    }
    return { nodes: work, movedCards, resizedGroups };
}

/* ══════════ 2026-11-17（P5）整理作用域扩展 —— 照标的 Qh L41571-41607 ══════════
 *
 * 标的整理按钮是**双语义**（L74423 `Ve.length===1 ? "整理连接节点" : "一键整理"`），
 * 对应 Qh 里的这段逻辑：
 *   ① 选中集先**归并到组**：`be(id) = e.get(id)?.groupId || id`（L41572）
 *   ② 归并后若只剩 **1 个**（`s.size === 1`，L41571），就为它建一张**无向邻接表**（L41573-41594）：
 *        · 连线两端都归并到组后再连边（L41586-41587 `He(be(from), be(to))`）
 *        · 另外把"生成来源"当边（L41589-41593，`generatedFrom`）—— 我们没有生成器，跳过
 *   ③ 从这 1 个点 BFS，把**整个连通体**都纳入作用域（L41595-41606）
 *   ④ 最终作用域 = `cards.filter(!groupId && (!s || s.has(id)))`（L41608）
 *
 * 为什么需要它：用户只点选一条链里的**一张**卡再点整理，
 *   标的会把整条链一起排整齐；我们没有这一步的话，用户得到的是"按这张卡整理全画布"，
 *   结果完全不是他想要的 —— 这正是"整理按钮双语义"里的"整理连接节点"。
 */

/**
 * 计算整理的**实际作用域**（照 Qh L41567-41608）。
 *
 * @param selectedIds 用户选中的卡 id
 * @param connections 全部连线
 * @param cards       全部卡（要 `id` / `kind` / `groupId`）
 * @returns `null` = 整理全画布（没选中任何东西）；否则 = 要整理的具体节点 id 集合
 */
export function connectivityScopeOf(
    selectedIds: readonly string[],
    connections: readonly { from: string; to: string }[],
    cards: readonly { id: string; groupId?: string }[],
): string[] | null {
    if (!selectedIds.length) return null; // 没选 → 整理全画布（Qh L41567 的 `o ? … : null`）

    const parentOf = new Map(cards.map((c) => [c.id, c.groupId]));
    /* ① 归并到组：选中的卡若属于某组，用组 id 代表它（L41572）*/
    const merge = (id: string) => parentOf.get(id) || id;
    const merged = new Set(selectedIds.map(merge));

    /*
     * ③ BFS 扩展 —— **只在归并后恰好 1 个**时才做（L41571 `s?.size === 1`）。
     *   为什么限制 1 个：选中多张时用户意图是"整理我选的这些"，
     *   若还去扩展连通体，会把他没选的卡也挪走 —— 那是越权。
     */
    if (merged.size === 1) {
        /* ② 无向邻接表（L41573-41588），两端都归并到组后再连边 */
        const adj = new Map<string, Set<string>>();
        const link = (a: string, b: string) => {
            if (!a || !b || a === b) return;
            if (!adj.has(a)) adj.set(a, new Set());
            if (!adj.has(b)) adj.set(b, new Set());
            adj.get(a)!.add(b);
            adj.get(b)!.add(a);
        };
        for (const conn of connections) link(merge(conn.from), merge(conn.to));

        /* BFS（L41595-41606）：只沿边扩张，seen 由 set 自身承担 */
        const queue = [...merged];
        while (queue.length) {
            const cur = queue.shift() as string;
            for (const next of adj.get(cur) ?? []) {
                if (!merged.has(next)) {
                    merged.add(next);
                    queue.push(next);
                }
            }
        }
    }

    /*
     * ④ 最终作用域（L41608）：`!groupId && (!s || s.has(id))`
     *   注意 `!groupId` —— **组成员不直接进作用域**，它们是跟着"组 id"走的
     *   （归并后组 id 在集合里，组成员由 organize.js 的归并规则带出）。
     */
    return cards.filter((c) => !c.groupId && merged.has(c.id)).map((c) => c.id);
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
export function evaluateGroupMembers(
    selected: readonly NodeModel[],
    /**
     * ★ 2026-11-23 **必须传全量节点**（默认退回 selected，仅为不破坏旧调用）。
     *
     * 为什么不能只用 selected：
     *   组卡要"掀到底"才知道它里面装的是什么业务卡，而**组内成员不在选中集里**。
     *   拿 selected 当 all 去查组成员 → 永远查到 0 张 → 角色 null
     *   → 组卡被判成"非业务卡" → 用户选「组 + 单卡」打组时组被排除掉。
     *   （实测：同一张组卡，all=全量 时角色 review ✅；all=selected 时 null ❌）
     */
    all: readonly NodeModel[] = selected,
): GroupCandidate {
    /*
     * ★ 2026-11-23 **组卡也能参与打组**（嵌套，用户定稿）。
     *
     * 「只有业务卡才能成组」的口径不变 —— 组卡之所以算，是因为它**里面装的就是业务卡**：
     *   用 `businessRoleOfNode`（掀到底）判：组有单一业务角色 → 它等价于那种业务卡。
     *   便签 / 图片 / 空组 / 混角色的组 → 判不出角色 → 照样排除。
     *
     * 这样「拿一个核对表组 + 一张核对表再打一层」成立，
     * 而「拿一个组 + 一张便签」不成立 —— 符合用户选的 A 方案。
     */
    const isBusinessLike = (n: NodeModel): boolean =>
        n.kind === "group" ? !!businessRoleOfNode(n, all as never) : !!businessRoleOfType(n.nodeType);
    const business = selected.filter(isBusinessLike);
    const excluded: GroupCandidate["excluded"] = [];

    for (const n of selected) {
        /*
         * ★ 2026-11-23 这里必须用 `isBusinessLike`（与上面同一个判据），
         *   不能用 `businessRoleOfType(n.nodeType)` ——
         *   组的 nodeType 是 builtin.group，那个函数对它返回 null，
         *   于是**组卡会被误报成"非业务卡已排除"**（用户实测：选组+单卡打组，
         *   组被排除掉、只把单卡建成了新组）。
         *
         * 同一件事只能有一个判据：`isBusinessLike`。
         */
        if (!isBusinessLike(n)) excluded.push({ node: n, reason: "not-business" });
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

    /*
     * ★ 2026-11-23 用户定稿：**混角色不再拒绝建组**。
     *
     * 原来这里是 `if (!role) return { ok:false, included:[], message:"一个组只能放同一类卡" }`。
     * 现在改成：照收，但 `role` 置 null —— 表示「这个组没有组线语义」。
     *
     * 为什么这样不会出事：组线的合法性由 connectionSnap 的三个投影入口把关
     *   （upstreamTypeOf / upstreamPortsOf 遇到非单角色组 → 返回空），
     *   所以"建得出组、连不出线"是**结构上成立**的，不靠 UI 拦截。
     */
    /*
     * 角色统一由 `businessRoleOfNode`（掀到底）给出：
     *   单卡 → 自己；组卡 → 叶子共同角色。这样 [子组(核对表), 核对表] 判为 review 而不是混角色。
     */
    const roles = business.map((n) => businessRoleOfNode(n, all as never));
    const firstRole = roles[0] ?? null;
    const role = firstRole && roles.every((r) => r === firstRole) ? firstRole : null;

    /* 组内混了不同类型 → 组没有组线语义（role = null），但组照常存在 */
    /*
     * ★ 2026-11-17 删除了一段错误判据：原来这里检查「这个角色有没有可批量连接的下游，
     *   没有就拒绝建组」。那是把"组"当成了有业务用途的东西 —— 与用户口径相反：
     *   「组不改变任何业务逻辑和流程，只是集中连线而已」。
     *   组该不该存在，只取决于"这些成员是不是同类卡"，与它们有没有下游无关。
     *   （BOM 是终点没有下游，但把两张 BOM 打组集中查看完全合理。）
     */
    return { included: business, excluded, role, ok: true, message: "" };
}


/**
 * 载入自愈 —— 把「与组框完全不相交」的成员拉回组框（标的 `zA` L50997 的等价实现）。
 *
 * ══════════ 为什么需要它 ══════════
 *   标的在拖拽中**不重算组框**（`jP` 只改 DOM），所以拖完松手前，成员可能短暂留在
 *   组框外面；正常情况下松手时 `Kg` 会把组框贴合回来。
 *
 *   但历史数据 / 异常中断（关页面、断网、多端并发）会留下「组框在这儿、成员在那儿」
 *   的脏状态。标的用 `zA` 在**载入时**一次性兜底修掉，我们也照做。
 *
 * ══════════ 判据：只有【完全不相交】才修 ══════════
 *   标的原文（L51025）：
 *     if (!(W <= M.x || E >= M.x + M.w || de <= M.y || L >= M.y + rn(M))) continue;
 *   即：成员包围盒与组框【有重叠】时一律跳过。
 *
 *   为什么不修「部分重叠」：用户可能正在把一张卡拖出组（拖到一半、还没松手就刷新），
 *   部分重叠是**合法中间态**；只有完全分离才确定是脏数据。
 *
 * ══════════ 处理顺序：嵌套深的先修 ══════════
 *   标的按 `深度降序` 排序（L51015）。因为先修子组、再修父组，
 *   父组算包围盒时才能用到子组成员**修正后**的位置。
 *
 * @param cards   全部卡片（不改原数组）
 * @param visualH 视觉高（默认按 visualHeightOf，measured 为空）
 * @returns 自愈后的新数组 + 是否改动过
 */
export function healGroupBoundsOf<
    T extends { id: string; kind?: string; groupId?: string; x: number; y: number; w: number; h: number },
>(
    cards: readonly T[],
    visualH: (n: T) => number = (n) => visualHeightOf(n as never, null),
): { cards: T[]; changed: boolean } {
    const groups = cards.filter((c) => c.kind === "group");
    if (!groups.length) return { cards: cards.slice(), changed: false };

    /* 工作副本：后面会就地改坐标，最后整体返回新数组 */
    const work = cards.map((c) => ({ ...c }));
    const byId = new Map(work.map((c) => [c.id, c] as const));

    /** 嵌套深度（沿 groupId 上溯；Set 挡成环脏数据 —— 同标的 L51008） */
    const depthOf = (c: T): number => {
        let d = 0;
        let gid = (c as { groupId?: string }).groupId;
        const seen = new Set<string>();
        while (gid && !seen.has(gid)) {
            seen.add(gid);
            d += 1;
            gid = byId.get(gid)?.groupId;
        }
        return d;
    };

    /* ★ 深度降序：子组先于父组 */
    const ordered = [...groups].sort((a, b) => depthOf(b) - depthOf(a));

    let changed = false;
    const parentIdsToRecompute = new Set<string>();

    for (const g of ordered) {
        const self = byId.get(g.id);
        if (!self) continue;
        const kids = work.filter((c) => c.groupId === g.id);
        if (!kids.length) continue;

        const left = Math.min(...kids.map((c) => c.x));
        const top = Math.min(...kids.map((c) => c.y));
        const right = Math.max(...kids.map((c) => c.x + c.w));
        const bottom = Math.max(...kids.map((c) => c.y + visualH(c as unknown as never)));
        const gh = visualH(self as unknown as never);

        /* ★ 相交（含部分重叠）→ 跳过；只有【完全不相交】才修 */
        const disjoint =
            right <= self.x || left >= self.x + self.w || bottom <= self.y || top >= self.y + gh;
        if (!disjoint) continue;

        /* 把成员整体平移回组框内（组框左上 + PAD / HEAD+PAD） */
        const dx = self.x + GROUP_PAD - left;
        const dy = self.y + GROUP_HEAD + GROUP_PAD - top;
        for (const c of kids) {
            c.x += dx;
            c.y += dy;
        }
        /* 组框按公式重算（与 zy 同口径） */
        self.w = Math.max(GROUP_MIN_W, right - left + GROUP_PAD * 2);
        self.h = Math.max(GROUP_MIN_H, bottom - top + GROUP_HEAD + GROUP_PAD * 2);

        if (self.groupId) parentIdsToRecompute.add(self.groupId);
        changed = true;
    }

    /* 受影响的父组：按精确包围盒重算（标的 zA 末尾的 `for (const M of o) Kg(t, M)`） */
    if (changed && parentIdsToRecompute.size) {
        const queue = [...parentIdsToRecompute];
        const seen = new Set<string>();
        while (queue.length) {
            const gid = queue.shift() as string;
            if (seen.has(gid)) continue;
            seen.add(gid);
            const g = byId.get(gid);
            if (!g || g.kind !== "group") continue;
            const kids = work.filter((c) => c.groupId === gid);
            const b = groupBoundsOf(kids as never, (c) => visualH(c as unknown as never));
            if (!b) continue;
            if (groupBoundsChanged({ x: g.x, y: g.y, w: g.w, h: g.h }, b)) {
                g.x = b.x;
                g.y = b.y;
                g.w = b.w;
                g.h = b.h;
            }
            if (g.groupId) queue.push(g.groupId);
        }
    }

    return { cards: work, changed };
}
