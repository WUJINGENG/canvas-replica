/**
 * 轮廓类业务节点声明 —— **自动提取轮廓**专用卡。
 *
 * ══ 这张卡是什么 / 不是什么（用户 2026-11-08 裁定拆两半）══
 *   ✅ 是：连上底图 → 机器自动提出轮廓 + 与核对表行绑身份 + 参数控制 + 拉直 + 复制
 *   ❌ 不是：手绘、挖孔、画矩形、布尔运算 —— 那些归"钢笔（手绘）节点"，本轮不做
 *
 * ══ 尺寸 360×520 ══
 *   **宽度 360 = 本项目 Agent/LLM 卡的世界宽度**（`creation.ts` L128 `llm: { w: 360 }`），
 *   用户 2026-11-08 口径："宽度和这个一样"（指 Agent 卡）。
 *   高度 520 是让"预览 + 参数 + 轮廓列表"刚好放下；再多就在卡内滚动。
 *   ⚠ 源项目的轮廓卡是 960×600（`constant/canvas.ts` L30/L86）—— **我们与它不同**，
 *     因为源项目那张卡里只有一块画布、没有任何控件；我们要放参数/列表/部件，按 360 宽排更紧凑。
 *
 * ══ 端口（逐条照抄源项目 `lib/canvas/node-declarations.ts` L145-152）══
 *   inputs:  image（底图 media.image）+ rows（核对行 json）
 *   outputs: contours（轮廓点集 json, multiple）
 *   连线合法性由 portCompatibility 判：
 *     · 模板图片 output image(media.image) → 本卡 image(media.image)   同型 ✓
 *     · 核对表   output rows(table)        → 本卡 rows(json)           规则4 允许 ✓
 *
 * ══ 为什么本轮没有 body ══
 *   registerBusinessNodes 允许正文缺省（只渲染卡壳与端口），这样"数据通不通"可以先独立验证；
 *   卡片正文（预览 / 状态行 / 全屏按钮）是第 6 步的事。
 *   ⚠ 所以本步提交后轮廓节点**能连线、能自动提取、数据落库**，但画面上还看不到轮廓 —— 如实登记。
 *
 * ══ 图标（⚠ 未定，暂用占位）══
 *   本项目图标库（quickMenuIcons.ts）只有标的自带的 13 个键，没有轮廓适用的；
 *   源项目用的是 lucide 的 PenTool，与本项目的 Phosphor 体系不同源，直接搬会画错。
 *   这里先取 IMAGE_COMPARE（语义上"轮廓来自这张图"），**等用户定最终图标**再换。
 */
import type { BusinessNodeSpec } from "../register";
import { QUICK_MENU_ICONS } from "../../quickMenuIcons";
import { BUSINESS_NODE_TYPES } from "../plugin";
import { ContourNode } from "./contourNode";

export const CONTOUR_BUSINESS_NODES: BusinessNodeSpec[] = [
    {
        definition: {
            type: BUSINESS_NODE_TYPES.contour,
            kind: "panel",
            version: 1,
            stateVersion: 1,
            title: "轮廓",
            category: "data",
            defaultSize: { width: 360, height: 520 },
            /**
             * 端口契约（2026-11-08 按「线只传数据」铁律修正）：
             *   · image 改成 media.image[] + multiple:true —— 上游来几张图就收几张，
             *     不是"只收一张"。原来写 media.image（标量）等于契约层面只允许一路，
             *     这才是"两张图只出一张轮廓"的根因（不是 UI 没画）。
             *   · rows 保持单值：核对表的行自带归属身份（sync.fromSha 指向它属于哪张图），
             *     多表会带来"同一行属于哪张图"的歧义，等真有需求再按归属规则放开。
             */
            inputs: [
                { id: "image", title: "底图", type: "media.image[]", multiple: true },
                /**
                 * ★ 2026-11-14 改名「核对行」→「行数据」（用户："端口只有核对表，
                 *   但连核对表也能实现，语义模糊"）。
                 *
                 * 根因和排版卡那次一样：端口原来按**来源节点类型**命名（核对表），
                 * 而核对表与用料表本来就是**同一套 12 列行**（flow/derivers/sheet.ts:17），
                 * 轮廓卡读的也只是"行"（contour.ts:60 起，按 sourceKind === "rows" 处理，
                 * 不关心上游是 review 还是 sheet）。名字写着核对表、用料表也能用 → 必然糊。
                 *
                 * 现在按**数据角色**命名：谁产 12 列行都能接（核对表 / 用料表 / 变换）。
                 */
                { id: "rows", title: "行数据", type: "json" },
            ],
            outputs: [{ id: "contours", title: "轮廓点集", type: "json", multiple: true }],
        },
        menu: { label: "轮廓", icon: QUICK_MENU_ICONS.IMAGE_COMPARE },
        /*
         * 端口契约（2026-11-14 按"数据角色"命名，不再按来源节点类型）：
         *   image ← 模板图（底图）
         *   rows  ← 任何产 12 列行的上游：核对表 / 用料表 / 变换
         * ★ accept 决定的是"拉线吸附时给不给这个口"（connectionSnap.ts:39/68），
         *   漏了 sheet 就会表现为"用料表拉线过来找不到轮廓卡的口"——
         *   用户 2026-11-14 报的"语义模糊"就是这里 + businessFlow 漏了 contour。
         *   BUSINESS_FLOW: templateImage → contour、review → contour、sheet → contour
         */
        ports: {
            inputs: {
                /**
                 * ★ 2026-12-20 追加 "image-generate"（Agent 生图卡）——纯增量，不删除
                 *   "template"。生图卡写的是同一套 business.attachment 形状、产出同一个
                 *   sourceKind:"image"，轮廓卡这边不需要再加任何读图逻辑，只是端口契约的
                 *   角色白名单要把新角色放进来，否则拉线会被 pickLinkPorts 判定为不合法连接。
                 */
                image: { accepts: ["template", "image-generate"] },
                /**
                 * ★2026-11-14 撤销一次错误改动：这里曾补过 `"dxf"`，**已退回**。
                 *
                 * 我当时看到 `derivers/contour.ts:103` 把 dxf 算进 aliveRowIds，
                 * 就以为"实现支持 DXF、只是契约没写"。但没往下读 L60：
                 *   `if (s.sourceKind !== "rows") continue;` ← dxf 在这里就被跳过，**根本不建帧**；
                 *   L89 的合成帧寿命也只认 rows。
                 * 而 L103 那半句实际是空转：dxf 的 identity 是整张图纸的 sha
                 *   （producers.ts:106），轮廓绑定的 partRowId 是行级 rid
                 *   （review.ts:74 用 ridOfTaskRow(sha, index) 生成）—— 两者对不上。
                 *
                 * 结论：**DXF 连到轮廓卡没有任何有用效果**，不该给它开路。
                 * 教训：读了行号不等于读了链路；"代码里出现了某个类型"不等于"支持这个类型"。
                 */
                rows: { accepts: ["review", "sheet", "transform"] },
            },
        },
        body: ContourNode,
    },
];
