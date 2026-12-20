/**
 * businessFlow.ts —— 「哪种上游能长出哪种下游」的**唯一规则表**（纯数据）。
 *
 * 来源：源项目 `components/canvas/nodes/business-nodes.tsx` L55-76 的 `BUSINESS_FLOW`（逐条照抄）。
 * 用途（用户口径 2026-11-08）：从节点拉线到空白处弹出的「新建下游节点」菜单，
 *   **只列能接在这条线后面的节点**，不是把所有业务节点都摆出来。
 *
 * ★ 为什么单独一张表：
 *   菜单过滤、端口校验、Agent 的"引用该节点生成"都要问同一个问题——
 *   "这个上游能接什么下游"。三处各写 if 必然漂移，所以规则只在这里定义一次。
 */
import { BUSINESS_NODE_TYPES } from "./plugin";
import type { BusinessRole } from "./types";

/**
 * 上游节点类型 → 允许生成的业务节点类型列表。
 * 顺序即菜单里的显示顺序（源项目原顺序）。
 *
 * 逐条对照源项目注释：
 *   Image        → [Review, Contour]        图片进来先出核对表，也可直接做轮廓
 *   Dxf          → [Review, Nesting]       ★ 与源项目不同，见下方「偏离登记」
 *   TemplateImage→ [Review, Contour]        模板图片同样是"一页图纸"
 *   ProductImage → [TemplateImage, Dxf]     产品主图是流程源头，下游是模板图与 DXF
 *   Review       → [Contour, Sheet]         核对完成后 → 轮廓 / 用料表
 *   Group        → 按成员角色查 BUSINESS_FLOW（不另写表，见 business/groupRules.groupDownstreamOf）
 *                  ★2026-11-17 语义定稿：组是**折叠**，不是"快捷创建 N 条线" ——
 *                    画布上只有 1 条线（组→下游），下游收到组内每一张卡的数据。
 *                    旧注释写"组内每张各连一条"是错的：那样后来加进组的卡不会自动连过去。
 *                    实现见 flow/source.ts 的 collectInboundSources（唯一展开点）。
 *   Sheet        → [Nesting, Costing]       用料表完成 → 排版 / 直接进核算
 *   Nesting      → [Costing]                排版完成 → 核算
 *   Costing      → [Bom]                    核算完成 → BOM
 *   Bom          → []                       终点
 *
 * ── 偏离登记（用户 2026-11-08 裁定，源项目原文不同）──
 *   源项目 L58：Dxf → [Review, Contour]
 *   本项目：    Dxf → [Review, Nesting]      —— **DXF 不连轮廓节点**
 *   理由（用户原话）：「DXF 不要连轮廓，DXF 后面会直连排版，都已经是轮廓了」。
 *     DXF 解析出来的裁片几何本身就是轮廓（矢量），不需要再"提一次轮廓"；
 *     源项目 upstream-source.ts L68 那句注释「它的裁片几何本身就是轮廓，走另一条路」
 *     —— 那条"另一条路"用户已明确：DXF 直连排版。
 *   连带效果：轮廓节点的底图只可能来自 模板图片 / 产品主图（经核对表或直连），
 *     这与 upstream-source.ts 里 bitmapSourceOf 对 DXF 返回 null 的实现一致。
 *
 * ⚠ 当前我们已实现的业务节点只有：产品主图 / 模板图片 / DXF / 核对表 / 用料表 / 轮廓。
 *   表里出现的 Nesting / Costing / Bom 是**目标形态**（节点还没建），
 *   菜单按"已注册节点"再过滤一次，所以不会出现点不到的条目。
 */
/**
 * 尚未注册的"目标形态"节点类型（源项目有、我们还没做到）。
 *
 * 为什么在这里声明而不是塞进 BUSINESS_NODE_TYPES：
 *   那张表是"已存在、可注册的节点"，混进未实现项会让建卡/注册表出现点不到的类型。
 *   但字符串总得有一处定义 —— 就这里，别处不许再抄一遍裸字符串。
 * 菜单会按"已注册节点"再过滤一次，所以这些类型不会变成点得到的条目。
 */
