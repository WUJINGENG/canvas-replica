/**
 * 端口磁吸（hover magnet）—— 源码 `B7` L61691–L61757 + `yx` L61563 + `Bb` L61666。
 *
 * 【标的行为】鼠标在画布上移动（**不需要按任何键、不需要拖线**），
 *   离最近的端口 ≤ 96px 时：该端口会朝鼠标方向滑动一点、放大、并变蓝（.magnet-active）；
 *   鼠标移开就复位。
 *
 * 【源码逐条】
 *   o$  = 96          L39609  触发半径（屏幕像素）
 *   I2  = 0.58        L39611  常态缩放
 *   xbe = 24          L39610  滑动基准
 *   F7  L61682        pointermove → 记下坐标，rAF 合并一帧
 *   B7  L61691        主逻辑：
 *      1. 收集所有端口 (yx L61563)，baseX/baseY = 端口中心 - 当前 magnet 偏移
 *      2. 找最近的端口 c；g = c 距离 ≤ o$（96）
 *      3. 对每个端口：
 *           we = (g && 就是最近的那个)          → 是否激活
 *           ye = we ? max(0, 1 - distance/96) : 0   → 强度 0..1
 *           Ne = we ? 0.58 + 0.52*ye^0.65 : 0.58    → 缩放
 *           ce = we ? ye^0.72*0.46 : 0
 *           O  = we ? clamp(dx*ce, -18, 18) : 0     → 横向滑动
 *           le = we ? clamp(dy*ce, -18, 18) : 0     → 纵向滑动
 *           激活时还要按端口方向夹紧：入端口不能越过卡片左边 - 24*Ne，出端口不能越过右边 + 24*Ne
 *           写入 CSS 变量 --port-magnet-x / --port-magnet-y / --port-proximity-scale
 *           激活 → 加 .magnet-active（CSS 里把它从 opacity:0 变 1 并允许指针事件）
 *           非激活但离激活端口 < 38px → 加 .port-collision-muted（避免重叠端口抢点击）
 *   Bb  L61666        复位：全部偏移归零、缩放回 0.58、移除两个类
 *
 * 【为什么单独成文件】这套动画必须在「鼠标移动」时跑，与拖线是两条独立触发路径；
 *   拖线那边的命中判定（bx L61605，48px）是另一件事，两者共用同一批 DOM 属性，
 *   所以动画放在这里、由视图层在 pointermove 时调用，不重复实现。
 */

/** 源码 L39609 / L39611 / L39610 */
const RADIUS = 96;
const BASE_SCALE = 0.58;
const SLIDE_BASE = 24;
/** 源码 L61748：非激活端口离激活端口多近就静音（避免两个端口叠在一起抢点击） */
const COLLISION_RADIUS = 38;

type ScannedPort = {
    element: HTMLElement;
    baseX: number;
    baseY: number;
    nodeLeft: number;
    nodeRight: number;
};

/**
 * 源码 `Fb` L61658：屏幕像素 ↔ 世界单位的换算系数。
 *   = 视口缩放 × (舞台 rect 宽 / 舞台 offsetWidth)
 */
function screenScale(stage: HTMLElement, viewportScale: number): number {
    const rect = stage.getBoundingClientRect();
    const local = rect.width && stage.offsetWidth ? rect.width / stage.offsetWidth : 1;
    return Math.max(0.001, viewportScale * local);
}

/** 源码 `yx` L61563：收集所有可见端口 + 卡片左右边界 */
function scanPorts(stage: HTMLElement, scale: number): ScannedPort[] {
    const rectCache = new Map<HTMLElement, DOMRect>();
    const out: ScannedPort[] = [];
    for (const el of stage.querySelectorAll<HTMLElement>(".node-port, .table-cell-port")) {
        const cardId = el.dataset.cardId || "";
        if (!cardId || el.offsetParent === null) continue;
        const magnetX = Number(el.dataset.magnetX || 0);
        const magnetY = Number(el.dataset.magnetY || 0);
        const rect = el.getBoundingClientRect();
        if (el.classList.contains("table-cell-port")) {
            const grid = el.closest(".table-node-grid")?.getBoundingClientRect();
            if (grid && (rect.top < grid.top || rect.bottom > grid.bottom || rect.left < grid.left || rect.right > grid.right)) continue;
        }
        const card = el.closest(".node") as HTMLElement | null;
        let cardRect = card ? rectCache.get(card) : undefined;
        if (card && !cardRect) {
            cardRect = card.getBoundingClientRect();
            rectCache.set(card, cardRect);
        }
        out.push({
            element: el,
            baseX: rect.left + rect.width / 2 - magnetX * scale,
            baseY: rect.top + rect.height / 2 - magnetY * scale,
            nodeLeft: cardRect?.left ?? Number.NEGATIVE_INFINITY,
            nodeRight: cardRect?.right ?? Number.POSITIVE_INFINITY,
        });
    }
    return out;
}

