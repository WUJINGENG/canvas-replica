/**
 * 业务数据契约 —— 业务节点的数据**只放这一处**：`params.business`。
 *
 * 【为什么要有这个文件】
 *   业务线的数据有几种：图纸附件（后端 path）、12 列行、DXF 指纹、画布身份。
 *   不立规矩的话，它们会散落到 `params` 顶层、`params.protocolParams`、甚至 `result` 里，
 *   谁读谁写各写一遍 —— 这正是前面踩过的「同一件事两处处理」的根源。
 *   所以：**一个命名空间，一套读写函数，全局唯一入口。**
 *
 * 【与既有 params 的关系（互不侵占）】
 *   params.prompt / mode / engine …    通用默认值（tkCard 工厂给的，保持不动）
 *   params.protocolParams              各卡私有参数（表格的 columns/rows 在这里，保持不动）
 *   params.business                    ← 本文件管的：业务数据唯一命名空间
 *
 * 【身份字段的来源（照源项目）】
 *   源项目 `withCanvasIdentity`：建业务节点时从**画布级**身份继承到节点上。
 *   画布级身份的唯一来源是 `CanvasDoc`（modelNumber / supplier / meta.*），
 *   节点自带一份是为了「一个画布内多套规格时各存各的」。
 */
import type { NodeModel } from "../nodes/nodeModel";
import type { ReviewSync } from "./sync";
import type { ContourParams } from "./contour/params";
import type { ReviewRow } from "./reviewRows";
import type { UsageLedger } from "./layout/usageLedger";
import type { MaterialKind } from "./layout/materialRules";

/**
 * 业务角色 —— 这张卡在业务线里是干什么的。
 * 这是业务语义的**唯一标签**（不再靠 nodeType 反推用途）。
 */
export type BusinessRole =
    /** 产品主图（评审报告解析出来的那张；一个画布只有一张，是流程源头） */
    | "product"
    /** 模板图片（用户上传的图纸） */
    | "template"
    /** DXF 图纸 */
    | "dxf"
    /** 核对表 */
    | "review"
    /** 用料表 */
    | "sheet"
    /** 排版 */
    | "nesting"
    /**
     * BOM（核算结果卡）。
     * ⚠ 这里**没有 costing**：核算表节点已被裁掉 —— 变换层 0 处读核算表列
     *   （实测 grep COL. = 0），它本来就只作用在用料表侧；核算表只是引擎的中间产物，
     *   我们算它（BOM 由它派生，bom.js:55）但不在画布上显示它。
     */
    | "bom"
    /** 轮廓 */
    | "contour"
    /**
     * 变换（改规格/尺寸/单价/利用率，再交给 BOM）。
     * 用户 2026-11-10 定稿：做成独立业务节点，连线 用料表 → 变换 → BOM。
     * 依据：bomNodes.tsx 注释「BOM 输入允许来自用料表 或 变换」；
     *      businessFlow.ts 注释「将来加变换后是 变换 → BOM」。
     */
    | "transform"
    /**
     * Agent image-generate node (added 2026-12-20).
     * The node takes template-image / product-image as input, calls the backend
     * to generate a new image, and writes it into its own business.attachment —
     * so it exposes sourceKind:"image" to downstream via the existing imageProducer.
     */
    | "image-generate";

/**
 * 业务角色的**中文名**（唯一一份）。
 *
 * 为什么要单独成表而不是各处写死：分组摘要要显示「核对表 3 · 轮廓 2」、
 *   建组提示要说「已排除 N 张非业务卡」、菜单与断言都要引用同一个名字。
 *   散着写就会出现「review / 核对表 / 校对表」三种叫法。
 *
 * ★ 加新 role 时必须在这里补一行 —— 漏了会退化成显示英文 role（比空着更难查）。
 */
export const BUSINESS_ROLE_LABEL: Record<BusinessRole, string> = {
    product: "产品主图",
    template: "模板图片",
    dxf: "DXF 图纸",
    review: "核对表",
    sheet: "用料表",
    nesting: "排版",
    bom: "BOM",
    contour: "轮廓",
    "image-generate": "Agent 生图",
    transform: "变换",
};

/**
 * 附件（原图存后端附件仓库，节点只存相对路径）。
 * 字段口径照源项目 `types/canvas.ts` 的 CanvasAttachmentFile。
 */
export type BusinessAttachment = {
    /** 后端附件仓库相对路径，形如 `attachments/<账号id>/<文件名>-<sha1前16位>.dxf` */
    path: string;
    fileName: string;
    mimeType?: string;
    /** 原始像素/图纸尺寸（图片节点用得上；DXF 可为空） */
    width?: number;
    height?: number;
};

/**
 * 产品规格（= 一个**规格**的全部信息，挂在**产品主图节点**上，2026-12-09 定稿）。
 *
 * 【为什么从画布级挪到主图节点】
 *   用户口径：一个画布 = **一个型号**（型号不变），但同一型号可以有**多份规格**
 *   （尺寸 / 规格 / 产品主图各不同）。原来这些字段全在 canvas_documents.meta，
 *   一画布只能存一份 —— 第二份必然覆盖第一份。
 *   挪到主图节点后：一张主图卡 = 一个规格，规格数据靠**连线**传给变换卡 / BOM 卡，
 *   与轮廓/核对表/用料表的数据流同一套口径（数据自带归属身份，按连线取用）。
 *
 * 【归属】规格的唯一 owner = 产品主图节点的 `business.spec`；
 *   读取唯一入口 = business/productSpecOf.productSpecOf（按 product 端口取）。
 */
