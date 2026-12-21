/**
 * params.ts —— 轮廓「提取参数」的**唯一规格表**（纯数据，无 React）
 *
 * 【为什么单独一个文件】（第 4 问：谁是 owner）
 *   参数这件事有三个消费方：全屏参数面板（画控件）、提取执行体（传给算法）、
 *   以及"参数没变就别重提取"的守卫（比较指纹）。
 *   若三处各写各的范围/默认值，改一个就会两边不一致（源项目就踩过平滑默认 3/2/20 的坑）。
 *   所以规格只在这里定义一次，其余都 import 它。
 *
 * 【默认值的来源】（第 6 问：有没有用框架默认值代替真实值）
 *   这里的 default **不写死数字**，而是引用算法层导出的常量
 *   （DEFAULT_THRESHOLD / DEFAULT_MIN_AREA / DEFAULT_SIMPLIFY_PX）。
 *   这样"面板显示的默认"与"算法兜底的默认"永远是同一个数，不可能漂移。
 *
 * 【与源项目的偏离（用户 2026-11-08 选 B）】
 *   源项目界面上的 threshold / invertMask / smoothingIterations 实测**都是死旋钮**：
 *     · threshold 形参从未被引用（等值线硬编码 0.5）
 *     · invertMask 与蒙版无关（蒙版只读 alpha）
 *     · smoothingIterations 因"像素化轮廓 100% 被判角点"而实际不起作用
 *   本表只收录**真正起作用**的旋钮；`invertMask` 明确**不做旋钮**（给用户假控件比不给更糟）。
 *
 * 【GB-19（用户 2026-11-26 选 2a）】「平滑次数 + 角点严格度」两个旋钮删掉，换成一个「锚点精简度」：
 *   前两者默认是空转（像素台阶 100% 被判角点），调高又会把直边磨圆、面积缩水；
 *   锚点精简度直接决定"轮廓离像素边界最多偏多少"，面积由 simplify.ts 回正。
 *   老存档里残留的 smoothingIterations / cornerDeg 键：contourParamsOf 只读本表的键，自然忽略。
 */
import { DEFAULT_MIN_AREA, DEFAULT_SIMPLIFY_PX, DEFAULT_THRESHOLD } from "./algo/contourPipeline";
import { DEFAULT_MATTE_TOLERANCE, DEFAULT_MATTE_FEATHER } from "./algo/whiteBgMatte";

/** 面板旋钮的规格 */
export type ContourParamSpec = {
    /** 存进节点 metadata 的键名（唯一真相，别处不许自造键名） */
    key: "threshold" | "minArea" | "simplifyPx" | "matteTolerance" | "matteFeather";
    /** 界面标题 */
    label: string;
    /** 一句大白话说明（用户是编程小白，术语必须解释） */
    hint: string;
    /** 默认值（引用算法层常量，不写死数字） */
    default: number;
    /** 取值范围（含端点） */
    min: number;
    max: number;
    /** 步长 */
    step: number;
    /** 控件形态：滑块 / 数字输入 / 下拉 */
    control: "slider" | "number" | "select";
    /** control=select 时的可选项 */
    options?: readonly number[];
    /** 单位后缀（界面显示用） */
    unit?: string;
};

/**
 * 提取质量三旋钮。
 *
 * 顺序即面板显示顺序：先"前景判定"（决定轮廓边界在哪），
 * 再"碎片过滤"（决定哪些小东西不要），最后才是"锚点精简"（形状修饰）。
 */
