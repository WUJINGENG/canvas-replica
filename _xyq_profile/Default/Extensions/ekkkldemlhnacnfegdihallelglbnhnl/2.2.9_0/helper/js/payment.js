(function ($) {
    $.getUrlParam = function (name) {
        var reg = new RegExp("(^|&)" + name + "=([^&]*)(&|$)");
        var r = window.location.search.substr(1).match(reg);
        if (r != null) return unescape(r[2]);
        return null;
    }
})(jQuery);

var payment_method = 'alipay'
function get_buy_product() {
    var username = MZK_BGS.mzk_user_info.username;
    username = username.indexOf('@iwest.com') > -1 ? username + "(游客账号)" : username;
    $("#mzk_user_username").html(username);
    $("#mzk_user_level_button").html(MZK_BGS.mzk_user_info.vip_level + '<br/><span style="font-size: 12px;color: #bd2828">(请妥善保管好您的账号，因产品特殊性充值后暂不支持退款)</span>');
    if (MZK_BGS.mzk_user_info.is_vip) {
        $("#mzk_user_type").html(get_lan_msg("user_vip_title"));
        $("#mzk_vip_exp").html(MZK_BGS.mzk_user_info.vip_expired);
    } else {
        $("#mzk_user_type").html(get_lan_msg("user_member_title"));
        $("#mzk_vip_exp").html(get_lan_msg("vip_expiry_date_status"));
    }

    MZK_getJSON_DATA("api/pay/goods", {}, function (data) {
        if (data.status == 0) {
            var last_id = 0;
            $.each(data.data.goods, function (i, k) {
                // var s_str = '<div class="form-check">';
                // s_str += '<input class="form-check-input" type="radio" name="product_id" id="product_id_' + k.goodsId + '" value="' + k.goodsId + '">';
                // s_str += '<label class="form-check-label" for="product_id_' + k.goodsId + '">';
                // s_str += '  ￥' + k.salePrice + ' - ' + k.goodsName;
                // s_str += '</label>';
                // s_str += '</div>';

                //f-state
                var s_str = '<div class="f-li" id="product_id_' + k.goodsId + '" data-id="' + k.goodsId + '">\n' +
                    '                        <div class="f-moy">￥' + k.salePrice + '</div>\n' +
                    '                        <div class="f-dj">' + k.goodsName + '</div>\n' +
                    '                    </div>'
                $("#product_list_ul").append(s_str);
                last_id = k.goodsId;
            });
            $("#product_list_ul .f-li").eq(0).addClass('f-state')
            $("#product_list_ul .f-li").on('click', function () {
                $('.f-li').removeClass('f-state')
                $(this).addClass('f-state')
            })
            $("#product_id_" + $.getUrlParam('pid')).addClass('f-state')
            $.each(data.data.payments, function (i, k) {
                var s_str = '<div class="form-check">';
                s_str += '<input class="form-check-input" type="radio" name="payment_method" id="payment_method_' + k.method + '" value="' + k.method + '">';
                s_str += '<label class="form-check-label" for="payment_method_' + k.method + '">';
                switch (k.method) {
                    case "alipay":
                        s_str += k.name + '<i class="fab fa-alipay"></i>';
                        break;
                    case "wechat":
                        s_str += k.name + '<i class="fab fa-weixin"></i>';
                        break;
                    default:
                        s_str += k.name;
                }

                s_str += '</label>';
                s_str += '</div>';
                $("#payment_list_ul").append(s_str);
            });

            $.each(data.notes, function (i, k) {
                var s_str = '<div class="alert alert-info" role="alert">' + k + '</div>';
                $("#notes").append(s_str);
            });

            $("#payment_method_alipay").attr("checked", true);
        } else {
            alert("获取服务套餐失败 [" + data.msg + "]");
        }
    });
}