export type BusinessProductSpec = {
    /** 规格名（用户在卡上填，用于区分同一型号的多份规格；空串 = 未命名） */
    name?: string;
    /** 规格原文（评审报告「产品规格」，如 左双+右双） */
    productSpec?: string;
    /** 产品尺寸（评审报告「产品尺寸」，如 280*101*92） */
    productSize?: string;
    /** 尺寸米数（评审报告推出，如 "2.8米"） */
    sizeM?: string;
    /** 类别（评审报告推出：功能沙发 / 休闲沙发…） */
    category?: string;
    /** 这份规格来自哪份评审报告（文件名 / 大小 / 上传时间） */
    reviewReport?: {
        fileName?: string;
        size?: number;
        uploadedAt?: string;
        modelNumberInReport?: string;
    };
};

/**
 * 画布身份（照源项目 `withCanvasIdentity` 的四个字段 + 型号）。
 * 型号 `modelNumber` 是**画布级**的（源项目原文：不再兜底读节点级型号）。
 *
 * ★ 2026-12-09：productSpec / sizeM / category 已**迁出**到主图节点的 BusinessProductSpec
 *   （见上方注释）。这三个字段在这里**保留声明**只为兼容仍在读旧画布 meta 的历史代码，
 *   新代码不许再从这里取规格 —— 一律走 productSpecOf。
 */
export type BusinessIdentity = {
    /** 供应商 */
    supplier?: string;
    /** 这一套的规格（如 左单+中单+右单） */
    productSpec?: string;
    /** 尺寸米数（如 "3.18米"） */
    sizeM?: string;
    /** 类别（休闲沙发 / 功能床…） */
    category?: string;
    /** 型号（画布级唯一来源，建节点时从画布继承一份） */
    modelNumber?: string;
};

/**
 * DXF 解析结果（几何**不进画布文档**，只存索引与指纹）。
 * 照源项目 `dxf-import.ts` 的存储口径：原始几何留在内存/按 path 重解析。
 */
export type BusinessDxf = {
    /** 源文件字节指纹（判断「是不是当初那份图纸」） */
    sourceSha256: string;
    /** 解析口径版本（口径变了要 +1，便于判断结果差异来源） */
    parserVersion: string;
    /** 与 rows 一一对应的轮廓序号（本轮解析的内部序号） */
    partIds: number[];
    /** 与 rows 一一对应的裁片**几何身份**（顺序变了也不变，下游靠它认片） */
    pieceKeys: string[];
    /**
     * ★ 2026-11-27 与 partIds 一一对应的**几何指纹**（layout/engineGeometry.shapeDigestOf，与排版签名同一个函数）。
     *   几何本身不落库（见 use-dxf-parts.ts），刷新后要重新解析；排版结果先按它判新鲜，几何到了再核对。
     *   老存档没有这个字段 → 排版卡判「核对中」，不判过期；上传 / 重新解析时写入。
     */
    pieceDigests?: string[];
    /** 解析统计（卡上标题栏显示「N 个裁片 · N 个带镂空」） */
    stats?: {
        /** 裁片数 */
        partCount: number;
        /** 有片名的裁片数 */
        namedCount: number;
        /** 带镂空（有内孔）的裁片数 */
        holeCount: number;
    };
    /** 解析提示（碎渣 / 游离文字等），照源项目在卡底部以「；」拼接显示 */
    warnings?: string[];
    /**
     * 「算空余」结果 —— **按裁片几何身份（pieceKey）存**，不按序号。
     * 为什么不按序号：解析器升级/图纸重导出后序号会变，而几何身份不变
     * （见 piece-id.js 头注释：这正是「复解析后一堆莫名其妙更新」的根源）。
     * 只存用户**点过**「算空余」的片；没算的片没有键。
     */
    waste?: Record<string, { wMm: number; hMm: number; xMm: number; yMm: number; areaCm2: number }>;
    /**
     * 「重新解析」戳 —— 每次重新解析写一个新的时间戳。
     *
     * 为什么需要它：几何是按 path 缓存的（`use-dxf-parts.ts`），同一份图纸重新解析后
     * path 没变，卡片的 Hook 不会重新读缓存 → 界面看不到新结果。
     * 这个戳只用来**让 Hook 重跑**，不是业务数据（不参与任何计算）。
     */
    reparsedAt?: number;
};