export const CONTOUR_PARAM_SPECS: readonly ContourParamSpec[] = [
    {
        key: "threshold",
        label: "前景判定",
        hint: "图上多暗的像素算“零件本身”。调高→轮廓往内收（只认实心部分）；调低→连淡边、阴影也算进来。",
        default: DEFAULT_THRESHOLD,
        min: 1,
        max: 255,
        step: 1,
        control: "slider",
    },
    {
        key: "minArea",
        label: "最小碎片",
        hint: "小于这个面积的碎块直接丢掉（螺丝孔屑、标注线头最容易误检）。调大→图纸上的小零件会消失，慎用。",
        default: DEFAULT_MIN_AREA,
        min: 0,
        max: 5000,
        step: 50,
        control: "slider",
        unit: "px²",
    },
    {
        key: "simplifyPx",
        label: "锚点精简度",
        hint: "轮廓最多离图片边缘偏多少像素。调大→锚点更少、边更直；调小→更贴原图、锚点更多。面积会自动保持不变。",
        default: DEFAULT_SIMPLIFY_PX,
        min: 0.3,
        max: 3,
        step: 0.1,
        control: "number",
        unit: "px",
    },
    {
        key: "matteTolerance",
        label: "白底抠图容差",
        hint: "判定“这个颜色算背景”的宽松程度（与背景参考色的色彩距离）。调大→更多浅色/灰色区域被当成背景抠掉，连带风险是零件本身浅色细节被误抠；调小→更严格，只有非常接近背景色的像素才被抠。只在图片本身没有透明背景、且背景是单一纯色（通常是白色）时才会生效。",
        default: DEFAULT_MATTE_TOLERANCE,
        min: 0,
        max: 80,
        step: 1,
        control: "slider",
    },
    {
        key: "matteFeather",
        label: "白底抠图羽化",
        hint: "背景与前景交界处的过渡宽度。调大→边缘更柔和、不易留白边，但可能让贴近背景色的边缘细节变虚；调小→边缘更硬朗分明，细节保留更多但容易留一圈浅色毛边。",
        default: DEFAULT_MATTE_FEATHER,
        min: 0,
        max: 80,
        step: 1,
        control: "slider",
    },
];

/** 参数集合（存进 metadata / 传给算法的形状）—— 只在这里定义一次 */
export type ContourParams = {
    threshold: number;
    minArea: number;
    simplifyPx: number;
    matteTolerance: number;
    matteFeather: number;
};

/** 默认参数（全部取算法层常量 → 与源项目逐值等价） */
export function defaultContourParams(): ContourParams {
    const out = {} as ContourParams;
    for (const spec of CONTOUR_PARAM_SPECS) out[spec.key] = spec.default;
    return out;
}

/**
 * 夹进合法范围并取整（整数口径的参数不能让用户滑出小数）。
 * 非有限值（输入框清空给 NaN）一律回落到默认值 —— 不拿 NaN 进算法。
 */
export function clampContourParam(spec: ContourParamSpec, raw: unknown): number {
    const n = typeof raw === "number" ? raw : Number(raw);
    if (!Number.isFinite(n)) return spec.default;
    /* 按步长取整后再按步长的小数位收尾：0.1 步长时 3×0.1 = 0.30000000000000004 → 0.3 */
    const decimals = (String(spec.step).split(".")[1] ?? "").length;
    const stepped = Number((Math.round(n / spec.step) * spec.step).toFixed(decimals));
    return Math.min(spec.max, Math.max(spec.min, stepped));
}

/**
 * 从已存的轮廓业务数据里还原参数。
 *
 * 【位置口径】参数存在 `params.business.contour.params`（本工程业务数据只有一个命名空间），
 *   **不是** 源项目的 `node.metadata.contourXxx` —— 所以这里收的是轮廓业务对象本身，
 *   不是 metadata。别处不许再去 metadata 里摸这几个键。
 * 【老数据/没调过参数】都回落默认值（= 与源项目逐位等价那组），不报错也不猜。
 */
export function contourParamsOf(
    contour: { params?: Record<string, unknown> } | null | undefined,
): ContourParams {
    const base = defaultContourParams();
    const stored = (contour?.params ?? {}) as Record<string, unknown>;
    for (const spec of CONTOUR_PARAM_SPECS) {
        if (stored[spec.key] !== undefined) base[spec.key] = clampContourParam(spec, stored[spec.key]);
    }
    return base;
}

/**
 * 参数指纹：判断"参数到底变没变"，用来决定要不要重新提取。
 * 为什么需要它：用户拖滑块时值会连续变化，每次都重跑 = 每次几百毫秒到几秒的白等；
 * 而且提取会覆盖手工修改（源项目踩过）。所以**只有指纹真的变了才提示重提取**。
 */
export function contourParamsFingerprint(p: ContourParams): string {
    return CONTOUR_PARAM_SPECS.map((s) => `${s.key}=${p[s.key]}`).join("|");
}