export const FUTURE_NODE_TYPES = {
    contour: BUSINESS_NODE_TYPES.contour,
    nesting: BUSINESS_NODE_TYPES.nesting,
    costing: "infinite-canvas.costing",
    bom: "infinite-canvas.bom",
} as const;

/**
 * 节点类型 → 业务角色（**唯一映射**）。
 *
 * 【为什么必须有这张表（2026-11-08 实测的真 bug）】
 *   `businessOf()` 有一道有意的守卫：`params.business` 里**没有 role 就当作"不是业务数据"**，
 *   返回 null（见 types.ts）。而轮廓节点**建卡时从来没人写过 role** ——
 *   于是它 `params.business.contour` 里存的来源/几何/状态，**任何读取方都读不到**：
 *     · 卡片显示"未接底图"
 *     · 提取函数 0 毫秒返回 no-source
 *     · 引擎明明把 source 写进去了（日志里 adopted.changed=true），也是白写
 *     · `withBusiness` 用 `businessOf(node) ?? {}` 打底 → 每次写都往一个永远读不出来的对象里加字段
 *   其它业务卡没暴露这个问题，是因为它们的 role 在"上传图纸/解析 DXF/识别核对表"时顺手写进去了；
 *   轮廓卡没有"上传"这一步，所以从来没有 role。
 *
 * 【为什么放这里而不是建在卡片里】
 *   role 是业务语义，映射属于业务层；建卡入口只查表、不自己判断类型。
 *   卡片更不许"猜着补 role"—— 那会让 role 变成可选字段，守卫就废了。
 */
export const BUSINESS_ROLE_OF_TYPE: Record<string, BusinessRole> = {
    [BUSINESS_NODE_TYPES.productImage]: "product",
    [BUSINESS_NODE_TYPES.templateImage]: "template",
    [BUSINESS_NODE_TYPES.dxf]: "dxf",
    [BUSINESS_NODE_TYPES.review]: "review",
    [BUSINESS_NODE_TYPES.sheet]: "sheet",
    [FUTURE_NODE_TYPES.contour]: "contour",
    [FUTURE_NODE_TYPES.nesting]: "nesting",
    /** 变换：改规格/尺寸/单价/利用率，下游只有 BOM（用户 2026-11-10 定稿） */
    [BUSINESS_NODE_TYPES.transform]: "transform",
    /**
     * ★ 2026-11-17 补漏：`BusinessRole` 声明了 `bom`、`BUSINESS_FLOW` 里也有 `Bom → []`，
     *   但这张映射表当初漏了 bom —— 后果是 `businessRoleOfType(bom)` 返回 null，
     *   BOM 卡被判成"非业务节点"：不能打组、不参与业务判定、连线契约也不校验它。
     *   （由「BOM 是终点没有下游，但两张 BOM 打组完全合理」这条口径测出来的。）
     */
    [FUTURE_NODE_TYPES.bom]: "bom",
    /** Agent 生图：接模板图片/产品主图作为生图输入，输出复用 image 这种数据形态（2026-12-20 新增）。 */
    [BUSINESS_NODE_TYPES.imageGenerate]: "image-generate",
};

/** 按节点类型查业务角色（没有 = 不是业务节点，返回 null，不猜） */
export function businessRoleOfType(nodeType: string | null | undefined): BusinessRole | null {
    if (!nodeType) return null;
    return BUSINESS_ROLE_OF_TYPE[nodeType] ?? null;
}