/** 业务数据（`params.business` 的形状） */
export type BusinessData = {
    role: BusinessRole;
    /** 附件（图纸/图片/DXF 原件） */
    attachment?: BusinessAttachment;
    /** 12 列行（核对表 / 用料表 / 核算表共用同一套列定义，见 reviewRows.ts） */
    rows?: ReviewRow[];
    /** DXF 解析索引 */
    dxf?: BusinessDxf;
    /** 画布身份继承 */
    identity?: BusinessIdentity;
    /**
     * 「数据从哪张卡同步过来的」凭据（核对表用）。
     * 只用来判断「这份上游数据是不是已经写过了」——同一份图纸不重复写，
     * 否则会把用户手改的格子反复冲掉（见 business/sync.ts 的三条纪律）。
     */
    sync?: ReviewSync;
    /**
     * ★ 2026-11-20 已删除 `touchedColumns?: Record<rid, number[]>`。
     *
     * 它原是「用户手改过哪些列」的节点级旁路表 —— 按 rid 索引，与行分居两处。
     * 一旦「行还在、节点没了」（删核对表重建 / 复制行换 rid / 复制画布重映射 rid），
     * 标记就与行失联 → 材料补全把人工改过的列重新覆盖（用户实测："有的手改没被覆盖，
     * 有的被覆盖了"）。
     * 现在该信息存在**行上**：`TableRowCard.touched` / `ReviewRow.touched`
     * （与 box 同性质 —— 行的一部分，整行浅拷贝时自动跟随）。
     */
    /** 轮廓节点（自动提取）：来源/几何/参数/状态，见 BusinessContour */
    contour?: BusinessContour;
    /** 排版节点：参数/结果/手导容器（零件列表是派生的，不存） */
    layout?: BusinessLayout;
    /** BOM 节点：核算结果（唯一落库处；valueData 是引擎中间量，**不存**） */
    bom?: BusinessBom;
    /** 变换节点：操作列表（顺序 = 用户添加顺序 = 执行顺序） */
    transform?: BusinessTransform;
    /**
     * ★ 2026-12-09 产品规格（**只有产品主图节点用**）。
     *
     * 一张主图卡 = 一个规格。规格数据靠 `spec` 出口（type `product.spec`）连给
     * 变换卡 / BOM 卡的 `product` 入口，与画布级身份无关。
     * 读取唯一入口：business/productSpecOf.productSpecOf。
     */
    spec?: BusinessProductSpec;
    /**
     * Agent image-generate node's own state (added 2026-12-20).
     * Why kept separate from `attachment`: the node also needs to remember what
     * prompt/model the user picked and whether a run is in progress/failed —
     * `attachment` only describes the *result* image, same shape every other
     * image card uses so the existing imageProducer can be reused as-is.
     */
    imageGen?: BusinessImageGen;
};

/**
 * Agent image-generate node's local UI/run state.
 * Not a new SourceKind, not read by any producer — purely for the node's own
 * body component to render prompt/model picker/status, and for the backend
 * call to know which provider+model to use.
 */
export type BusinessImageGen = {
    /** Prompt text typed by the user. */
    prompt?: string;
    /** Which gateway (user_ai_providers row) + which of its models to call. */
    providerId?: string;
    modelId?: string;
    status?: "idle" | "running" | "done" | "failed";
    error?: string;
    startedAt?: number;
    /**
     * 最近一次生成的真实执行过程（后端 POST /api/ai/image-gen 返回的 trace，2026-12-21）。
     * 成功和失败都会记录；开始新一次生成时清掉，避免把上一次的过程当成本次的。
     */
    trace?: ImageGenTraceStep[];
    /** 模型返回的改写后提示词（revised_prompt），只在非空时记录。 */
    revisedPrompt?: string;
};

/**
 * 生图执行过程中的一步（与后端 imageGenController.js 的 trace 步骤同形）。
 * 步骤顺序固定：start 开始生成 → network 网络通道 → model 调用生图模型 → download 下载结果图 → save 保存图片。
 */
export type ImageGenTraceStep = {
    id: string;
    label: string;
    status: "done" | "error" | "skipped";
    detail?: string;
    durationMs?: number;
    at: string;
};

/**
 * 变换节点的业务数据。
 *
 * 【为什么只存操作列表】
 *   变换是**纯函数**（transformModel.applyTransforms）：同一份上游行 + 同一份操作列表
 *   必然算出同一个结果。所以只存"用户点了什么"，不存算出来的行 ——
 *   存结果就是第二份真相（上游一改，结果就过期，还得判断谁新谁旧）。
 *
 * 【顺序即语义】
 *   ops 数组的顺序 = 用户添加（点按钮）的顺序 = 执行顺序（源项目注释原话：
 *   "控件在界面上的先后不代表执行顺序"）。所以**不能排序、不能去重时移动位置**
 *   （同条件覆盖必须原位替换，见 transformOps.mergeTransformOp）。
 */
export type BusinessTransform = {
    /** 变换操作（顺序即执行顺序）*/
    ops: import("./transform/transformModel").TransformOp[];
    /** 最近一次应用的时间戳；0 / 缺省 = 还没应用过 */
    at?: number;
};

/**
 * BOM 节点的业务数据。
 *
 * 【为什么只存这几样】
 *   引擎一次返回五份：valueData / bomData / anomalies / stats / errors。
 *   valueData（核算表）**只在内存**——它是算 BOM 的中间量，画布不显示它，存下来就是第二份真相。
 *   其余四份都是"结果 + 为什么"，必须留：用户要能知道哪几行没算成、哪些价格对不上。
 * 【sourceCount】记上游行数（只用于显示）。是否过期看 inputKey —— 只比行数时，
 *   改单价/改利用率/加减尺寸这类不改行数的变化会被漏掉（2026-12-11 修正）。
 */
