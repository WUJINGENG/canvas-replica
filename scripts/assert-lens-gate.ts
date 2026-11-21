/**
 * assert-lens-gate.ts —— 「核对模式门 + 窗开关 + 缩放可见」的断言（用户 2026-11-21）
 *
 * 用户三句话定义了整套架构：
 *   ①「只有用户鼠标移动到图片上就跳出放大窗，太干扰视线」
 *   ②「只有当用户选中行，说明他开始要核对数据，这个时候才触发弹出放大窗」
 *   ③「只有用户没有选中行，说明不是核对状态，所以整套交互都不应该出现」
 *   ④「选中行还有其他操作，比如删除行，新增行，复制行什么的」→ × 只关窗，不清选中
 *   ⑤「定住的交互不能删除」→ 框跟随 / 钉住 / 拖框都是核对模式内的工具，保留
 *
 * 架构 = 两道层：
 *   门（inReviewMode = 有选中行）：门外整套不出现
 *   开关（lensOpen）：门内独立开合，× 只关它
 *
 * 本节断言（源码结构 + 纯函数）：
 *   A 门：门外不画框、不弹窗、悬停不响应、点击不响应
 *   B 开关：× 只关窗，**不清选中行**（用户定乙）
 *   C 门内工具保留：跟随 / 钉住 / 拖框
 *   D 生命周期：进入自动开窗、退出清空、关窗后点图重开
 *   E 缩放：三个入口可见 + 倍数记住（走 platform/storage）
 */

import { readFileSync } from "node:fs";
import { normalizeZoom, zoomToStore, stepZoom, MIN_ZOOM, MAX_ZOOM, DEFAULT_ZOOM } from "@/app/editor/business/nodes/lensGeometry";

let pass = 0;
let fail = 0;
const ok = (n: string, c: boolean, extra?: unknown) => {
    if (c) pass += 1;
    else {
        fail += 1;
        console.log(`  ✗ ${n}${extra !== undefined ? "  " + JSON.stringify(extra) : ""}`);
    }
};
const read = (p: string) => readFileSync(p, "utf8");
const strip = (s: string) =>
    s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "").replace(/^\s*\*.*$/gm, "");

const img = strip(read("src/app/editor/business/nodes/ImageBizNode.tsx"));
const lens = strip(read("src/app/editor/business/nodes/LensWindow.tsx"));
const css = read("src/styles/canvas-app.css");

/* ═══ A 门：门外整套不出现 ═══ */
{
    ok("A1 ★门 = 有选中行（复用既有 highlightedRid，不新造状态）", /const inReviewMode = !!doc\.highlightedRid/.test(img));

    /* 框：门外不画 */
    ok("A2 ★门外不画框", /\{inReviewMode && marqueeRect\.w > 0 \?/.test(img), "用户①：不在核对就不该出现");

    /* activeBox：门外返回 null（窗自然不出现）*/
    ok("A3 ★门外 activeBox 为 null", (() => {
        const m = img.match(/const activeBox = useMemo[\s\S]*?\}, \[[^\]]*\]\);/);
        return !!m && /if \(!inReviewMode\) return null/.test(m[0]);
    })());

    /* 悬停：门外不响应 */
    ok("A4 ★门外悬停不响应（不写 hoverAt）", /if \(!inReviewMode\) return; \/\/ 门外：毫无反应/.test(img));

    /* 点击：门外不响应 */
    ok("A5 ★门外点击不响应", (() => {
        const m = img.match(/const onWrapClick = useCallback[\s\S]*?\n\s*\),/);
        return !!m && m[0].length > 100 && /if \(!inReviewMode\) return;/.test(m[0]);
    })());
}

