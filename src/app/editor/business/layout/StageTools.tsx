/**
 * layout/StageTools.tsx —— 画布工具条（适应窗口 / 缩小 / 放大）
 *
 * 从 LayoutStage 提出来，二维与一维共用一份（照标的 Workspace.tsx:229 的三键）。
 * 之前一维没有工具条 = 两边手感不一致，用户 2026-11-11 指出。
 *
 * 只做"显示 + 把动作交回调用方"：相机逻辑在 stageCamera.ts，这里不碰。
 */
import { V } from "@/shared/scopes";
import type { StageCamera } from "./stageCamera";

type Props = {
    /** 放大/缩小以视口中心为锚点，所以要当前相机 */
    camera: StageCamera;
    zoomAt: (factor: number, at: [number, number]) => void;
    fitView: () => void;
    /** 额外的说明文字（如"几何已校验"），渲染在工具条同一行左侧 */
    hint?: string;
};

export function StageTools({ camera, zoomAt, fitView, hint }: Props) {
    /* 视口中心（世界坐标）：点按钮缩放时围绕它，不像滚轮那样围绕光标 */
    const center: [number, number] = [camera.x + camera.w / 2, camera.y + camera.h / 2];

    return (
        <>
            {hint ? (
                <div className="layout-stage-hint" {...V}>
                    {hint}
                </div>
            ) : null}
            <div className="layout-stage-tools" {...V}>
                <button type="button" title="适应窗口" onClick={fitView} {...V}>
                    适应窗口
                </button>
                <button type="button" title="缩小" aria-label="缩小" onClick={() => zoomAt(1.25, center)} {...V}>
                    −
                </button>
                <button type="button" title="放大" aria-label="放大" onClick={() => zoomAt(0.8, center)} {...V}>
                    ＋
                </button>
            </div>
        </>
    );
}