export type BusinessBom = {
    /** 用的哪个方案（引擎只接受 A|B，costingController.js:26）*/
    scheme: "A" | "B";
    /** 出结果的时间戳；0 = 还没算过 */
    at: number;
    /** 算的时候上游有多少行 */
    sourceCount: number;
    /**
     * 算的时候送进引擎那张表的指纹（bom/table1.costingInputKey）。
     * 与当前上游算出的指纹不同 = 结果过期（数据变了没重算）。
     * 缺省 = 2026-12-11 之前算的旧结果，没法判断 → 不报过期（不猜）。
     */
    inputKey?: string;
    items: import("./bom/client").BomItem[];
    anomalies: import("./bom/client").PriceAnomaly[];
    errors: import("./bom/client").CostingError[];
    stats: import("./bom/client").CostingStat[];
};

/**
 * 轮廓节点的业务数据（**自动提取专用**；手绘归钢笔节点）。
 *
 * 【存储口径】源项目把这些字段平铺在 `node.metadata.contourXxx`，
 *   我们一律收在 `params.business.contour` 一个对象里（本工程铁律：业务数据只有一个命名空间，
 *   见本文件顶部）。名字沿用源项目的语义，位置按我们的惯例 —— 抄逻辑不抄错骨架。
 */
export type BusinessContour = {
    /**
     * 上游帧列表 —— **架构口径：线只传数据，节点把进来的数据全部收下**。
     *
     * 所以上线连了几张位图就有几帧（1 张 → 1 帧，5 张 → 5 帧），
     * 不存在"只认第一张"，也不需要"谁优先"这类节点级补丁规则。
     *
     * 为什么按帧分组而不是把轮廓混在一个池里：
     *   · 轮廓点、行定位框、mm 换算的坐标系**都是"这张图"自己的像素**
     *     （3072² 的图和 800×600 的图混在一起算 = 数字全错）；
     *   · 配对、拉直、状态也天然是按图的。
     * 分组 = 让坐标系有唯一归属，不是为了多加一层结构。
     */
    frames?: BusinessContourFrame[];
    /**
     * 帧来源指纹（各帧附件路径按顺序组成的 JSON 数组）。
 * ★ 不能用 \u0000 分隔：PostgreSQL 的 jsonb 不接受 NUL 字符，
 *   会连带整张画布保存失败（400）→ 改动丢失（2026-11-09 实测）。
     * 用来分辨"上游到底换没换图"：
     *   · 指纹相同 → 什么都不做（不重提、不清用户手改）
     *   · 指纹不同 → 换图/增减图了 → 该帧重建 + 重新提取
     *   · 指纹为空 → 没有位图上连 → 清轮廓（线断数据消失）
     */
    framesKey?: string;
    /** 提取参数（唯一 owner 见 contour/params.ts）—— 全帧共用一套旋钮 */
    params?: ContourParams;
    /** 参数指纹：只有真的变了才提示重提取（提取会覆盖手工修改） */
    paramsKey?: string;
    /**
     * 拉直方式（用户 2026-11-08：把「自动 / 手动」合成一个模式开关）。
     *   · "auto"（默认）→ **提取后自动拉直**（源项目口径：配对回填之后自动执行）
     *   · "manual"      → 不自动拉直，用户点预览里的某条边自己转正
     */
    alignMode?: "auto" | "manual";
    /** 当前选中的**帧**（多图时决定预览/部件面板看哪一张） */
    activeFrameId?: string | null;
    /** 当前选中的轮廓（跨帧唯一 id） */
    activeId?: string | null;
    /** 多选集合（Shift/Ctrl 加选）；存业务而不是组件 state，切节点自动隔离 */
    selection?: string[];
};

/**
 * 一帧 = 一张底图 + 它自己的尺寸/轮廓/状态。
 *
 * 【为什么尺寸放在帧上而不是节点上】
 *   轮廓点是"这张图的像素坐标"，换一张图坐标体系就变了。
 *   尺寸跟着图走，坐标才有归属；放到节点上就等于假设"所有图一样大"，那是错的。
 */
export type BusinessContourFrame = {
    /** 帧 id（稳定的本地标识：由来源节点 id 派生，重连同一张图不会变） */
    id: string;
    /** 这一帧的底图 */
    source: BusinessContourSource;
    /** 底图原始像素尺寸（渲染 / 行绑定 / mm 换算都靠它） */
    imageWidth: number;
    imageHeight: number;
    /** 轮廓数组（几何为**本帧底图像素坐标**；算法层 ContourData 全集） */
    contours: unknown[];
    /** 本帧提取状态（run.status 是任务态，这个是业务态，两者不互相推导） */
    status: "idle" | "extracting" | "done" | "failed";
    /** 本帧失败原因（给用户看的原文，不吞掉） */
    error?: string;
    /** 本帧的行↔轮廓绑定摘要（仅状态提示；真相永远是 contour.partRowId） */
    bindSummary?: {
        rows: number;
        /** ★ 2026-11-24 合件后的零件数（老数据没有 → 按 rows）*/
        parts?: number;
        withBox: number;
        paired: number;
        locked: number;
        skipped: number;
        unpaired: number;
    } | null;
    /** 本帧的自动拉直统计 */
    alignSummary?: { aligned: number; rotated: number; skipped: number } | null;
    /**
     * ★ GB-16 本图手动校准（一张图一个比例，用户 2026-11-26 定）。
     *   用户指定某条轮廓摆正后的长边实际 mm → mmPerPx（contour/export/geometry.calibrationOf 算）。
     *   有它：本图所有轮廓按它出真实尺寸，行尺寸宽高都只做核对；没有：按行尺寸长边定比例。
     *   contourId/longMm 只为界面回显「按哪条量的」；计算只读 mmPerPx。
     */
    calibration?: { mmPerPx: number; contourId: string; longMm: number } | null;
};

