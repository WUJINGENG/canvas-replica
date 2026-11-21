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
    var upimages = $('.upimages');
    var images = []

    $.each(upimages, function (i, k) {
        images.push(JSON.parse(decodeURI($(k).attr('data-json'))))
    });
    images = JSON.stringify(images)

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
                    proxyList: proxy_app_list,
                    images: images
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
    MZK_getJSON_DATA("api/apply/list", {}, function (data) {
        if (data.status == 0) {
            $.each(data.data.list, function (i, k) {
                //var s_str = '<div class="f-head-tis"><span class="f-text">' + k.noticeContent + '</span><img src="../image/xxx.png" alt=""></div>';
                var s_str = '<div class="f-head-tis"><span class="f-text">' + k.noticeContent + '</span></div>';
                $("#notes").append(s_str);
            });
            if (typeof data.data.tips !== "undefined" && data.data.tips.length > 0) {
                alert_msg(data.data.tips);
            }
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
        $('.images').on('change', function () {
            var _this = $(this)
            var file = _this[0].files[0];
            if (file) {
                var formData = new FormData();
                formData.append('file', file);
                MZK_getJSON_DATA("api/apply/upload", formData, function (data) {
                    if (data.status == 0) {
                        _this.parent().html('<img class="upimages" data-json="' + (encodeURI(JSON.stringify(data.data))) + '" src="' + data.data.url + '">')
                    }
                });
            }
        })

        if (!MZK_BGS.mzk_user_info.is_vip || MZK_BGS.mzk_user_info.vip_level < 1) {
            //$("#tracket_autofix").hide();
        }
    });
});