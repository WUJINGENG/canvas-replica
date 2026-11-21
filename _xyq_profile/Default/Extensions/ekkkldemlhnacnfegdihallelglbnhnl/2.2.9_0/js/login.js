var last_send_email = sessionStorage.getItem('last_send_email');
var last_sendmail_time = sessionStorage.getItem('last_sendmail_time');

(function ($) {
    $.getUrlParam = function (name) {
        var reg = new RegExp("(^|&)" + name + "=([^&]*)(&|$)");
        var r = window.location.search.substr(1).match(reg);
        if (r != null) return unescape(r[2]);
        return null;
    }
})(jQuery);

function send_auth_code(uemail, _acallback) {
    if (check_parent_user_islogin()) return;
    var curr_sec = new Date().getTime() / 1000;
    if (typeof last_send_email !== "undefined" && last_send_email == uemail && (curr_sec - last_sendmail_time) < 120) {
        $.confirm({
            title: "没有收到验证码？",
            content: "请先检查垃圾箱! 垃圾箱也没有的话， 请再次确认邮件账号填写是否正确哦。",
            type: "orange",
            buttons: {
                OK: function () {
                    $("#login_mail_username").focus();
                }
            }
        });
        return;
    }
    var postData = GetFormBbject();
    postData.email = postData.code + postData.ext
    MZK_getJSON_DATA("auth/sendCode", postData, function (data) {
            if (data.status != 0) {
                $.confirm({
                    title: "Error",
                    content: data.msg,
                    type: "red",
                    buttons: {
                        OK: function () {
                            ;
                        }
                    }
                });
            } else {
                if (typeof data.reg_status !== "undefined" && data.reg_status != "open" && !MZK_BGS.mzk_user_info.is_vip) {
                    close_register_note(data.close_msg);
                    return;
                }

                $("#get_email_code").text(get_lan_msg("email_auth_send_ok")).prop('disabled', true);
                $.confirm({
                    title: get_lan_msg("success_title"),
                    type: "green",
                    content: get_lan_msg("email_auth_send_ok_tips"),
                    buttons: {
                        OK: function () {
                            $("#login_authcode").focus();
                            localStorage.setItem("last_email_username", $("#login_mail_username").val());
                            localStorage.setItem("last_email_domain", $("#login_mail_ext").val());
                        }
                    }
                });
                chrome.action.setPopup({popup: "login.html"});
                last_sendmail_time = new Date().getTime() / 1000;
                last_send_email = uemail;
                sessionStorage.setItem('last_sendmail_time', last_sendmail_time);
                sessionStorage.setItem('last_send_email', last_send_email);
            }
            if (_acallback) _acallback();
        }
    );
}


function GetFormBbject() {
    var paramObj = {};
    $.each($('#loginform').serializeArray(), function (_, kv) {
        paramObj[kv.name] = kv.value;
    });
    return paramObj;
}


