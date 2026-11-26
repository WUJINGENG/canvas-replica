/**
 * layout/StageTools.tsx —— 兼容出口。
 *
 * 画布顶栏与缩放键的实现已收到 stageChrome/StageToolbar（GB-18 P1：
 * 轮廓全屏与排版画布共用一份，不再在右下角手抄三键）。
 * 这里把原来的名字转出去，避免旧 import 破裂。
 */
export {
    StageToolbar,
    StageZoomButtons,
    zoomHandlersFromCamera,
    type StageToolbarProps,
    type StageZoomHandlers,
    type StageToolOption,
} from "../stageChrome/StageToolbar";