/**
 * 轮廓的底图来源。
 * 我们只有后端附件这一种存储（没有源项目的 IndexedDB 本地口径），
 * 所以不做 `kind: "local"` 分支 —— 留一个永远走不到的分支就是留一坨死代码。
 */
export type BusinessContourSource = {
    /** 来源节点 id（排查用；卡片渲染不依赖它，只读 path） */
    nodeId: string;
    /** 后端附件相对路径（**合成帧为空串**：没有底图） */
    path: string;
    mimeType: string;
    /**
     * 合成帧标记（S13，2026-11-13）：这一帧**没有底图**，
     * 轮廓是按用料表「环保板材 / 海绵」的行**生成的矩形**。
     *
     * 为什么需要它（而不是"path 为空就当合成"）：
     *   · 渲染要据此**跳过 `<image>`**（空 path 去请求会 404）
     *   · 提取要据此跳过（没有图可提，跑了只会报错）
     *   · 帧身份要据此区分（同一节点会有多张合成帧，靠 category 分开，见 frameIdOf）
     * category = 用料表「类别」列的原文（一张类别一张帧，用户口径）
     */
    synthetic?: { category: string };
};

/** `params.business` 的读取入口（唯一） */
export function businessOf(node: NodeModel): BusinessData | null {
    const params = node.params as Record<string, unknown> | undefined;
    const biz = params?.business;
    if (!biz || typeof biz !== "object" || Array.isArray(biz)) return null;
    const data = biz as BusinessData;
    // role 是必填语义字段：没有 role 的一律当作「不是业务数据」，不猜
    return typeof data.role === "string" && data.role ? data : null;
}

/**
 * `params.business` 的写入入口（唯一）。
 * 传 patch 做浅合并（只覆盖传入的键）；其它业务字段原样保留。
 */
export function withBusiness(node: NodeModel, patch: Partial<BusinessData>): NodeModel {
    const params = (node.params ?? {}) as Record<string, unknown>;
    assertNoLegacyBusinessKeys(params, "withBusiness");
    const prev = businessOf(node) ?? ({} as Partial<BusinessData>);
    const next: BusinessData = { ...(prev as BusinessData), ...patch } as BusinessData;
    const cleanParams: Record<string, unknown> = { ...params, business: next };
    for (const k of LEGACY_BUSINESS_KEYS) delete cleanParams[k];
    return {
        ...node,
        params: cleanParams,
        updatedAt: Date.now(),
    };
}

/**
 * 旧业务契约的字段名 —— 业务数据曾经**平铺在 params 上**，
 * 后来统一收口到 `params.business`。这些 key 现在**禁止再写**：
 * 写了没有任何读取方会读到（DXF/核对表/下游全读不到），表现为「数据静默不通」。
 */
export const LEGACY_BUSINESS_KEYS = ["businessRole", "businessAttachment", "businessDxf", "businessReviewRows"] as const;

/**
 * 写业务数据前的守卫：禁止再往 params 上平铺旧字段。
 * 误用当场炸，而不是等用户发现数据不通。
 */
export function assertNoLegacyBusinessKeys(params: Record<string, unknown> | undefined, where: string): void {
    if (!params) return;
    for (const k of LEGACY_BUSINESS_KEYS) {
        if (k in params) {
            throw new Error(
                `[业务契约] ${where} 往 params 上写了旧字段 "${k}"。` +
                    `业务数据必须写在 params.business 里（用 withBusiness），旧字段不会被任何读取方读到。`,
            );
        }
    }
}

/** 该节点是不是业务节点（有没有 business.role） */
export function isBusinessNode(node: NodeModel): boolean {
    return businessOf(node) !== null;
}

/**
 * 排版节点的业务数据。
 *
 * 【只存什么】**参数 + 结果 + 容器**。
 *   零件列表（分类/名称/数量/几何）是**派生产物** —— 它来自上游的核对表行与 DXF/轮廓几何，
 *   每次重算从来源长出来，**绝不落库**。存了就等于造第二个真相（断了线还留着）。
 *
 * 【单位】统一 mm（与后端排样接口一致）。
 */
export type BusinessLayoutRotation = "free" | "quarter" | "half" | "none";
/**
 * ★ GB-16 P6 D6 单件朝向覆盖。
 *   rotations：这件允许怎么转（缺省 = 跟卡片的旋转档）；
 *   mirror   ：这件**镜像后**再排（几何在模型层翻好，求解 / 画图 / 导出 / 指纹吃同一份点；
 *              用户口径「正反件不另区分，靠旋转控制」→ 镜像只是单件的显式选择，不做成求解器自由度）。
 */
