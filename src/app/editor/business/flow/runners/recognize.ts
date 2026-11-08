/**
 * flow/runners/recognize.ts —— 执行「recognize-image」生产请求。
 *
 * 职责极窄：拿到"这张图要识别进那张表"，调识别链路。
 * 结果怎么落表、来源身份怎么记，全在 recognition.ts 里（那里是识别链路的唯一 owner）。
 */
import { imageInputOfNode, runBatchRecognition } from "../../recognition";
import { registerTaskRunner } from "../tasks";
import type { FlowTask } from "../derive";

type RecognizeTask = Extract<FlowTask, { kind: "recognize-image" }>;

registerTaskRunner("recognize-image", async (raw, ctx) => {
    const task = raw as RecognizeTask;
    const image = ctx.ops.getNodes().find((n) => n.id === task.fromNodeId);
    if (!image) return; // 图已经不在画布上 → 没有原始数据可识别

    const input = imageInputOfNode(image);
    if (!input) return; // 图还没附件 → 不猜

    await runBatchRecognition({
        images: [input],
        ops: ctx.ops,
        canvasId: ctx.canvasId,
        ...(ctx.modelNumber ? { modelNumber: ctx.modelNumber } : {}),
        /**
         * 目标表由**原始数据的接收方**决定（derive 声明的），这里不推断、不建表、不猜。
         */
        targets: [{ imageNodeId: task.fromNodeId, reviewNodeId: task.targetNodeId }],
    });
});