function login_page_init() {
    if (check_parent_user_islogin()) return;
    $("#login_mail_username").on('paste', function (e) {
        return false;
    });
    $("#get_email_code").on("click", function () {
        var email_username = $("#login_mail_username").val();
        if (!email_username || !/^[a-z0-9\._-]{2,36}$/igm.test(email_username)) {
            $.confirm({
                title: "Error",
                type: "red",
                content: get_lan_msg("email_username_error"),
                buttons: {
                    OK: function () {
                        $("#login_mail_username").focus();
                    }
                }
            });
            return;
        }
        var email_domain_ext = $("#login_mail_ext").val();
        if (email_domain_ext === "@gmail.com") {
            email_username = email_username.replace(".", "");
            $("#login_mail_username").val(email_username);
        }
        var email_address = email_username.toLowerCase() + email_domain_ext;

        if (/^([0-9]+)$/ig.test(email_username) && email_domain_ext === "@gmail.com" && isExistOption("login_mail_ext", "@qq.com")) {
            $.confirm({
                title: "注意",
                content: "亲，您输入的是纯数字账号,但选择的邮箱后缀是Gmail。请注意这是您的Gmail邮箱而不是QQ.com邮箱吗？",
                buttons: {
                    OK: {
                        text: "是Gmail",
                        action: function () {
                            continue_send_code(email_address);
                        },
                    },
                    NO: {
                        text: "是QQ.com",
                        action: function () {
                            $("#login_mail_ext").val("@qq.com");
                            $("#login_mail_username").focus();
                        },
                    },
                    OTHER: {
                        text: "都不是",
                        action: function () {
                            $("#login_mail_username").focus();
                        },
                    },
                }
            });
            return;
        }
        continue_send_code(email_address);
    });

    function continue_send_code(email_address) {
        $("#login_authcode").val('');
        send_auth_code(email_address, function () {
        });
    }

    function isExistOption(id, value) {
        var isExist = false;
        var count = $('#' + id).find('option').length;

        for (var i = 0; i < count; i++) {
            if ($('#' + id).get(0).options[i].value == value) {
                isExist = true;
                break;
            }
        }
        return isExist;
    }

    $("#submit_login").on("click", function () {
        if (check_parent_user_islogin()) return;
        var username = $('[name="username"]').val()
        if (username.length < 6) {
            $.confirm({
                title: "提示",
                content: '用户名不可小于6位字符',
                type: "red",
                buttons: {
                    OK: function () {
                        ;
                    }
                }
            });
            return;
        }
        var password = $('[name="password"]').val()
        if (password.length < 6) {
            $.confirm({
                title: "提示",
                content: '密码不可小于6位字符',
                type: "red",
                buttons: {
                    OK: function () {
                        ;
                    }
                }
            });
            return;
        }
        start_loading();
        var postData = GetFormBbject();
        postData.username = username
        postData.password = password

        iggservice.email_login(postData, function (response) {
            stop_loading();
            if (response.token) {
                localStorage.setItem("last_email_username", username);
                localStorage.setItem("last_email_domain", $("#login_mail_ext").val());
                sessionStorage.removeItem("last_sendmail_time");
                sessionStorage.removeItem("last_send_email");
                /**
                 * setpopup 不正常，无法恢复正常主页。
                 */
                chrome.action.setPopup({popup: "main.html"});
                var curr_page = window.location.href.split("?", 3);
                if (curr_page.length == 3 && curr_page[2] == 'payment') {
                    window.location.href = "/helper/payment.html?pid=1";
                    return
                }
                if (typeof response.is_show_notice !== "undefined" && response.is_show_notice == "ok") {
                    window.location.href = "/helper/notice.html";
                } else {
                    $.confirm({
                        title: get_lan_msg("success_title"),
                        type: "green",
                        content: "登录成功.",
                        buttons: {
                            OK: function () {
                                window.location.href = "/helper/notice.html";
                            }
                        }
                    });
                }

            } else {
                $.confirm({
                    title: "Error",
                    content: response.msg,
                    type: "red",
                    buttons: {
                        OK: function () {
                            ;
                        }
                    }
                });
            }
        });
    });


    $(".forget").on("click", function () {
        // 示例数组
        var myArray = iggservice.getconfig().mzk_backup_server;
        var randomIndex = Math.floor(Math.random() * myArray.length);
        var randomItem = myArray[randomIndex];
        console.log(randomItem)
        location.href = randomItem + 'accountFind.html'
    })

    $('#email_login').on('click', function () {
        $('#username_login').removeClass('panel-active')
        $(this).addClass('panel-active')
        $('#email_login_panel').show()
        $('#username_login_panel').hide()
    })

    $('#username_login').on('click', function () {
        $('#email_login').removeClass('panel-active')
        $(this).addClass('panel-active')
        $('#username_login_panel').show()
        $('#email_login_panel').hide()
    })

    var send = false
    $('#send_email_code').on('click', function () {
        if (send == true) {
            return;
        }

        var email = $('#email-select').val()
        if (email == '') {
            alert("请选择登录邮箱")
            return
        }

        var userMail = $('#user-mail').val()
        if (userMail == '') {
            alert("请输入邮箱用户名")
            return
        }

        var loginEmail = userMail + email
        console.log(loginEmail)

        var postData = {
            email: loginEmail
        }
        var time = 60
        iggservice.email_send(postData, function (response) {
            stop_loading();

            if (response.status == 0) {
                send = true
            } else {
                $.confirm({
                    title: "Error",
                    content: response.msg,
                    type: "red",
                    buttons: {
                        OK: function () {
                            ;
                        }
                    }
                });
                return
            }
            $('#send_email_code').html(time + '秒后可重发')
            $('#send_email_code').css('background', '#F4F5F7')
            $('#send_email_code').css('color', '#6c757d')
            var int = setInterval(function () {
                time--;
                if (time <= 0) {
                    send = false
                    clearInterval(int)
                    $('#send_email_code').html('重新发送')
                    $('#send_email_code').css('background', '#2A8ABE')
                    $('#send_email_code').css('color', '#fff')
                    return
                }
                $('#send_email_code').html(time + '秒后可重发')
            }, 1000)

            if (response.msg) {
                $.confirm({
                    title: "提示",
                    content: response.msg,
                    buttons: {
                        OK: function () {
                            ;
                        }
                    }
                });
            }
        });
    })


    $('#email_submit_login').on('click', function () {
        var email = $('#email-select').val()
        if (email == '') {
            alert("请选择登录邮箱")
            return
        }

        var userMail = $('#user-mail').val()
        if (userMail == '') {
            alert("请输入邮箱用户名")
            return
        }

        var userMailCode = $('#user-mail-code').val()
        if (userMailCode == '') {
            alert("请输入邮箱验证码")
            return
        }

        var loginEmail = userMail + email
        console.log(loginEmail)

        start_loading();
        var postData = {
            email: loginEmail,
            checkcode: userMailCode
        }
        iggservice.email_login(postData, function (response) {
            stop_loading();
            if (response.token) {
                localStorage.setItem("last_email_username", loginEmail);
                localStorage.setItem("last_email_domain", $("#login_mail_ext").val());
                sessionStorage.removeItem("last_sendmail_time");
                sessionStorage.removeItem("last_send_email");
                /**
                 * setpopup 不正常，无法恢复正常主页。
                 */
                chrome.action.setPopup({popup: "main.html"});
                var curr_page = window.location.href.split("?", 3);
                if (curr_page.length == 3 && curr_page[2] == 'payment') {
                    window.location.href = "/helper/payment.html?pid=1";
                    return
                }
                if (typeof response.is_show_notice !== "undefined" && response.is_show_notice == "ok") {
                    window.location.href = "/helper/notice.html";
                } else {
                    $.confirm({
                        title: get_lan_msg("success_title"),
                        type: "green",
                        content: "登录成功.",
                        buttons: {
                            OK: function () {
                                window.location.href = "/helper/notice.html";
                            }
                        }
                    });
                }

            } else {
                $.confirm({
                    title: "Error",
                    content: response.msg,
                    type: "red",
                    buttons: {
                        OK: function () {
                            ;
                        }
                    }
                });
            }
        });
    })
}

function check_parent_user_islogin() {
    if (MZK_BGS.mzk_user_token && typeof MZK_BGS.mzk_user_info.u_type !== "undefined" && "parent" === MZK_BGS.mzk_user_info.u_type) {
        $.confirm({
            title: get_lan_msg("success_title"),
            type: "green",
            content: "亲，你已经登录过了.",
            buttons: {
                OK: function () {
                    window.close();
                    close_windows();
                }
            }
        });
        return true;
    } else {
        return false;
    }
}

jQuery(function () {
    lang_init();
    page_init({"iggaction": "login"});
    view_page_init_func = login_page_init;
    $('#email-select').val('@qq.com')

    chrome.storage.local.get(['u_s'], function (res) {
        if (res.u_s == 'auto_s1') {
            $('#showLoginout').css('display', '')
        }
    })
});