/** 源码 `Bb` L61666：全部复位 */
export function resetPortMagnets(stage: HTMLElement | null): void {
    if (!stage) return;
    for (const el of stage.querySelectorAll<HTMLElement>(".node-port")) {
        el.dataset.magnetX = "0";
        el.dataset.magnetY = "0";
        el.style.setProperty("--port-magnet-x", "0px");
        el.style.setProperty("--port-magnet-y", "0px");
        el.style.setProperty("--port-proximity-scale", String(BASE_SCALE));
        el.classList.remove("magnet-active");
        el.classList.remove("port-collision-muted");
    }
}

/**
 * 源码 `B7` L61691：按鼠标位置刷新所有端口的磁吸状态。
 * 每次 pointermove 调一次即可（内部无定时器；调用方用 rAF 合并更省）。
 */
export function applyPortMagnets(stage: HTMLElement | null, viewportScale: number, clientX: number, clientY: number): void {
    if (!stage) return;
    const scale = screenScale(stage, viewportScale);
    const ports = scanPorts(stage, scale);
    if (!ports.length) return;

    // 找最近端口（用普通 for 循环：闭包里赋值的变量 TS 会窄化成 null）
    type Measured = ScannedPort & { dx: number; dy: number; distance: number };
    const measured: Measured[] = [];
    let nearest: Measured | null = null;
    for (const p of ports) {
        const dx = clientX - p.baseX;
        const dy = clientY - p.baseY;
        const distance = Math.hypot(dx, dy);
        const item: Measured = { ...p, dx, dy, distance };
        measured.push(item);
        if (nearest === null || distance < nearest.distance) nearest = item;
    }
    const activeCenter = nearest;
    const active = activeCenter !== null && activeCenter.distance <= RADIUS;

    for (const item of measured) {
        const { element, baseX, baseY, nodeLeft, nodeRight, dx, dy, distance } = item;
        const isActive = active && item === activeCenter;
        // 源码 L61731–L61733
        const strength = isActive ? Math.max(0, 1 - distance / RADIUS) : 0;
        const proximityScale = isActive ? BASE_SCALE + 0.52 * strength ** 0.65 : BASE_SCALE;
        const pull = isActive ? strength ** 0.72 * 0.46 : 0;
        let offsetX = isActive ? Math.max(-18, Math.min(18, dx * pull)) : 0;
        const offsetY = isActive ? Math.max(-18, Math.min(18, dy * pull)) : 0;

        // 源码 L61736–L61745：按端口方向夹紧，避免滑出卡片
        if (isActive) {
            const margin = SLIDE_BASE * proximityScale;
            if (element.classList.contains("port-in")) {
                offsetX = Math.min(offsetX, nodeLeft - margin - baseX);
            } else {
                offsetX = Math.max(offsetX, nodeRight + margin - baseX);
            }
        }

        // 换算回世界单位（源码 L61746–L61747 除以 scale）
        const worldX = offsetX / scale;
        const worldY = offsetY / scale;
        // 源码 L61748：非激活端口离激活端口太近 → 静音
        const muted = !isActive && active && activeCenter ? Math.hypot(baseX - activeCenter.baseX, baseY - activeCenter.baseY) < COLLISION_RADIUS : false;

        element.dataset.magnetX = String(worldX);
        element.dataset.magnetY = String(worldY);
        element.style.setProperty("--port-magnet-x", `${worldX}px`);
        element.style.setProperty("--port-magnet-y", `${worldY}px`);
        element.style.setProperty("--port-proximity-scale", String(proximityScale));
        element.classList.toggle("magnet-active", isActive);
        element.classList.toggle("port-collision-muted", muted);
    }
}