export type BusinessLayoutPartOverride = { rotations?: BusinessLayoutRotation; mirror?: boolean };
export type BusinessLayoutEngine = "sparrow" | "nestfab";
export type BusinessLayoutContainerKind = "sheet" | "strip" | "outline";

/** 排版参数（口径照源项目：引擎/容器/旋转/间隙/边距/时间/套数） */
export type BusinessLayoutParams = {
    /** 求解引擎：sparrow（默认）/ nestfab（Solid Edge CLI） */
    engine: BusinessLayoutEngine;
    /** 容器形态：板材 / 条带 / 不规则轮廓 */
    containerKind: BusinessLayoutContainerKind;
    /** 板材宽（mm；条带模式=条带宽；不规则模式由轮廓决定，此值仅参考） */
    binWidth: number;
    /** 板材长（mm；条带模式不用） */
    binLength: number;
    /** 允许旋转 */
    rotations: BusinessLayoutRotation;
    /** 件间距（mm） */
    spacing: number;
    /** 板边留边（mm；仅 nestfab 用） */
    margin: number;
    /**
     * 求解时间上限（秒）—— **派生缓存值**，真正真相是 `timePresetByEngine`。
     *
     * ★ 2026-11-15 架构定稿（用户口径："两种模式，两个时间标准，用户可以分别设置"）：
     *   两个引擎速度差一个数量级，而且**各自独立设置**：
     *     · sparrow（流式，多轮越算越好）：快速 150 / 标准 300 / 深度 600
     *     · NestFab（调 CLI，一次性求解）：快速 30 / 标准 60 / 深度 90
     *   ⚠ 之前只存**一个** timeLimitSec，于是出现实测事故：
     *     画布 KS1075 的节点是 `engine=nestfab, timeLimitSec=150`（sparrow 的挡位值），
     *     CLI 被喂 150 秒 → 一直排不退出、不写 result.csv → 前端永远等不到结果。
     *   所以现在是**两份独立值**（`timePresetByEngine`），切引擎时各留各的、不互相换算；
     *   发请求时由 `layout/params.ts` 的出口函数按当前引擎取那一份。
     *   本字段保留只为兼容旧数据与诊断显示，**不作为发请求的依据**。
     */
    timeLimitSec: number;
    /**
     * **每个引擎各自的时档**（用户意图）。缺省 = 该引擎的"标准"。
     * 老数据没这个字段 → 用 `timePresetOf(engine, timeLimitSec)` 归位一次。
     */
    timePresetByEngine?: Partial<Record<"sparrow" | "nestfab", "fast" | "standard" | "deep">>;
    /** 生产套数（每类零件的倍数） */
    sets: number;
};

