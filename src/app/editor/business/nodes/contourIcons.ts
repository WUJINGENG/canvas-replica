/**
 * contourIcons.ts —— 轮廓卡的**小图标集**（本项目自绘，非标的资源）
 *
 * 用户口径 2026-11-08：「轮廓列表的按钮用图标，图标根据卡片上图标风格，
 *   描边大小，大小，粗细，风格简单，颜色，你自己画 SVG」
 *
 * 统一规范（与卡片内其他线性元素一致）：
 *   · viewBox 0 0 24 24，**描边型**（fill:none / stroke:currentColor）
 *   · stroke-width 1.6，stroke-linecap/join 都是 round
 *   · 不用渐变、不用填充块，只保留必要线条（16px 下仍能认出）
 *   · 颜色一律 currentColor（由使用处决定灰/亮/红）
 *
 * 为什么不复用标的图标表：标的那套是 256 viewBox 的**填充**图标，
 * 和这里要的"细线小按钮"不是一种语言；混着用会让列表看起来脏。
 */
const wrap = (inner: string): string =>
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;

export const CONTOUR_ICONS = {
    /** 参数：两根竖向滑杆（调节旋钮的通用符号） */
    PARAMS: wrap('<path d="M8 4v6M8 14v6M16 4v4M16 12v8"/><circle cx="8" cy="12" r="2.1"/><circle cx="16" cy="10" r="2.1"/>'),

    /** 轮廓：层叠的三层轮廓线 */
    LAYERS: wrap('<path d="M12 3.5 3.5 8 12 12.5 20.5 8 12 3.5Z"/><path d="m3.5 12.5 8.5 4.5 8.5-4.5"/><path d="m3.5 16.8 8.5 4.5 8.5-4.5"/>'),

    /** 部件：一个带内框的方板 */
    PART: wrap('<rect x="3.6" y="3.6" width="16.8" height="16.8" rx="3.2"/><rect x="8.4" y="8.4" width="7.2" height="7.2" rx="1.4"/>'),

    /** 显示 */
    EYE: wrap('<path d="M2.6 12S6.2 6.6 12 6.6 21.4 12 21.4 12 17.8 17.4 12 17.4 2.6 12 2.6 12Z"/><circle cx="12" cy="12" r="2.6"/>'),

    /** 隐藏（眼睛加斜杠） */
    EYE_OFF: wrap('<path d="M9.6 6.9A9.6 9.6 0 0 1 12 6.6c5.8 0 9.4 5.4 9.4 5.4a17 17 0 0 1-2.6 3.2"/><path d="M6.2 8.6A16.7 16.7 0 0 0 2.6 12S6.2 17.4 12 17.4a9.7 9.7 0 0 0 3.5-.65"/><path d="m4 20 16-16"/>'),

    /** 锁定 */
    LOCK: wrap('<rect x="4.8" y="10.4" width="14.4" height="9.8" rx="2.6"/><path d="M8.4 10.4V8a3.6 3.6 0 0 1 7.2 0v2.4"/>'),

    /** 解锁（锁梁开口） */
    UNLOCK: wrap('<rect x="4.8" y="10.4" width="14.4" height="9.8" rx="2.6"/><path d="M8.4 10.4V8a3.6 3.6 0 0 1 6.8-1.7"/>'),

    /** 复制：两个叠起来的方框 */
    COPY: wrap('<rect x="8.6" y="8.6" width="11.8" height="11.8" rx="2.8"/><path d="M15.4 5.6H6.4a2 2 0 0 0-2 2v9"/>'),

    /** 删除：垃圾桶 */
    TRASH: wrap('<path d="M4.4 7h15.2"/><path d="M9.4 7V4.9h5.2V7"/><path d="m6.6 7 .95 12.1h8.9L17.4 7"/><path d="M10.4 10.6v5.8M13.6 10.6v5.8"/>'),

    /** 自动/手动 切换：一对反向箭头 */
    SWAP: wrap('<path d="M4 8.5h12.6"/><path d="m13.6 5.4 3.1 3.1"/><path d="M20 15.5H7.4"/><path d="m10.4 18.6-3.1-3.1"/>'),
} as const;
