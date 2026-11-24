/**
 * 卡片模型 —— 对应活体 `article.node` 的内联样式与属性。
 *
 * 【全部字段的证据来源】活体深度 9 快照（`snapshot-dom.mjs` 输出）：
 *   · 几何：`<article>` 的内联 style（left/top/width/height/--node-visual-h）
 *   · 种类：class 里的 `kind-<kind>`；修饰类：class 里除 `node`/`kind-*` 外的部分
 *   · 端口：子 `<button class="node-port …">` 的 class 与属性**原文**
 *   · 数据：卡片正文里的文本（表格行列、提示词、文件名与尺寸等）
 *   · 状态：是否带 `.llm-agent-settings`、是否用 `.llm-text-input` 等实测特征
 */

/** 有效 kind —— 只列已从活体证据确认过的（CSS 里还有 conflict/upload 等状态类，不是卡片种类） */
export type NodeKind =
    | "asset"
    | "generator"
    | "group"
    | "image"
    | "image-compare"
    | "junction"
    | "llm"
    | "mosaic"
    /**
     * 设置面板卡（本项目新增，2026-11-06 用户裁定）。
     * 用途：带「设置区 / 按钮区 / 内容区」的业务卡 —— 设置表、轮廓、排版、DXF。
     * 外形参照 LLM 卡；渲染走 bodyRegistry 的 **nodeType 级覆盖**（不按 kind 注册正文），
     * 因为同一种 panel 卡在不同业务节点里内容完全不同。
     * 端口：无通用端口（由各 nodeType 的注册表定义声明，见 ports.ts 的 ioOf 回退）。
     */
    | "panel"
    | "prompt"
    | "sticky"
    | "table";

/**
 * 端口 —— 直接照抄快照里的 class 与属性，**不做任何推断**。
 *
 * 【为什么不能推断】实测 image 卡入端口是 `class="node-port port-in"`（普通端口，带 data-input-port="images"），
 * 而 table 的通道端口才是 `node-port port-in table-channel-port`。
 * 早先按「有 inputPortId 就当 table 通道端口」推断，导致 image 卡端口类名、圆点、颜色全错。
 */
export type NodePort = {
    /** 快照里的 class 原文，例如 "node-port port-in table-channel-port" */
    className: string;
    /** 内层 span 的 class 原文，例如 "node-port-plus" / "table-port-dot" */
    innerClassName?: string;
    /** title 属性原文，例如 "输入连接" / "拖拽连接到其他节点" / "创建输入 2" */
    title?: string;
    /** data-input-port 属性（只有通道端口有），例如 "input-1" / "images" */
    dataInputPort?: string;
    /** 该端口是否带 data-card-id（快照里 table 的「创建输入」按钮就没有） */
    hasCardId?: boolean;
    /** 内联 top 覆盖（如 table 的 "calc(50% + 60px)"），单位 px 的偏移量 */
    offsetY?: number;
};