function get_payment_html() {
    if (!$.getUrlParam('pid')) window.close();
    var product_id = $("#product_list_ul .f-state").attr('data-id');
    var c_backurl = chrome.runtime.getURL("helper/order_check.html?transfer_no=");
    clearInterval(last_order_info.last_task_id);
    MZK_getJSON_DATA("api/pay/submit", {
        goodsId: product_id,
        payment: payment_method,
        returnUrl: chrome.runtime.getURL("helper/order_check.html")
    }, function (data) {
        if (data.status == -10) {
            $.confirm({
                title: '错误',
                content: '您的用户登陆信息已经丢失，请重新登陆。',
                buttons: {
                    OK: function () {
                        close_windows();
                    }
                }
            });
            return;
        }

        if (data.status != 0) {
            $.confirm({
                title: '错误',
                content: data.msg,
                buttons: {
                    OK: function () {
                    }
                }
            });
            return;
        }

        data = data.data
        last_order_info.transfer_no = data.orderNo;
        if (true) {
            if (data.type == "web") {
                $.confirm({
                    icon: 'fa fa-spinner fa-spin',
                    title: "支付中",
                    content: "请在新窗口中完成支付. 如果浏览器没有自动跳转到付款页面，<a href='" + data.payUrl + "' target='gotoalipay'>请点此链接打开支付页面</a>",
                    type: 'blue',
                    buttons: {
                        cancel: function () {
                            clearInterval(last_order_info.last_task_id);
                        },
                        payok: {
                            text: '支付完成',
                            action: function () {
                                if (!get_pay_result()) {
                                    window.location.href = c_backurl + last_order_info.transfer_no;
                                }
                            }
                        }
                    }
                });
                window.open(data.payUrl, "westpay");
            } else {
                $.confirm({
                    title: '请使用 支付宝 扫码支付',
                    content: '<div style="height:256px;width:256px;" id="qrcode"></div>',
                    type: 'blue',
                    buttons: {
                        cancel: function () {
                            clearInterval(last_order_info.last_task_id);
                        },
                        ok: {
                            text: '支付完成',
                            btnClass: 'btn-blue',
                            action: function () {
                                if (!get_pay_result()) {
                                    window.location.href = c_backurl + last_order_info.transfer_no;
                                }
                            }
                        }
                    }
                });
                last_order_info.wx_code_url = data.alipay_url;
                setTimeout(function () {
                    new QRCode(document.getElementById("qrcode"), last_order_info.wx_code_url);
                }, 500);
            }
        } else { // 微信
            $.confirm({
                title: '请使用 微信 扫码支付!',
                content: '<div style="height:256px;width:256px;" id="qrcode"></div>',
                type: 'green',
                buttons: {
                    cancel: function () {
                        clearInterval(last_order_info.last_task_id);
                    },
                    ok: {
                        text: '支付完成',
                        btnClass: 'btn-green',
                        action: function () {
                            if (!get_pay_result()) {
                                window.location.href = c_backurl + last_order_info.transfer_no;
                            }
                        }
                    }
                }
            });
            last_order_info.wx_code_url = data.wx_code_url;
            setTimeout(function () {
                new QRCode(document.getElementById("qrcode"), last_order_info.wx_code_url);
            }, 500);
        }

        start_check_payment_status();
    });
}

// 订单信息
var last_order_info = {
    transfer_no: "",
    retry_count: 0,
    last_task_id: 0,
    wx_code_url: "",
    tabs_id: 0
};

function start_check_payment_status() {
    last_order_info.retry_count = 0;
    last_order_info.last_task_id = setTimeout(function () {
        check_payment_status()
    }, 10000);
}

function check_payment_status() {
    last_order_info.retry_count++;
    if (!last_order_info.transfer_no || last_order_info.retry_count > 120) { // 超过30 次，取消。
        //clearInterval(last_order_info.last_task_id);
        last_order_info.retry_count = 0;
        last_order_info.transfer_no = "";
        //MZK_BGS.show_notifications_msg('payment_'+last_order_info.transfer_no,"VIP 购买超时，自动取消。");
        return;
    } else {
        setTimeout(function () {
            check_payment_status()
        }, 10000);
    }

    get_pay_result();
}

function get_pay_result() {
    MZK_getJSON_DATA("api/pay/check", {orderNo: last_order_info.transfer_no}, function (data) {
        if (data.status == 0) {
            data = data.data
            if (data.isPay == true && typeof data.uinfo !== "undefined") {
                chrome.storage.local.set({uinfo: JSON.stringify(data.uinfo)}, function () {
                });
                MZK_BGS.mzk_user_info = data.uinfo;
                iggservice.load_storage_config()
                keep_session();
                $.confirm({
                    title: '完成!',
                    content: '购买成功 , 您的VIP已到账，请点击右上角ilink图标切换VIP线路使用!',
                    buttons: {
                        OK: function () {
                            close_windows();
                        }
                    }
                });
                clearInterval(last_order_info.last_task_id);
                last_order_info.retry_count = 0;
                last_order_info.transfer_no = "";
                return true;
            } else {
                return false;
            }
        }
    });
}

function re_rsync_userinfo() {
    MZK_getJSON_DATA("api/check", {}, function (data) {
        if (data.status == 0) {
            if (typeof data.data.uinfo !== "undefined") {
                chrome.storage.local.set({uinfo: JSON.stringify(data.data.uinfo)}, function () {
                });
                //iggservice.mzk_user_info = data.data.uinfo;
                iggservice.KeepLive_Session();
                $.confirm({
                    title: '完成!',
                    content: '同步用户信息完成,请查看VIP 是否到账，如果还未到账，请发工单联系客服.',
                    buttons: {
                        OK: function () {
                            close_windows();
                        }
                    }
                });
            }
        }
    });
}

$(document).ready(function () {
    check_user_login(function () {
        // if (MZK_BGS.mzk_user_info.username.indexOf('@iwest.com') > -1) {
        //     location.href = '../login.html?/muser/login?payment'
        //     return
        // }
        get_buy_product();
        lang_init();
        //iggservice.KeepLive_Session();
        $("#gotopay_button").click(function () {
            get_payment_html();
        });

        $("#re_sync_userinfo").click(function () {
            re_rsync_userinfo();
        });
    });

    $('.f-zffs').on('click', function () {
        $('.f-zffs').find('img').attr('src', '../image/unselect.png');
        $('.f-zffs').find('span').css('color', '#212529');
        $(this).find('img').attr('src', '../image/xz2.png');
        $(this).find('span').css('color', '#2A8ABE');
        payment_method = $(this).attr('data-type');
    })
});