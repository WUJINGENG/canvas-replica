// 临时入口：把 derive 引擎与 review deriver 打进同一个模块图
// （否则两份 bundle 各有自己的 DERIVERS Map，注册了也查不到）
export * from "../src/app/editor/business/flow/derive";
import "../src/app/editor/business/flow/derivers/review";