export type NodeModel = {
    /**
     * 注册表定义快照（标的 `Ak` L30276–30299「补 plugin 快照」的等价物）。
     *
     * 为什么要有：端口有无/位置、连线合法性全部读 `card.pluginDefinition`
     * （connectionGeometry 的 acceptsInput/producesOutput、portsForCard 的插件端口分支）。
     * 不把定义带在卡上，业务卡就永远不出端口 —— 实测 DXF 卡一个端口都没有。
     *
     * 只给业务节点（`infinite-canvas.*`）带：标的的 18 个内置卡不能带，
     * 否则会凭空长出插件端口（行为改变）。
     */
    pluginDefinition?: {
        inputs?: { id: string; title?: string; type?: string }[];
        outputs?: { id: string; title?: string; type?: string }[];
    } | null;
    id: string;
    kind: NodeKind;
    /** 世界坐标 */
    x: number;
    y: number;
    w: number;
    h: number;
    /** --node-visual-h（折叠态视觉高度，标的 Yt(t) 的结果） */
    visualH: number;
    /**
     * 结构类：直接照抄快照里 `article` 的 class（去掉运行时状态类）。
     * 为什么照抄而不是拼条件：活体 class 有 14 个条件（L68066-68086），
     * 手拼必然漏；状态类（selected / drop-target / …）由运行时另加。
     */
    /**
     * 节点实现类型（源码 `nodeType`，如 "builtin.color-restore"）。
     * 影响缩放：Gi(t)= nodeType==="builtin.color-restore" → freeform 且最小尺寸 320×360。
     */
    nodeType?: string;
    /** 媒体原始像素尺寸（源码 zi(t).w/.h）；等比缩放用它算高度 `Pl(de, w, h)` */
    mediaSize?: { w: number; h: number };
    /** 节点类型版本号（源码 nodeVersion；内置类型全部为 1，见 nodeRegistry.ts） */
    nodeVersion?: number;
    /** 状态版本号（源码 stateVersion；内置类型全部为 1） */
    stateVersion?: number;
    /**
     * 运行态 —— **标的原生字段**（源码 Bn 工厂默认 `run:{status:"idle"}` L50555；
     * `run.status` 是全部可运行节点的单一真相：反编译源 L45414 running 集合、
     * L71444 `run.startedAt` 蒙层计时、L71558 `state-${run.status}` 徽标、
     * L68891 按钮三态「运行/重试/取消运行」、L69316 输入禁用判据，全部读它）。
     *
     * ★ 2026-11-07 定稿：识别任务状态**也写这里**（不另造 business.job —— 同一件事
     *   两个字段就是第二真相）。status **直通后端原值**（不换算，换算只在 run.ts 一处）；
     *   taskId/done/total 是识别任务的补充。
     */
    run?: {
        /** 后端原值直通：idle/ready/running/error（标的原生）+ pending/done/failed/cancelled（识别任务） */
        status: string;
        /** 识别任务 id（刷新后据此续轮询；复制画布时清空——它属于原画布的任务） */
        taskId?: string;
        /** 进度：已完成张数 / 总张数（只用于显示，判据看 status） */
        done?: number;
        total?: number;
        /** 失败原因（后端原话；error 态卡片直接显示它） */
        error?: string;
        /** 开始时刻（毫秒）—— 蒙层计时器读它（标的 data-generation-started-at 同款） */
        startedAt?: number;
    };
    /**
     * llm 运行结果 —— **卡片顶层字段**（源码 jL L58636 `t.textResult = null`；
     *   BL L58740 读 `t.textResult?.agentStatus`；正文 L69408 读 `l.textResult.agentRunId`）
     * 之前放在 data 下 = 第二口径，现统一到顶层。
     */
    textResult?: {
        agentRunId?: string;
        agentStatus?: "running" | "failed" | "waiting_user" | "completed" | "cancelled" | string;
    };
    /** 分组归属（源码 `card.groupId`，指向 group 卡 id） */
    groupId?: string;
    /** 已打的标签（对标小云雀 node.labelRefs：只存 id，名称/颜色在文档级 nodeLabels 目录里） */
    labelRefs?: Record<string, true>;
    /** 结果（源码 `result`：Bn 里用 `result.w/h` 算高；to(t) 返回它） */
    result?: { kind: "image" | "video" | "audio" | "file"; url?: string; w?: number; h?: number } | null;
    /** 输入（源码 `inputs[]`：QS 用它推 nodeType；连线落点也用） */
    /**
     * 输入项 —— 形状取自真实画布文档（60-画布文档-真实数据.json）：
     *   { nodeId, url:"/api/fs/raw/<id>", role:"input", name, kind:"image", w, h }
     * 源码 zi(t)=result||inputs[0]、to(t) 同理 → 缺 inputs 会让"能否输出/输入"判据失真。
     */
    inputs?: {
        nodeId?: string;
        id?: string;
        kind?: string;
        url?: string;
        role?: string;
        name?: string;
        w?: number;
        h?: number;
    }[];
    /** 卡片标题（源码 title；创建时由各创建函数写入） */
    title?: string;
    /** 应用标识（源码 appId，例如 canvas.generate.image） */
    appId?: string;
    /** 卡片参数（源码 params，创建函数给默认值；目前不参与渲染） */
    params?: Record<string, unknown>;
    /** 转接点的 hub 数据（源码 m4 写入） */
    hub?: { kind: string; outputCardIds: string[] };
    createdAt?: number;
    updatedAt?: number;
    /**
     * 手动尺寸标志 —— 源码 a6(t)（L46847-46878）在**缩放开始时**写入：
     *   llm → llmManualSize；table → tableManualSize；
     *   生成类 → generationManualSize；有媒体的非生成类 → mediaManualSize。
     * 一旦为真，rn(t) 就直接返回 t.h（不再用测量高/媒体比例）。
     */
    manual?: { llm?: boolean; table?: boolean; generation?: boolean; media?: boolean };
    classes: string[];
    /** 端口（顺序即 DOM 顺序） */
    ports: NodePort[];
    /** 卡片状态位（来自快照实测） */
    flags?: {
        /** llm：执行模式为 Agent（多出 .llm-agent-settings，输出行换成状态文本 + 开始执行） */
        agentMode?: boolean;
        /** llm：输入模式 media=缩略图 / text=文本输入按钮 */
        inputMode?: "media" | "text";
    };
    /** 卡片数据（按类型分组，见 NodeData） */
    data?: NodeData;
};

/** 连线（源码 connections 元素）：L30562 实测结构 + L34445 的 fromPort/toPort 语义 */
export type ConnectionModel = {
    id: string;
    from: string;
    to: string;
    fromPort?: string;
    toPort?: string;
    /** flow = 数据流；ref = 引用（源码两种都出现） */
    kind?: "flow" | "ref";
};


/** 卡片数据（来自快照提取；按类型分组，禁止 any） */
export type NodeData = {
        /** asset：文件名与尺寸 */
        name?: string;
        meta?: string;
        /** 卡片头部标题与副标题（活体实测：llm 模式「LLM／多模态分析」，Agent 模式「Agent／自动执行」） */
        title?: string;
        subtitle?: string;
        /** llm：提示词原文 */
        prompt?: string;
        /** llm：文本输入按钮上的文案（inputMode=text 时） */
        textInputLabel?: string;
        /** llm：Agent 模式下输出行的状态文本 */
        agentStatus?: string;
        /** table：表头与单元格 */
        columns?: string[];
        rows?: string[][];
    /** 生成卡输出（源码 generation-result 里遍历 It.outputs，L18751） */
    generationOutputs?: { url?: string; kind?: string; name?: string }[];
    /** 生成卡错误文案（源码 generation-preview-error / gen-err，L18311/L38307） */
    generationError?: string;
    /** 生成开始时间戳（源码 data-generation-started-at，L37097，用于进度） */
    generationStartedAt?: number;

    /** llm 技能（源码 lc(l)?.description / Yi(l)，L69405） */
    skill?: { description?: string; mode?: "agent" | "text" };
    /**
     * 会话消息（源码 $1(l) 遍历 L69229，字段 createdAt/role/text）。
     * ⚠ $1 的定义未定位（不是普通 function，可能是 computed）→ 暂存卡片 data，登记待查。
     */
    chatMessages?: { createdAt: number; role: "user" | "assistant"; text: string }[];
};
