/**
 * 登录页 —— 与「新建站点」页同一个做法：
 *   主区域沿用项目现有页面外壳（.gallery-main > .gallery-head > 标题行），
 *   内容区照标的 `.cloud-login-panel` 的**排版**复刻，颜色字体走本项目令牌。
 *
 * 【排版数值来源】标的 dist/assets/CNaLm0ew.css（scoped data-v-c2bb512b）
 *   .cloud-login-panel          padding:22px; display:grid;
 *                               grid-template-columns:minmax(240px,.8fr) minmax(320px,1.2fr);
 *                               align-items:center; gap:26px; border-radius:14px
 *   .cloud-login-copy           display:flex; align-items:center; gap:13px
 *   .cloud-login-logo           52×52; padding:12px; border-radius:15px
 *   .cloud-login-copy>span:last-child  display:grid; gap:3px
 *   .cloud-login-copy small     8.5px; font-weight:850; letter-spacing:.12em
 *   .cloud-login-copy h4        18px; margin:0
 *   .cloud-login-copy p         10px; line-height:1.5; margin:0
 *   .cloud-login-panel form     display:grid; grid-template-columns:minmax(0,1fr);
 *                               align-content:center; gap:10px
 *   .cloud-login-panel form label   display:grid; gap:5px; font-size:9px
 *   .cloud-login-panel form input   width:100%; height:38px; padding:0 11px; border-radius:8px
 *   .cloud-login-actions        grid-template-columns:minmax(0,1fr) auto; gap:8px
 *   .cloud-login-actions button height:37px; padding:0 14px; border-radius:8px
 *   button.secondary            min-width:92px
 *
 * 【文案来源】标的设置窗口原文（Settings-Dazr4bJk.js L122772 附近）
 *   DX OS CLOUD / 登录在线账号 / 邮箱地址 / 密码 / name@example.com / 输入登录密码 /
 *   注册账号 ↗ /「使用官网注册的邮箱和密码登录。凭据由本机安全保存，不会提供给应用页面。」
 *
 * 【一处有意的去重】标的里这段说明文字只出现在面板左侧（页面标题是「DX OS 账号」）。
 *   本项目页面外壳要求标题行（.gallery-head）自带副标题，若两处都写同一句就重复了。
 *   处理：标题 h1 用「登录在线账号」，副标题用与面板不同的一句概括；
 *   面板左侧保留源码原文，保证面板本身与源码一致。
 *
 * 【本轮范围】只做静态外观；表单不提交。
 */
import { useState } from "react";
import { V } from "@/shared/scopes";
import { GALLERY_LOGO } from "./galleryIcons";

export function LoginPage() {
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");

    return (
        <div className="gallery-main" {...V}>
            {/* 标题行：与「全部画布」「新建站点」同构 */}
            <header className="gallery-head" {...V}>
                <div {...V}>
                    <div className="gallery-title-row" {...V}>
                        <div {...V}>
                            <span className="gallery-eyebrow" {...V}>
                                DX OS CLOUD
                            </span>
                            <h1 {...V}>登录在线账号</h1>
                        </div>
                    </div>
                    <p className="gallery-sub" {...V}>
                        登录后可同步积分、在线模型与会员信息。
                    </p>
                </div>
            </header>

            {/* 内容区：左右内边距与 .gallery-head 一致（30px），铺满到右边缘 */}
            <div className="login-page" {...V}>
                <div className="cloud-login-panel" {...V}>
                    <div className="cloud-login-copy" {...V}>
                        <span className="cloud-login-logo" {...V}>
                            <img src={GALLERY_LOGO} alt="" {...V} />
                        </span>
                        <span {...V}>
                            <small {...V}>DX OS CLOUD</small>
                            <h4 {...V}>登录在线账号</h4>
                            <p {...V}>使用官网注册的邮箱和密码登录。凭据由本机安全保存，不会提供给应用页面。</p>
                        </span>
                    </div>

                    <form
                        className="cloud-login-form"
                        autoComplete="on"
                        onSubmit={(e) => {
                            e.preventDefault();
                        }}
                        {...V}
                    >
                        <label {...V}>
                            邮箱地址
                            <input
                                type="email"
                                inputMode="email"
                                autoComplete="username"
                                required
                                placeholder="name@example.com"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                {...V}
                            />
                        </label>
                        <label {...V}>
                            密码
                            <input
                                type="password"
                                autoComplete="current-password"
                                required
                                placeholder="输入登录密码"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                {...V}
                            />
                        </label>
                        <div className="cloud-login-actions" {...V}>
                            <button type="submit" {...V}>
                                登录在线账号
                            </button>
                            <button type="button" className="secondary" {...V}>
                                注册账号 ↗
                            </button>
                        </div>
                    </form>
                </div>
            </div>
        </div>
    );
}
