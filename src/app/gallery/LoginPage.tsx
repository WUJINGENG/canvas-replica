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
 *   .cloud-login-panel form label   display:grid; gap:5px; font-size:9px; color:var(--ink-soft)
 *   .cloud-login-panel form input   width:100%; height:38px; padding:0 11px; border-radius:8px
 *   .cloud-login-actions        grid-template-columns:minmax(0,1fr) auto; gap:8px
 *   .cloud-login-actions button height:37px; padding:0 14px; border-radius:8px
 *   button.secondary            min-width:92px
 *
 * 【文案来源】标的设置窗口原文（Settings-Dazr4bJk.js L122772 附近）
 *   DX OS CLOUD / 登录在线账号 / 邮箱地址 / 密码 / name@example.com / 输入登录密码 /
 *   注册账号 ↗ /「使用官网注册的邮箱和密码登录。凭据由本机安全保存，不会提供给应用页面。」
 *
 * 【颜色】标的在 `cloud-account-page` 下有一套自己的 --account-* 令牌（紫色系），
 *   按用户要求**不用**那套，改为本项目 theme.css 令牌：
 *     标题 eyebrow → --accent
 *     主按钮       → --accent / --on-accent
 *     次按钮       → --control + --line
 *     面板底       → --canvas-param-popover
 *     面板边       → --line-soft
 *     输入框       → --glass-hi + --line
 *
 * 【一处有意的去重】标的里这段说明文字只出现在面板左侧（页面标题是「DX OS 账号」）。
 *   本项目页面外壳要求标题行（.gallery-head）自带副标题，若两处都写同一句就重复了。
 *   处理：标题 h1 用「登录在线账号」，副标题用与面板不同的一句概括；
 *   面板左侧保留源码原文，保证面板本身与源码一致。
 *
 * 【登录逻辑】照抄源项目 canvas-api.ts L109-121：
 *   login() 只负责请求；token 的落盘由调用方写进登录态（本项目落在 backend.ts 的 setToken）。
 *   后端：POST /api/auth/login，请求体 {username, password}，成功取 data.token。
 *   注：本项目用「用户名 + 密码」登录（后端 accounts 口径），输入框提示沿用标的的
 *   name@example.com 样式 —— 用户名与邮箱在本后端等价（用户名即账号）。
 */
import { useEffect, useState } from "react";
import { V } from "@/shared/scopes";
import { GALLERY_LOGO } from "./galleryIcons";
import { LOGIN_ICONS } from "./loginIcons";
import { getBackend, setToken } from "../platform/backend";

export function LoginPage() {
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const [loggedIn, setLoggedIn] = useState(false);
    // 密码明文可见（排查复制粘贴是否带入隐藏字符用）
    const [showPwd, setShowPwd] = useState(false);

    // 首次进入时看有没有已存的 token
    useEffect(() => {
        setLoggedIn(getBackend().isLoggedIn());
    }, []);

    const submit = async () => {
        if (busy) return;
        setBusy(true);
        setError("");
        try {
            const token = await getBackend().login(email.trim(), password);
            setToken(token);
            setLoggedIn(true);
            setPassword("");
        } catch (reason) {
            setError(reason instanceof Error ? reason.message : String(reason));
        } finally {
            setBusy(false);
        }
    };

    const logout = () => {
        getBackend().logout();
        setLoggedIn(false);
    };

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

                    {loggedIn ? (
                        <div className="cloud-login-done" {...V}>
                            <b {...V}>已登录</b>
                            <p {...V}>当前账号已获得访问权限，可使用识别、图纸解析等能力。</p>
                            <button type="button" className="secondary" onClick={logout} {...V}>
                                退出登录
                            </button>
                        </div>
                    ) : (
                        <form
                            className="cloud-login-form"
                            autoComplete="on"
                            onSubmit={(e) => {
                                e.preventDefault();
                                void submit();
                            }}
                            {...V}
                        >
                            <label {...V}>
                                邮箱地址
                                <input
                                    type="text"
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
                                <span className="cloud-login-pwd" {...V}>
                                    <input
                                        type={showPwd ? "text" : "password"}
                                        autoComplete="current-password"
                                        required
                                        placeholder="输入登录密码"
                                        value={password}
                                        onChange={(e) => setPassword(e.target.value)}
                                        {...V}
                                    />
                                    <button
                                            type="button"
                                            className="cloud-login-eye"
                                            aria-label={showPwd ? "隐藏密码" : "显示密码"}
                                            title={showPwd ? "隐藏密码" : "显示密码"}
                                            onClick={() => setShowPwd((v) => !v)}
                                            {...V}
                                    >
                                            <span
                                                dangerouslySetInnerHTML={{
                                                    __html: showPwd ? LOGIN_ICONS.EYE_SLASH : LOGIN_ICONS.EYE,
                                                }}
                                                {...V}
                                            />
                                    </button>
                                </span>
                            </label>
                            {error ? (
                                <div className="cloud-login-error" role="alert" {...V}>
                                    {error}
                                </div>
                            ) : null}
                            <div className="cloud-login-actions" {...V}>
                                <button type="submit" disabled={busy} {...V}>
                                    {busy ? "正在登录…" : "登录在线账号"}
                                </button>
                                <button type="button" className="secondary" {...V}>
                                    注册账号 ↗
                                </button>
                            </div>
                        </form>
                    )}
                </div>
            </div>
        </div>
    );
}
