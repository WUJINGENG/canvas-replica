/** 浏览器存储能力（platform 层）—— 画布/状态层不得直接调 localStorage */
export function readStore(key: string): string | null {
    try { return localStorage.getItem(key); } catch { return null; }
}
export function writeStore(key: string, value: string): void {
    try { localStorage.setItem(key, value); } catch { /* 隐私模式忽略 */ }
}
