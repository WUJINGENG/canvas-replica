/**
 * 空画布提示 —— `.stage > .stage-hint`。
 *
 * 【证据】活体快照（空画布状态）：
 *   .stage-hint 1689.5×926 @0,0（铺满 stage）
 *   p        52×17.5 @818.75,432.25  文案「空白画布」
 *   p.sub    360×16   @664.75,478.75 文案「使用下方工具新建卡片，也可把图片从电脑或「文件夹管理」拖进来」
 *
 * 【显示条件】活体里只有空画布时出现；有卡片时不存在（复刻按 cards.length === 0 控制）。
 */
import { V } from "@/shared/scopes";

export function StageHint() {
    return (
        <div className="stage-hint" {...V}>
            <p {...V}>空白画布</p>
            <p className="sub" {...V}>
                使用下方工具新建卡片，也可把图片从电脑或「文件夹管理」拖进来
            </p>
        </div>
    );
}
