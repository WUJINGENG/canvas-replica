/**
 * 业务节点注册入口 —— 编辑器挂载时调用一次（幂等）。
 *
 * 为什么单独一个文件：EditorShell 要调它，但 EditorShell 不该知道业务节点清单长什么样
 * （清单归 business/nodes/index.ts）。这里只做「把清单交给注册机制」这一件事。
 */
import { registerBusinessNodes } from "./register";
import { BUSINESS_NODE_SPECS } from "./nodes";

let done = false;

export function bootstrapBusinessNodes(): void {
    if (done) return;
    done = true;
    registerBusinessNodes(BUSINESS_NODE_SPECS);
}