/** 一个分类（= 一组待排）的求解结果 */
export type BusinessLayoutResult = {
    /** 分类名（核对表「类别」列；一组一料，不同材料不混排） */
    category: string;
    /**
     * ★ 2026-12-19 这次结果是哪个引擎排的（BusinessLayoutEngine）。
     *   为什么要存：带孔零件在画布上要不要画成洞，得看这次结果到底是哪个引擎排的：
     *     sparrow 协议没有孔的位置，把整个外轮廓当实心占位，这片区域其实被占满了，画成洞是在误导；
     *     NestFab 协议认孔，排版时真正把这里留空，画成洞才是对的。
     *   老结果没这个字段 → undefined → 按最保守的假设处理（不画洞，宁可漏不误导），见 LayoutStage.tsx 的消费处。
     */
    engine?: BusinessLayoutEngine;
    /** 桶的名称 / 描述（与类别一起是桶身份；persistOutcome 一并存下，空则不存）*/
    name?: string;
    desc?: string;
    /** 用板张数 */
    sheets: number;
    /**
     * 生产套数 —— **后端回显的请求值**（NestingRequest.sets）。
     *
     * ★ 2026-11-15：producer 算反写利用率时，排版用量要 ÷ 套数才能与单套净用量同单位。
     *   以前它去读界面 `params.sets`，于是改了套数没重排、反写跟着飘。
     *   套数无法从结果反推（件数已乘过），只能由请求告知、结果回显、落库存着。
     *   老结果没这个字段 → 按 1 处理**并明确提示**，绝不回读界面值。
     */
    sets?: number;
    /** 利用率 0~1 */
    /** 材料总长（sparrow 条带口径，mm） */
    stripWidth: number;
    /**
     * 结果坐标口径（**重开画布时判布局必须靠它**）：
     *   'strip'  = 条带绝对坐标（x 沿总长）
     *   'sheets' = 每张板内局部坐标（板 i 要沿 X 平移 i*(板长+间隙)）
     * 来源：后端结果字段 mode（sparrowNativeService.js:952 / nestfabStreamService.js:366）
     */
    mode: "strip" | "sheets";
    /**
     * 每件摆放位置（**数据层虚拟条带 mm 坐标**，y 向上为正）。
     * 字段与源项目 Placement 对齐：xMm / yMm / angleDeg；身份用 rid（= 源项目 partId 的角色）。
     * ⚠ 画布的"世界坐标"（y 取负）在 LayoutStage 里算，不存这里、不污染数据。
     */
    placements: import("./layout/types").NestingPlacementOut[];
    elapsedMs: number;
    /** 算完的时间戳（判断是否陈旧用） */
    at: number;

    /* ───── 画板框 / 导出用的板元数据（字段名照源项目 Result 的 costpro*）───── */

    /** 用板张数 */
    costproSheets?: number;
    /** 板长（实际用的，已考虑长边交换）*/
    costproPlateL?: number;
    /** 板高（材料宽度）*/
    costproPlateW?: number;
    /** 板间视觉间隙（板材模式 100，条带 0）*/
    costproGap?: number;
    /** 条带模式绿框宽度 = 用户填的材料长度 */
    costproStripLength?: number;
    /**
     * 没排进去的件数（>0 时界面要明确提示）。
     * 源项目口径（sparrowNativeService.js:983-985）：用户明确要「排了多少、还有多少没排」。
     */
    unplaced?: number;
    /** 逐板元数据（画布逐张标注用）*/
    costproPlates?: import("./layout/types").NestingPlateMeta[];
    /**
     * 整体汇总（照源项目 Result.nestSummary，整套存）。
     * ⚠ 材料利用率**不落库**——它由 layout/metrics.ts 的 utilizationOf 从
     *   nestSummary + 需求面积 + 材料宽派生（源项目 App.tsx:868-872 是唯一 owner）。
     */
    nestSummary?: import("./layout/types").NestSummary;
    /** 条带可用宽度（mm）= binWidth − 2×edge */
    costproStripWidth?: number;
    /**
     * 不规则容器：逐容器外接框（后端 stats.containers）。
     * 容器模式下后端用容器 w/h 覆盖了 binWidth/binLength（sparrowNativeService.js:568-575），
     * 画布尺寸要信这个。
     */
    costproContainers?: { index: number; w: number; h: number; area: number }[];
    /** 每张板的画布 X 起点（轮廓/标注/零件共用同一套）*/
    costproSheetOffsets?: number[];
    /** 落在容器轮廓外的零件数（后端 containerOverflow，>0 要提示用户"裁不出来"）*/
    containerOverflow?: number;
    /**
     * ★ GB-16 P4 排版那一刻的**输入指纹**（参数快照 / 皮张几何 / 每个送排零件的几何与选用项）。
     *   结果新不新鲜只由 layout/freshness.resultFreshnessOf 判（行内容走用量账本的行 hash）；
     *   过期（D1）= 结果保留、标「已过期」+ 原因、不反写利用率。缺字段 = 改造前排的 → 判过期、请重排。
     *   （取代以前写了没人读的 paramsHash / partsHash）
     */
    inputFingerprint?: import("./layout/freshness").NestInputFingerprint;
    /**
     * ★ 2026-11-15：这份结果实际覆盖的核对表行（rid 去重）。
     *   行级参与选择后，一个桶的结果只代表这些行 ——
     *   反写利用率的分子必须同样只算这些行，否则分母小分子大，利用率虚高。
     *   缺字段 = 老数据（当时整桶都排）→ 按全桶处理，不猜、不回退界面值。
     */
    selectedRids?: string[];
    /**
     * ★ GB-16 P3 本次排版实际用的规格（请求里的板 / 门幅）。反写时与备注规格比，不一致就提示
     *   「BOM 会偏 X%」（板材 + 卷材）。不规则皮张不记（皮张就是容器本身）。
     */
    nestSpec?: { mode: "sheets" | "strip"; widthMm: number; lengthMm: number };
    /**
     * ★ 2026-11-24：本次排版的**用量账本**（反推利用率的唯一分子来源，见 layout/usageLedger.ts）。
     *   排版前由后端引擎为「本次送排的行」算好，按 rid 存 base（不含利用率）+ 行内容 hash。
     *   缺字段 / 老版本 = 改造前排的结果 → producer 明确要求重排，不回退任何本地公式。
     */
    usageLedger?: UsageLedger;
};

/** 手导的容器轮廓（不规则的皮张/板） */
export type BusinessLayoutContainer = {
    label: string;
    /** 附件路径（原件在后端；几何按需解析） */
    path: string;
    /** 解析出的闭合轮廓点集（mm） */
    points: Array<[number, number]>;
};