export const BUSINESS_FLOW: Record<string, readonly string[]> = {
    /**
     * 产品主图的下游（2026-12-09 定稿）。
     *
     * 两个出口、两个接收方，语义分工：
     *   · 「产品主图」= 图片 → **BOM 卡**（导出嵌图）
     *   · 「产品规格」= 规格/尺寸/米数/类别 → **变换卡**（提供原始规格做加减）
     *   · 「产品主图 → 模板图片 / DXF」这条链**不用**了（用户口径）：模板图都是单独上传的，
     *     DXF 也没有输入口。
     *
     * 规格之后不再单独连线：变换卡把**加减过尺寸的规格**作为行的上下文
     * （每行 payload 带 spec）随「数据」口一起传给 BOM —— 所以 BOM 只需要
     * 一根数据线 + 一根图片线，不会出现"同两张卡两根规格线"。
     */
    /**
     * ★ 2026-12-20 两条下游都追加了 imageGenerate（Agent 生图卡）——纯增量，
     *   不删除/不替换原有条目：产品主图/模板图片直连轮廓卡的流程完全不受影响，
     *   生图卡只是多出来的一个可选下游。
     */
    [BUSINESS_NODE_TYPES.productImage]: [BUSINESS_NODE_TYPES.transform, FUTURE_NODE_TYPES.bom, BUSINESS_NODE_TYPES.imageGenerate],
    [BUSINESS_NODE_TYPES.templateImage]: [BUSINESS_NODE_TYPES.review, FUTURE_NODE_TYPES.contour, BUSINESS_NODE_TYPES.imageGenerate],
    /**
     * ★ 2026-12-20 新增：生图卡的下游——可以接着连轮廓卡（输出的是 sourceKind:"image"，
     *   与模板图片同形态）。
     */
    [BUSINESS_NODE_TYPES.imageGenerate]: [FUTURE_NODE_TYPES.contour],
    /**
     * DXF 的下游。
     *
     * ★2026-11-14 撤销一次错误改动：这里曾补过 `contour`，**已退回**。
     *   理由见 contourNodes.tsx 的注释 —— DXF 连到轮廓卡在代码链路上不建帧、
     *   不产轮廓、也不影响绑定，给它开路只会多一条"连上但什么都不发生"的死路。
     *   本项目最忌讳的就是这种：用户连了线、界面没报错、数据却没动。
     */
    [BUSINESS_NODE_TYPES.dxf]: [BUSINESS_NODE_TYPES.review, FUTURE_NODE_TYPES.nesting],
    /**
     * ★ 2026-11-09 用户口径：**核对表也要能直连排版**。
     *   源项目是 Review → [Contour, Sheet]（排版只从用料表来）；
     *   本项目的业务流是「DXF/轮廓 都过核对表，再由核对表把 分类+数量 交给排版」，
     *   所以把 nesting 加进核对表的下游。
     */
    [BUSINESS_NODE_TYPES.review]: [FUTURE_NODE_TYPES.contour, BUSINESS_NODE_TYPES.sheet, FUTURE_NODE_TYPES.nesting],
    /**
     * ★ 2026-11-10 用户定稿：**用料表不再是排版的上游**。
     *   依据（代码本来就是这样，只是连线没摆对）：queries.ts:273-278
     *     「数据（分类/名称/尺寸/数量/行身份）来自核对表的行；几何来自 DXF 或轮廓」
     *     —— layoutModelOf 根本不读用料表。
     *   用料表的下游只有 BOM（将来加「变换」后是 变换 → BOM）。
     */
    /*
     * 用料表的下游：变换 / BOM / **排版**。
     * ★ 排版是 2026-11-11 补回来的 —— 原先只剩 [transform, bom]：
     *   做「用料表→变换→BOM」那条链时把 nesting 覆盖掉了（不是新增，是替换），
     *   结果从用料表拉线到空白处，菜单里根本不出现「排版」，用户接不上一维排版的数据源。
     *
     * ⚠ 这里只修「菜单给不给建」；「数据进哪个口」由节点声明的 ports 契约管
     *   （见 register.ts 的 BusinessPortSemantics）。
     */
    [BUSINESS_NODE_TYPES.sheet]: [
        BUSINESS_NODE_TYPES.transform,
        FUTURE_NODE_TYPES.bom,
        FUTURE_NODE_TYPES.nesting,
        /**
         * ★ 2026-11-14 补：用料表 → **轮廓**。
         *
         * 用户原话："端口只有核对表，但是连核对表也能实现，语义模糊"。
         * 实际是两处不一致：
         *   · 轮廓卡的 rows 口 accepts 只写 review（拉线吸附时用料表没候选）
         *   · 这里用料表的下游又没有 contour（下拉菜单里根本不给建这条线）
         * 而轮廓卡读行看的是 `sourceKind === "rows"`（contour.ts:60 起），
         * 核对表与用料表产的是**同一套 12 列行** → 数据侧本来就通，只是声明挡住了。
         *
         * 为什么必须允许：用料表 = 多张核对表的汇总，占位规划/矩形轮廓直接从汇总走
         * 才不用一张张核对表去连（用户 2026-11-14 要的"用料表直接自动创建矩形轮廓"）。
         */
        FUTURE_NODE_TYPES.contour,
    ],
    /**
     * ★ 2026-11-10 用户定稿：变换 → BOM。
     *   变换的输出是与用料表**同构的 12 列行**（bomNodes.tsx 注释：
     *   「BOM 输入允许来自用料表 或 变换，同一套 12 列行契约，下游不用关心是谁」），
     *   所以 BOM 卡一行都不用改。
     *   用料表仍然可以直连 BOM（保留两条路）。
     */
    [BUSINESS_NODE_TYPES.transform]: [FUTURE_NODE_TYPES.bom],
    /**
     * ⚠ 这一条是**我们新增**，源项目 BUSINESS_FLOW 里没有 Contour 作为 key。
     * 理由（合理但是推断，不是抄）：轮廓的产物是排版/算料的输入。
     * 用户尚未裁定要不要留（已上报）；留着不会造成错误行为（nesting 未注册 → 菜单过滤掉），
     * 但**不能假装它是源项目口径**，所以在这里明写。
     */
    [FUTURE_NODE_TYPES.contour]: [FUTURE_NODE_TYPES.nesting],
    /**
     * ★ 2026-11-10 用户定稿：排版 → 变换（**利用率注入链首**）。
     *
     * 这里原本是"排版直连 BOM 的中间状态"，注释写着"等变换节点建好就改成指向变换，
     * 利用率注入的唯一入口是变换节点（甲方案）" —— 变换节点已建好，按定稿落地。
     *
     * 数据怎么走（用户 2026-11-10 第二轮确认「反写利用率属于变换一种」）：
     *   排版产出「每类物料的材料利用率」→（见 flow/producers.ts 的 nestingProducer）
     *   → 变换自动变成 setUtil 操作 → BOM。
     *   不再跨节点改用料表：断线即失效、每一类可单独撤销、上游不被污染。
     */
    [FUTURE_NODE_TYPES.nesting]: [BUSINESS_NODE_TYPES.transform],
    [FUTURE_NODE_TYPES.bom]: [],
};

