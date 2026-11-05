/**
 * patch-stage-2.mjs —— 把 CanvasStage 接到新的扩展点上：
 *   ① 启动装配（bootstrapCanvas）
 *   ② NodeCard 增加 patch 回调（渲染器改数据的唯一入口）
 *
 * 只做精确字符串替换，锚点找不到就报错退出。
 */
import { readFileSync, writeFileSync } from "node:fs";

const p = "D:/应用盘/CanvasReplica/src/components/CanvasStage.tsx";
let s = readFileSync(p, "utf8");
const before = s.length;

/** ① import bootstrap + 模块级装配 */
const importAnchor = `import { CanvasTools } from "./CanvasTools";`;
if (!s.includes(importAnchor)) {
    console.error("✗ import 锚点找不到");
    process.exit(1);
}
s = s.replace(importAnchor, `${importAnchor}\nimport { bootstrapCanvas } from "@/canvas/bootstrap";`);

const typeImportAnchor = `import type { CanvasCard, CanvasConnection, Viewport } from "@/canvas/types";`;
if (!s.includes(typeImportAnchor)) {
    console.error("✗ 类型 import 锚点找不到");
    process.exit(1);
}
s = s.replace(
    typeImportAnchor,
    `${typeImportAnchor}

/** 启动装配（幂等）：注册端口策略 + 卡片渲染器。以后接自己的节点只改 bootstrap.ts */
bootstrapCanvas();`,
);

/** ② patchCard 回调 */
const regAnchor = `    const registerEl = useCallback((id: string, el: HTMLElement | null) => {
        if (el) cardEls.current.set(id, el);
        else cardEls.current.delete(id);
    }, []);`;
if (!s.includes(regAnchor)) {
    console.error("✗ registerEl 锚点找不到");
    process.exit(1);
}
s = s.replace(
    regAnchor,
    `${regAnchor}

    /** 渲染器改卡片数据的唯一入口（以后加节点参数也走这里） */
    const patchCard = useCallback((id: string, patch: Partial<CanvasCard>) => {
        setCards((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
    }, []);`,
);

/** ③ NodeCard 传 patch */
const nodeCardAnchor = `                                        registerEl={registerEl}
                                    />`;
if (!s.includes(nodeCardAnchor)) {
    console.error("✗ NodeCard 锚点找不到");
    process.exit(1);
}
s = s.replace(
    nodeCardAnchor,
    `                                        registerEl={registerEl}
                                        patch={(next) => patchCard(card.id, next)}
                                    />`,
);

writeFileSync(p, s, "utf8");
console.log(`✓ 接线完成 ${before} -> ${s.length} 字节`);
