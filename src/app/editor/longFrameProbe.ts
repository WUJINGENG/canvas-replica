/**
 * longFrameProbe.ts —— 长帧归因探针（**临时诊断代码**，定位完要删）
 *
 * 为什么需要它：
 *   我们的 JS 每帧只花 0.1ms（paint），React 也不再重渲染（renderCauses 无），
 *   但 rAF 间隔却是 18~33ms → 说明浏览器自己的渲染管线（样式/布局/绘制/栅格）在耗时。
 *   这种开销用 performance.now() 包不出来，必须让浏览器自报。
 *
 * 用什么：Chrome 的 Long Animation Frame API（`long-animation-frame`）
 *   entry 里有 duration / renderStart / styleAndLayoutStart，以及 scripts[] 归因到具体函数。
 *
 * 判读：
 *   · scripts 里有热点 → 是某段 JS（会给出 sourceURL:函数名）
 *   · scripts 为空、但 styleAndLayout 段很长 → 是**样式重算/布局**（DOM transform 或 CSS 引起）
 *   · 两者都不长但 duration 大 → 绘制/栅格（canvas 上传、大图层重绘）
 */
export function installLongFrameProbe(options?: { thresholdMs?: number }): () => void {
    const threshold = options?.thresholdMs ?? 50;
    if (typeof PerformanceObserver === "undefined") {
        console.warn("[长帧探针] 当前浏览器不支持 PerformanceObserver");
        return () => {};
    }

    let observer: PerformanceObserver | null = null;
    try {
        observer = new PerformanceObserver((list) => {
            for (const entry of list.getEntries()) {
                const e = entry as PerformanceEntry & {
                    renderStart?: number;
                    styleAndLayoutStart?: number;
                    blockingDuration?: number;
                    scripts?: Array<{
                        sourceURL?: string;
                        sourceFunctionName?: string;
                        invoker?: string;
                        duration?: number;
                        forcedStyleAndLayoutDuration?: number;
                    }>;
                };
                if (e.duration < threshold) continue;

                const layoutStart = e.styleAndLayoutStart ?? 0;
                const styleAndLayoutMs = layoutStart && e.startTime + e.duration > layoutStart
                    ? Math.round(e.startTime + e.duration - layoutStart)
                    : 0;
                const scriptMs = (e.scripts ?? []).reduce((sum, s) => sum + (s.duration ?? 0), 0);
                const forcedMs = (e.scripts ?? []).reduce(
                    (sum, s) => sum + (s.forcedStyleAndLayoutDuration ?? 0),
                    0,
                );
                /* 扣掉 JS 与样式布局，剩余≈绘制/栅格/合成 */
                const paintMs = Math.max(
                    0,
                    Math.round(e.duration - scriptMs - styleAndLayoutMs - forcedMs),
                );

                /*
                 * ★ 必须拼成**单行字符串**：传对象时 Chrome 会折叠成 "…"，
                 *   之前已经踩过这个坑（[连线诊断] 同样问题）。
                 */
                const hot = (e.scripts ?? [])
                    .slice(0, 3)
                    .map((sc) => {
                        const fn = sc.sourceFunctionName || "(匿名)";
                        const file = (sc.sourceURL || "?").split("/").pop();
                        const inv = sc.invoker ? "/" + sc.invoker : "";
                        return `${fn}@${file}${inv}(${Math.round(sc.duration ?? 0)}ms)`;
                    })
                    .join("  <-  ");
                const dragging = (window as unknown as { __dragActive?: boolean }).__dragActive === true;
                console.warn(
                    `[长帧归因] ${dragging ? "【拖动中】" : "【非拖动】"} 总${Math.round(e.duration)}ms | JS ${Math.round(scriptMs)}ms | 样式布局 ${styleAndLayoutMs}ms | 绘制栅格 ${paintMs}ms | 强制布局 ${Math.round(forcedMs)}ms | 热点: ${hot || "(无脚本)"}`,
                );
            }
        });
        observer.observe({ type: "long-animation-frame", buffered: true } as PerformanceObserverInit);
    } catch {
        console.warn("[长帧探针] 该 API 不可用（需要较新的 Chrome）");
        return () => {};
    }

    return () => observer?.disconnect();
}
