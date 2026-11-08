/**
 * contourIcons.ts —— 轮廓卡用的图标（**图标库原图 + 归一化到正方**）
 *
 * ══ 取图口径：能 import 就 import，标单独有的搬原文（零手画）══
 *   显示/隐藏 ← 本项目 loginIcons（官方 Phosphor eye / eye-slash）
 *   复制      ← 本项目 LLM_EXTRA_ICONS.COPY
 *   删除      ← 本项目 nodes/quickMenuIcons 的 DELETE
 *   参数/轮廓/部件/锁 ← 标的常量 jG / d2 / Ic / lock 原文
 *
 * ══ 归一化（用户 2026-11-08：「图标长和宽」要等比/正方）══
 *   实测标的地球/图片 = 宽高比 1.000；我们这批原本 0.889~1.500，一排放着不齐。
 *   现按**实测墨迹包围盒**把每个图标重映射到 192×192 居中方框（见 iconNormalize.ts）。
 *   SQUARE_FIT 里的数值由 _tools/measure-icon-aspect.mjs 量出后回填 —— 换图标必须重算。
 *   ⚠ 眼睛原本 240×160（1.5），归一化会横向压缩约 33%，这是"等比如一"的必然代价。
 */
import { LOGIN_ICONS } from "@/app/gallery/loginIcons";
import { LLM_EXTRA_ICONS } from "../../nodes/llmExtraIcons";
import { QUICK_MENU_ICONS as NODE_QUICK_ICONS } from "../../nodes/quickMenuIcons";
import { toSquare, type SquareFit } from "./iconNormalize";

/** 标的 jG —— 三根滑杆（参数） */
const SLIDERS = "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 256 256\" fill=\"currentColor\"><path d=\"M64,105V40a8,8,0,0,0-16,0v65a32,32,0,0,0,0,62v49a8,8,0,0,0,16,0V167a32,32,0,0,0,0-62Zm-8,47a16,16,0,1,1,16-16A16,16,0,0,1,56,152Zm80-95V40a8,8,0,0,0-16,0V57a32,32,0,0,0,0,62v97a8,8,0,0,0,16,0V119a32,32,0,0,0,0-62Zm-8,47a16,16,0,1,1,16-16A16,16,0,0,1,128,104Zm104,64a32.06,32.06,0,0,0-24-31V40a8,8,0,0,0-16,0v97a32,32,0,0,0,0,62v17a8,8,0,0,0,16,0V199A32.06,32.06,0,0,0,232,168Zm-32,16a16,16,0,1,1,16-16A16,16,0,0,1,200,184Z\"/></svg>";

/** 标的 d2 —— 层叠（轮廓） */
const STACK = "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 256 256\" fill=\"currentColor\"><path d=\"M12,111l112,64a8,8,0,0,0,7.94,0l112-64a8,8,0,0,0,0-13.9l-112-64a8,8,0,0,0-7.94,0l-112,64A8,8,0,0,0,12,111ZM128,49.21,223.87,104,128,158.79,32.13,104ZM246.94,140A8,8,0,0,1,244,151L132,215a8,8,0,0,1-7.94,0L12,151A8,8,0,0,1,20,137.05l108,61.74,108-61.74A8,8,0,0,1,246.94,140Z\"/></svg>";

/** 标的 Ic —— 虚线框（部件） */
const DASHED_BOX = "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 256 256\" fill=\"currentColor\"><path d=\"M80,48a8,8,0,0,1-8,8H40V72a8,8,0,0,1-16,0V56A16,16,0,0,1,40,40H72A8,8,0,0,1,80,48ZM32,152a8,8,0,0,0,8-8V112a8,8,0,0,0-16,0v32A8,8,0,0,0,32,152Zm40,48H40V184a8,8,0,0,0-16,0v16a16,16,0,0,0,16,16H72a8,8,0,0,0,0-16Zm72,0H112a8,8,0,0,0,0,16h32a8,8,0,0,0,0-16Zm80-24a8,8,0,0,0-8,8v16H184a8,8,0,0,0,0,16h32a16,16,0,0,0,16-16V184A8,8,0,0,0,224,176Zm0-72a8,8,0,0,0-8,8v32a8,8,0,0,0,16,0V112A8,8,0,0,0,224,104Zm-8-64H184a8,8,0,0,0,0,16h32V72a8,8,0,0,0,16,0V56A16,16,0,0,0,216,40Zm-72,0H112a8,8,0,0,0,0,16h32a8,8,0,0,0,0-16Z\"/></svg>";

/** 标的 lock —— 锁（未锁定时同图标换底色，库内无开锁图形） */
const LOCK = "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 256 256\" fill=\"currentColor\"><path d=\"M208,80H176V56a48,48,0,0,0-96,0V80H48A16,16,0,0,0,32,96V208a16,16,0,0,0,16,16H208a16,16,0,0,0,16-16V96A16,16,0,0,0,208,80ZM96,56a32,32,0,0,1,64,0V80H96ZM208,208H48V96H208V208Z\"/></svg>";

/** 每个图标的实测归一化系数（256 视口内映射到居中 192×192） */
const SQUARE_FIT: Record<string, SquareFit> = {
    PARAMS: { sx: 0.9231, sy: 1, tx: 9.85, ty: 0 },
    LAYERS: { sx: 0.8, sy: 1.0435, tx: 25.6, ty: -1.39 },
    PART: { sx: 0.9231, sy: 1.0909, tx: 9.85, ty: -11.64 },
    EYE: { sx: 0.8, sy: 1.2, tx: 25.6, ty: -25.6 },
    EYE_OFF: { sx: 0.8, sy: 1, tx: 25.6, ty: 0 },
    LOCK: { sx: 1, sy: 0.8889, tx: 0, ty: 24.89 },
    COPY: { sx: 1, sy: 1, tx: 0, ty: 0 },
    TRASH: { sx: 1, sy: 0.9231, tx: 0, ty: 17.23 },
};

export const CONTOUR_ICONS = {
    /** 块头·参数 */
    PARAMS: toSquare(SLIDERS, SQUARE_FIT.PARAMS),
    /** 块头·轮廓 */
    LAYERS: toSquare(STACK, SQUARE_FIT.LAYERS),
    /** 块头·部件 */
    PART: toSquare(DASHED_BOX, SQUARE_FIT.PART),
    /** 行·显示 */
    EYE: toSquare(LOGIN_ICONS.EYE, SQUARE_FIT.EYE),
    /** 行·隐藏 */
    EYE_OFF: toSquare(LOGIN_ICONS.EYE_SLASH, SQUARE_FIT.EYE_OFF),
    /** 行·锁定 */
    LOCK: toSquare(LOCK, SQUARE_FIT.LOCK),
    /** 行·复制 */
    COPY: toSquare(LLM_EXTRA_ICONS.COPY, SQUARE_FIT.COPY),
    /** 行·删除 */
    TRASH: toSquare(NODE_QUICK_ICONS.DELETE, SQUARE_FIT.TRASH),
} as const;
