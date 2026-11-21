var list = []

function add_new_feedback() {
    var addemail = $("#email").val();
    if (!addemail) {
        $("#email").focus();
        return;
    }
    if (addemail.indexOf('@') == -1) {
        $("#email").focus();
        $.confirm({
            title: '提示',
            content: '邮箱格式不正确',
            buttons: {
                OK: function () {
                }
            }
        });
        return;
    }
    var add_contents = $("#contents").val();
    if (!add_contents || contents.length < 5) {
        $.confirm({
            title: '提示',
            content: '请填写您要反馈的内容',
            buttons: {
                OK: function () {
                }
            }
        });
        $("#contents").focus();
        return;
    }
    var proxy_app_list = JSON.stringify(MZK_BGS.mzk_select_server_info);
    var line_addess_name = MZK_BGS.mzk_select_server_info.name + "|" + MZK_BGS.mzk_select_server_info.address;

    $.confirm({
        title: '提交确认',
        content: '请确认您的邮箱：' + addemail + '是否填写正确，后续反馈都将会发送至此邮箱',
        buttons: {
            OK: function () {
                MZK_getJSON_DATA("api/apply/submit", {
                    content: add_contents,
                    email: addemail,
                    proxyName: line_addess_name,
                    mode: MZK_BGS.mzk_connect_mode,
                    proxyList: proxy_app_list
                }, function (data) {
                    if (data.status == 0) {
                        $.confirm({
                            title: '提交成功',
                            content: '您的工单已提交成功，请等待客服处理，点击确认后自动关闭当前页面',
                            buttons: {
                                OK: function () {
                                    window.close();
                                }
                            }
                        });
                    }
                });
            },
            cannel: {
                text: "重新填写",
                btnClass: 'btn-red',
                action: function () {

                }
            }
        }
    });
}

function alert_msg(msg) {
    $.confirm({
        title: '温馨提示',
        content: msg,
        buttons: {
            OK: function () {
            },
            cannel: {
                text: "取消",
                btnClass: 'btn-red',
                action: function () {

                }
            }
        }
    });
}

function tracket_init() {
    MZK_getJSON_DATA("api/apply/record", {}, function (data) {
        if (data.status == 0) {
            list = data.data
            $.each(data.data, function (i, k) {
                var s_str = '';
                if (k.kefuStatus == 0) {
                    s_str = '<div class="f-head-tis"><span class="f-text" style="width: 75%;">' + k.content + '</span><span class="f-text">' + k.addTime + ' <font style="margin-left: 10px">等待处理</font></span></div>';
                } else {
                    s_str = '<div class="f-head-tis"><span class="f-text">' + k.content + '</span><span class="f-text" style="width: 80px;display: inline-block"><a class="showKefuNote" data-id="' + k.id + '" href="#">查看回复</a></span></div>';
                }
                $("#notes").append(s_str);
            });
            if (data.data.length == 0) {
                var s_str = '<div class="f-head-tis"><span class="f-text">暂无工单记录</span></div>';
                $("#notes").append(s_str);
            }
            $('.showKefuNote').on('click', function () {
                var content = list.find(x => x.id == $(this).attr('data-id')).kefuContent

                $.confirm({
                    title: '客服回复',
                    content: content,
                    buttons: {
                        OK: function () {
                        }
                    }
                });
            })
        }
    });
}

var other_app_list = [];

function get_otherproxylist() {
    chrome.management.getAll(function (ExtensionInfo) {
        ExtensionInfo.forEach(getappdetails);
    });
}

function getappdetails(ExtensionInfo) {
    if (typeof ExtensionInfo.permissions !== "undefined" && ExtensionInfo.permissions.indexOf('proxy') !== -1 && ExtensionInfo.enabled === true && ExtensionInfo.id !== chrome.runtime.id) {
        other_app_list.push(JSON.stringify(ExtensionInfo));
    }
}

function showKefu(id) {
    alert(id)
}


jQuery(function () {
    check_user_login(function () {
        tracket_init();
        get_otherproxylist();
        $("#curr_location").val(MZK_BGS.mzk_select_server_info.name);
        //$("#email").val(MZK_BGS.mzk_user_info.email);
        $("#submit_feedback").on("click", function () {
            add_new_feedback();
        });
        $("#tracket_autofix").on("click", function () {
            fix_proxy_permissions();
            iggservice.KeepLive_Session();
            $.confirm({
                title: '修复完成',
                content: '自动修复完成,请尝试访问Google试试。',
                buttons: {
                    OK: function () {
                    },
                    youtube: {
                        text: "打开Google",
                        btnClass: 'btn-red',
                        action: function () {
                            window.open("https://www.google.com/");
                        }
                    },
                }
            });
        });

        if (!MZK_BGS.mzk_user_info.is_vip || MZK_BGS.mzk_user_info.vip_level < 1) {
            //$("#tracket_autofix").hide();
        }
    });
});