/** 编组节点类型（源项目 Group 的下游是用料表：批量连线快捷方式） */
export const GROUP_NODE_TYPE = "builtin.group";

/**
 * 这个上游节点**允许**接哪些下游业务节点。
 *
 * @param upstreamType 上游节点类型；传 null（从空白处新建）→ 返回 null 表示"不限制"
 * @returns 允许的下游类型集合；null 表示没有上游（不过滤）
 *
 * ★ 2026-11-17 用户口径纠正：「组不改变任何业务逻辑和流程，只是集中连线而已」。
 *
 *   原来这里有一行 `if (upstreamType === GROUP_NODE_TYPE) return new Set([sheet])`
 *   （从标的 `Group → [Sheet]` 抄来的）——**那是错的**：
 *   它给容器编了一套独立的业务语义，于是"模板图片组"能连用料表、
 *   而"模板图片"不能，两者行为不一致，用户实测报「逻辑语义混乱」。
 *
 *   正确做法：**组在业务判定时透明穿透成成员**（见 EditorStage 的 membersOf / roleOf），
 *   所以本函数**永远不会收到组类型** —— 调用方必须先穿透。
 *   真收到了（老数据/异常路径），走下面的默认分支：表里没有 → 不让接，
 *   这是"未知类型不放行"的安全默认，而不是给组编规则。
 */
export function allowedDownstreamOf(upstreamType: string | null | undefined): Set<string> | null {
    if (!upstreamType) return null;
    const list = BUSINESS_FLOW[upstreamType];
    return list ? new Set(list) : new Set(); // 表里没有 = 不认识这种上游 → 不让接任何下游
}