/* ═══ B 开关：× 只关窗，不清选中（用户定乙）═══ */
{
    ok("B1 有 lensOpen 开关（门内的独立开合）", /const \[lensOpen, setLensOpen\] = useState/.test(img));
    ok("B2 窗显示条件 = 门内 + 开关打开", /\{lensOpen && activeBox && winPos \?/.test(img));
    ok("B3 有 closeLens（关窗的唯一入口）", /const closeLens = useCallback/.test(img));

    /* ★ 核心：不能把高亮清掉 */
    ok("B4 ★closeLens 不清选中行（用户定乙）", (() => {
        const m = img.match(/const closeLens = useCallback\([\s\S]*?\}, \[\]\);/);
        return !!m && !/highlightRid/.test(m[0]) && !/highlightedRid/.test(m[0]);
    })(), "旧代码 toggle 会把选中行一起清掉 —— 用户明确否决");

    ok("B5 onClose 绑的是 closeLens（不是内联的 highlightRid）", /onClose=\{closeLens\}/.test(img));
    ok("B6 ★整个文件不再用 highlightRid 做关窗", !/doc\.highlightRid\?\.\(doc\.highlightedRid/.test(img));
}

/* ═══ C 门内工具保留（用户⑤：定住不能删）═══ */
{
    ok("C1 框跟随仍在（onWrapMove 写 hoverAt）", /setHoverAt\(at\)/.test(img));
    ok("C2 ★钉住仍在（用户明确要求保留）", /const \[pinnedAt, setPinnedAt\]/.test(img));
    ok("C3 拖框微调仍在", /const onMarqueeDown = useCallback/.test(img) && /setDraftBox\(/.test(img));
    ok("C4 点击图片可钉住/解除", /if \(pinnedAt\) \{[\s\S]{0,140}setPinnedAt\(null\)/.test(img));
}

/* ═══ D 生命周期 ═══ */
{
    ok("D1 ★进入核对模式自动开窗", /if \(inReviewMode && !prevInReviewRef\.current\) \{[\s\S]{0,90}setLensOpen\(true\)/.test(img));
    ok("D2 ★退出核对模式全部清空", /if \(!inReviewMode && prevInReviewRef\.current\) \{[\s\S]{0,300}setPinnedAt\(null\)/.test(img));
    ok("D3 ★关窗后点图片能重开", /if \(!lensOpen\) \{[\s\S]{0,90}setLensOpen\(true\)/.test(img));
    ok("D4 退出时清 lastHoverRef（不带到下次）", /lastHoverRef\.current = null;[\s\S]{0,40}prevInReviewRef\.current = inReviewMode/.test(img) || /prevInReviewRef[\s\S]{0,400}lastHoverRef\.current = null/.test(img));
}

/* ═══ E 缩放：三个入口 + 记住倍数 ═══ */
{
    /* 入口1：窗上滚轮 */
    ok("E1 ★滚轮绑在窗上（原来绑在 130px 的框上，难瞄准）", /onWheel=\{[^}]*onZoomStep\?\.\(e\.deltaY\)/.test(lens));
    ok("E2 滚轮有 stopPropagation（否则缩放整个画布）", /onWheel=\{\(e\) => \{\s*e\.stopPropagation\(\)/.test(lens));
    /* 入口2：− / ＋ 按钮 */
    ok("E3 ★有 − / ＋ 按钮（不用滚轮也能调）", /aria-label="缩小"/.test(lens) && /aria-label="放大"/.test(lens));
    /* 入口3：文字提示 */
    ok("E4 ★有「滚轮缩放」文字提示（解决'不知道怎么办'）", /滚轮缩放/.test(lens));
    ok("E5 窗自己不知道 MIN/MAX（边界只在 lensGeometry 一处）", !/MIN_ZOOM|MAX_ZOOM/.test(lens));

    /* 记住倍数 */
    ok("E6 ★倍数读存储（全画布共用）", /normalizeZoom\(readStore\(LENS_ZOOM_KEY\)\)/.test(img));
    ok("E7 ★倍数写存储（唯一写入口 setLensZoom）", /writeStore\(LENS_ZOOM_KEY, zoomToStore\(next\)\)/.test(img));
    ok("E8 ★走 platform/storage（画布层不直接碰 localStorage）", /from "\.\.\/\.\.\/\.\.\/platform\/storage"/.test(img) && !/localStorage/.test(img));

    /* 纯函数：校验范围与脏数据 */
    ok("E9 normalizeZoom 脏数据回落默认", normalizeZoom("abc") === DEFAULT_ZOOM, normalizeZoom("abc"));
    ok("E10 normalizeZoom 夹在范围内", normalizeZoom(99) === MAX_ZOOM && normalizeZoom(0) === MIN_ZOOM);
    ok("E11 normalizeZoom 对齐 0.5 刻度", normalizeZoom(4.3) === 4.5, normalizeZoom(4.3));
    ok("E12 zoomToStore 固定一位小数", zoomToStore(4) === "4.0", zoomToStore(4));
    ok("E13 stepZoom 上限不溢出", stepZoom(MAX_ZOOM, -1) === MAX_ZOOM);
    ok("E14 stepZoom 下限不溢出", stepZoom(MIN_ZOOM, 1) === MIN_ZOOM);

    /* CSS：控制条样式存在 */
    /* ★ 2026-11-21 用户指出"造轮子"：两个控件合成一个胶囊，且不再有我造的白底方块按钮*/
    ok("E15 单一胶囊（.lens-window-zoom 承载 − 4.0× ＋）", /\.lens-window-zoom\[data-v-11564ed9\]/.test(css));
    ok("E16 ★删掉了自造的 zoom 工具条样式", !/\.lens-window-zoombar/.test(css) && !/\.lens-window-zoombtn/.test(css));
    ok("E17 ★按钮无白底方块（沿用既有浮层语言）", /\.lens-zoom-btn\[data-v-11564ed9\] \{[\s\S]{0,200}background: transparent/.test(css));
    /*
     * ★ 2026-11-21 用户第二次指出「还是很丑，没对齐令牌」——根因是浏览器默认按钮外观：
     *   button 没清 appearance 时会自己画出白底 + 灰边 + 内阴影，
     *   于是我写的 background: transparent 被"看起来"覆盖掉了（截图里那个白方块）。
     *   必须显式 appearance: none 才能得到纯文字按钮。
     */
    ok("E18 ★按钮显式清掉浏览器默认外观（否则白底方块）", /\.lens-zoom-btn\[data-v-11564ed9\] \{[\s\S]{0,400}appearance: none/.test(css));
    ok("E19 ★与关闭键同一套底色（图片浮层惯例）", /\.lens-window-zoom\[data-v-11564ed9\] \{[\s\S]{0,400}background: rgba\(0, 0, 0, 0\.5\)/.test(css) && /\.lens-window-close\[data-v-11564ed9\] \{[\s\S]{0,300}background: rgba\(0, 0, 0, 0\.5\)/.test(css));
    ok("E20 ★胶囊只有一处定义（防重复覆盖）", (css.match(/\.lens-window-zoom\[data-v-11564ed9\] \{/g) ?? []).length === 1);

    /*
     * ★★ 2026-11-21 真实事故（浏览器 computed style 抓到，不是猜的）：
     *   按钮渲染成白底 + 2px outset，实测
     *     appearance: 'auto'  /  background: 'rgb(240,240,240)'  /  data-v: []
     *   根因**不是样式写错**，而是元素上没有 {...V}
     *   → `.lens-zoom-btn[data-v-11564ed9]` 整条规则不命中 →
     *   浏览器画出默认按钮外观。
     *
     * 本项目所有 scoped CSS 都靠这个属性，漏 {...V} = 样式静默失效。
     * 我前两轮一直在改颜色/圆角，方向全错 —— 这条断言逐个元素核，防止再漏。
     */
    const lensSrc = read("src/app/editor/business/nodes/LensWindow.tsx");
    const scopeMissing: string[] = [];
    {
        const lines = lensSrc.split("\n");
        let inTag = false;
        let name = "";
        let start = 0;
        let hasV = false;
        let cls = "";
        for (let i = 0; i < lines.length; i += 1) {
            const line = lines[i];
            if (!inTag) {
                const m = line.match(/<(button|span|div|canvas)\b/);
                if (m) {
                    inTag = true;
                    name = m[1];
                    start = i + 1;
                    hasV = false;
                    cls = "";
                }
            }
            if (!inTag) continue;
            if (/\.\.\.V/.test(line)) hasV = true;
            if (!cls) {
                const c = line.match(/className=\{[^}]*"([^"]+)"/) ?? line.match(/className="([^"]+)"/);
                if (c) cls = c[1];
            }
            /*
             * 判断"标签结束"必须排除箭头函数里的 `=>`（否则 style={{...}} / onX={() => …}
             * 会被误判成标签收尾，把有 {...V} 的元素误报成缺失）。
             */
            if (/(^|[^-=])>(?!>)/.test(line)) {
                if (!hasV) scopeMissing.push("L" + start + " <" + name + " class=" + cls + ">");
                inTag = false;
            }
        }
    }
    ok("E21 ★★每个带类名的元素都有 {...V}（漏了 = scoped CSS 静默失效）", scopeMissing.length === 0, scopeMissing);
    ok("E22 ★缩放按钮有 {...V}（DOM 实测过的那两个）", /className="lens-zoom-btn"/.test(lensSrc) && /\.\.\.V/.test(lensSrc));

    /*
     * ★ 2026-11-21 用户：「连基本图标与图标居中对齐都没有」
     *
     * 原来按钮里放的是**文字字符** −（U+2212 数学减号）/ ＋（U+FF0B 全角加号）：
     *   · 全角加号宽度 ≠ 半角减号 → 两个按钮字形一大一小
     *   · 文字按 baseline 排，18px 方框里必然偏上/偏下
     * 项目既有惯例（.contour-icon-btn）是：grid + place-items:center + 16px SVG。
     * 这里锁住三件事：① 用 SVG 不是字符 ② 按钮 grid 居中 ③ svg 有固定尺寸。
     */
    ok("E23 ★按钮用 SVG 图标（不是文字字符）", /viewBox="0 0 16 16"/.test(lensSrc));
    ok("E24 ★按钮 JSX 里不再有 −/＋ 字符（只在注释/title 里）", !/>\s*[−＋]\s*</.test(lensSrc));
    ok("E25 ★按钮 grid 居中（项目既有图标按钮做法）", /\.lens-zoom-btn\[data-v-11564ed9\] \{[\s\S]{0,400}place-items: center/.test(css), "抄 .contour-icon-btn：不靠 baseline");
    ok("E26 ★SVG 有固定尺寸（16×16，同 .contour-icon-btn svg）", /\.lens-zoom-btn\[data-v-11564ed9\] svg \{[\s\S]{0,120}width: 16px/.test(css));
    /* 几何居中验证：横线 y=7.25 h=1.5 → 中心 8 = viewBox 16 的正中 */
    ok("E27 ★减号横线几何居中（7.25 + 1.5/2 = 8）", /y="7\.25" width="10" height="1\.5"/.test(lensSrc));
    ok("E28 ★加号竖线几何居中（x=7.25 w=1.5 → 中心 8）", /x="7\.25" y="3" width="1\.5" height="10"/.test(lensSrc));
}

console.log(`[核对模式门] 通过 ${pass} 条${fail ? `，失败 ${fail} 条` : ""}`);
if (fail) process.exit(1);