export type BusinessLayout = {
    /**
     * 卡片级参数（老数据）。★ GB-16 P3 起**不再写入**，只作为按桶参数的一层底：
     *   引擎 / 间隙 / 边距 / 时档 / 套数 沿用它；容器形态 / 板长宽 / 旋转一律按料种与备注给默认
     *   （以前一套参数管全部桶 → 皮容器套到板材上、板规格与备注两个来源）。见 layout/params.bucketParamsOf。
     */
    params?: BusinessLayoutParams;
    /**
     * ★ GB-16 P3 **按桶参数**：桶键 → 用户手改过的字段（只存改过的）。
     *   有效参数 = 默认 → 卡片级老参数（通用字段）→ 料种/备注默认（规格字段）→ 这里。
     *   唯一读口：layout/params.bucketParamsOf（排样请求、卡片参数区、画布都吃它）。
     */
    paramsByBucket?: Record<string, Partial<BusinessLayoutParams>>;
    /**
     * ★ GB-16 P3 用户给**未识别料种**指定的料种（D10）：类别 → 料种。指定一次，本卡一直记住。
     *   只对注册表不认识的类别生效（materialRules.resolveKindOf），已知料种不许改口径。
     */
    materialKinds?: Record<string, MaterialKind>;
    /** 分类 → 结果（只保留算过的组） */
    results?: Record<string, BusinessLayoutResult>;
    /**
     * 被用户排除的**桶键**（2026-11-14，用户："源头数据来，用户控制是否处理"）。
     *
     * 桶键 = 类别|名称|物料描述（materialRules.bucketKeyOf，稳定 —— 行改了键也大概率不变）。
     *
     * 【为什么存键、过滤只写一处】
     *   分桶的唯一 owner 是 flow/queries.layoutModelOf，排除就在那里过滤一次：
     *   卡片桶条、排样执行、反推利用率全都消费它的输出 → 自动一致。
     *   若把判名单散到各消费方，就是"同一件事三处判"，必漂移。
     * 【为什么排除时连带删该桶 results】
     *   反推利用率（producers.layoutUtil）遍历的是 results 不是 groups；
     *   留着旧结果 = 排除了还在反推还在写利用率。删掉 = 所有下游自然消失，
     *   恢复排样时重新点一次即可（结果本来就是可重算的派生品）。
     */
    excludedBuckets?: string[];
    /**
     * **行级**参与选择（2026-11-15，用户定稿「选甲」）：桶键 → 参与排样的行 rid 白名单。
     *
     * 【只存白名单，不存"排除名单"】
     *   反向选择在 UI 上给「反选/全选/清空」按钮，但它们产出的都是白名单 ——
     *   数据层只有一种语义，就不会出现"两处各判一种模式"的漂移。
     *
     * 【缺键 = 该桶全部参与（不是兜底，是如实）】
     *   `rowSelection` 里没有这个桶、或数组为空 → 全桶参与。
     *   老数据没有这个字段 → 行为与今天完全一致，不会突然少排零件。
     *
     * 【过滤只写一处】
     *   与 excludedBuckets 同一个规矩：唯一 owner 是 flow/queries.layoutModelOf
     *   （它在 filterBuckets 之后调 pickRows）。
     *   ⚠ 但一维木方**不走 layoutModelOf**（useWood1D 自己读 rows），
     *   所以一维那条路必须也调 pickRows —— 否则木方不受选择控制，就是边界 bug。
     *
     * 【为什么改选择要连带删该桶 results】
     *   同 excludedBuckets 的教训（上面注释）：反推遍历的是 results 不是 groups。
     *   参与范围变了，旧结果只代表旧范围 → 留着就会拿"排了 3 件"的用量
     *   去反写全桶 20 件 → 利用率虚高。删掉 = 下游自然消失。
     */
    rowSelection?: Record<string, readonly string[]>;
    /**
     * ★ GB-16 P2 几何冲突时用哪一份（用户 D3：标冲突，我选一条）。
     *   键 = 零件身份（partKey，没拆过 = 行 rid）；值 = 候选 id（`contour:<轮廓id>` 或 `dxf:…`）。
     *   唯一 owner：flow/queries.layoutModelOf 读；排版卡零件列表写。选中项不在候选里 = 视同没选。
     */
    geometryPick?: Record<string, string>;
    /**
     * ★ GB-16 P6（用户 D6：逐零件旋转 / 镜像）这件零件自己的朝向，覆盖卡片的旋转档。
     *   键 = 零件身份（partKey，没拆过 = 行 rid；与 geometryPick 同键 → 拆分行改一次一起生效）。
     *   唯一 owner：flow/queries.layoutModelOf 读成 LayoutPart.orientation；排版卡零件列表写。
     *   参与求解（进输入指纹）—— 改了，已有结果标「已过期」（D1），不删结果。
     */
    partOverrides?: Record<string, BusinessLayoutPartOverride>;
    /** 手导容器轮廓（可多张） */
    containers?: BusinessLayoutContainer[];
    /**
     * 一维排版（木方）参数。
     *
     * ★ 为什么存节点而不是卡片里 useState：排版卡「上面设置区、下面排版图」和数据流
     *   （nestingProducer 产出给变换）**必须读同一套参数**，否则上面改了套数、
     *   下面图与下游各算各的 → 三个结果互相打脸。存这里 = 唯一真相，刷新还在。
     *
     * ⚠ 与 params.sets 无关：那个是二维求解的「尝试次数」（标准块显示"… 次"），
     *   这里的 sets 是**生产套数**（按几套切料）。同名不同义，别混。
     */
    wood?: BusinessLayoutWood;
    /* ★ GB-16 P5 删掉 error?: string —— 从没被读过；失败原因是按桶的运行态（layout/service），不进文档 */
};

/** 一维排版参数（挂在 BusinessLayout.wood，见上面的说明）*/
export type BusinessLayoutWood = {
    /** 生产套数 ≥ 1，默认 1 */
    sets: number;
    /** 锯口/刀口 mm，默认 3（源码 DEFAULT_KERF_MM）*/
    kerfMm: number;
};
