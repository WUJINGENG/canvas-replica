flowOut = false
mainConfig = {
    homeLink: 'https://ilink-a.com',
    mobileLink: 'https://m.kuajieo.com'
}

check_user_login(function () {
    __pageinit();
});

function enable_connect_button() {
    $('#connect_net').hide();
    $('#dis_connect_net').show();
    $("#mzk_home_link_text").html(get_lan_msg("vpn_connected"));
    MZK_BGS.mzk_is_connect = true;
}

function disable_connect_button() {
    $('#connect_net').show();
    $('#dis_connect_net').hide();
    $("#mzk_home_link_text").html(get_lan_msg("vpn_click_connect"));
    MZK_BGS.mzk_is_connect = false;
}

function change_connect_model(is_reconn) {
    if (MZK_BGS.mzk_is_connect && is_reconn) {
        open_vpn();
    }

    if (MZK_BGS.mzk_pac_config.geoip_switch === true) {
        $("#connect_mode_text").html(get_lan_msg("vpn_mode_geoip_enable"));
        $("#connect_mode_div").css({color: "#333"});
    } else {
        $("#connect_mode_text").html(get_lan_msg("vpn_mode_geoip_disable"));
        $("#connect_mode_div").css({color: "#e5e5e5"});
    }
}


function Resume_vpn_display_status() {
    // 连接模式
    change_connect_model(0);
    if (MZK_BGS.mzk_is_connect && MZK_BGS.mzk_server_id) {
        enable_connect_button();
    } else {
        disable_connect_button();
    }
}


function __pageinit() {
    lang_init();
    if (!MZK_BGS.mzk_user_token) return;
    if (MZK_BGS.mzk_select_server_info) {
        $("#server_name").html(MZK_BGS.mzk_select_server_info.name);
        Resume_vpn_display_status();
    } else {
        iggservice.get_default_server(function () {
            $("#server_name").html(MZK_BGS.mzk_select_server_info.name);
            Resume_vpn_display_status();
            open_vpn();
            enable_connect_button();
            if (MZK_BGS.mzk_user_info.is_vip) {
                MZK_BGS.KeepLive_Session();
            }
        });
    }
    $("#exp_date").html(MZK_BGS.mzk_user_info.vip_expired);
    $("#mzk_app_ver").html(MZK_BGS.mzk_config.app_ver);
    $('.f-btn').on("click", function () {
        if (!MZK_BGS.mzk_is_connect) {
            // if (flowOut && MZK_BGS.mzk_user_info.is_vip < 1) {
            //     $.alert({
            //         title: '提示',
            //         content: get_lan_msg("flow_out_tips"),
            //     });
            //     return false
            // }
            if (!MZK_BGS.mzk_server_id) {
                alert(get_lan_msg("vpn_must_select_server_tips"));
                return false;
            }
            open_vpn();
            console.log("open connect");
            enable_connect_button();
        } else {
            close_vpn(function () {
                disable_connect_button();
            });
            console.log("close connect");
        }
    });

    if (MZK_BGS.mzk_config.device_name === "firefox" && typeof browser !== "undefined" && !MZK_BGS.mzk_config.is_ff_privateBrowsingAllowed) {
        $("#firefox_per_tips").show();
        $("#firefox_per_tips_div").click(function () {
            window.open(chrome.runtime.getURL("helper/ff_tips.html"), "iLinkhelper");
        });
    }

    $("#connect_mode_div").on("click", function () {
        if (!MZK_BGS.mzk_user_info.is_vip || MZK_BGS.mzk_user_info.vip_level < 1) {
            only_vip_tips();
            return false;
        }
        window.location.href = "helper/pmodel.html";
    });

    if (!MZK_BGS.mzk_user_info.is_vip) {
        $("#connect_mode_div").css({color: "#e5e5e5", cursor: "not-allowed"});
    }

    $('.language ul li').on("click", function () {
        $(this).addClass('active').siblings().removeClass('active');
    });
    $("#mzk_select_link").on("click", function () {
        // if (flowOut && MZK_BGS.mzk_user_info.is_vip < 1) {
        //     $.alert({
        //         title: '提示',
        //         content: get_lan_msg("flow_out_tips"),
        //     });
        //     return false
        // }
        window.location.href = "select_line.html";
    });

    $("#mzk_buyvip_buutton").on("click", function () {
        window.open(chrome.runtime.getURL("/helper/payment.html?pid=2"), "iLinkhelper");
    });

    $("#vip_date_tips").on("click", function () {
        window.open(chrome.runtime.getURL("/helper/payment.html?pid=2"), "iLinkhelper");
    });

    $("#client_page_link").on("click", function () {
        window.open(chrome.runtime.getURL("page.html?/client/download"), "iLinkhelper");
    });

    $("#mzk_setting_buutton").on("click", function () {
        window.location.href = "setting.html";
    });

    if (MZK_BGS.mzk_user_info.is_vip) {
        $("#main_notes").html(MZK_BGS.mzk_config.vip_notice.title).on("click", function () {
            if (/^http/g.test(MZK_BGS.mzk_config.vip_notice.url)) {
                window.open(MZK_BGS.mzk_config.vip_notice.url, "iLink");
            } else {
                window.location.href = MZK_BGS.mzk_config.vip_notice.url;
            }
        });

        var now = new Date();
        var expired = new Date(MZK_BGS.mzk_user_info.vip_expired);
        var diffTime = expired.getTime() - now.getTime();
        var diffDay = Math.floor(diffTime / (1000 * 60 * 60 * 24));
        diffDay = diffDay == 0 ? 1 : diffDay;

        $('.vip-show').eq(0).show()
        $('.vip-show').eq(1).hide()

        if (diffDay > 7) {
            $('#show-vip-time').html('VIP：' + MZK_BGS.mzk_user_info.vip_expired)
        } else {
            if (diffDay < 0) {
                $('#show-vip-time').hide()
                $('#show-vip-tips').html('您的VIP已到期，点我立即续费')
                return;
            }
            $('#show-vip-time').css('color', '#bd2130')
            $('#show-vip-time').html('VIP仅剩' + diffDay + '天，点我立即续费')
        }
        $('#show-vip-tips').hide()
    } else {
        $("#main_notes").html(MZK_BGS.mzk_config.notice.title).on("click", function () {
            if (/^http/g.test(MZK_BGS.mzk_config.notice.url)) {
                window.open(MZK_BGS.mzk_config.notice.url, "iLink");
            } else {
                window.location.href = MZK_BGS.mzk_config.notice.url;
            }
        });
        $('.vip-show').eq(1).show()
        $('.vip-show').eq(0).hide()
        $('#show-vip-time').hide()

        if (MZK_BGS.mzk_user_info.vip_outdate) {
            $('.vip-show').eq(1).find('span').html('VIP已到期')
            $('.vip-show').eq(1).find('span').on('click', () => {
                window.open(chrome.runtime.getURL("/helper/payment.html?pid=2"), "iLinkhelper");
            })
            $('#show-vip-tips').html('您的VIP已到期，点我立即续费')
        } else {
            $('#show-vip-tips').html('开通VIP可获取更多高速线路')
        }
    }

    $("#logout").on("click", function () {
        start_loading();
        logout(function () {
            close_vpn(function () {
                disable_connect_button();
                stop_loading();
                window.close();
            });
        });
    });

    $('#user_sign').on('click', function () {
        if ($('#user_sign').find('span').html() == '今日已签到') {
            return false
        }
        MZK_getJSON_DATA("api/userSign", {}, function (data) {
            if (data.status == 0) {
                $('#user_sign').find('span').html('今日已签到')
                check_status()
            } else {
                alert(data.msg)
            }
        })
    })

    check_proxy_permissions();
}

function check_proxy_permissions() {
    if (MZK_BGS.mzk_config.device_name === "firefox" && typeof browser !== "undefined") {
        var app_count = 0;
        chrome.management.getAll(function (ExtensionInfo) {
            ExtensionInfo.forEach(function (EInfo) {
                if (typeof EInfo.permissions !== "undefined" && EInfo.permissions.indexOf('proxy') !== -1 && EInfo.enabled === true && EInfo.id !== chrome.runtime.id && app_count < 1) {
                    app_count++;
                    $.dialog({
                        title: get_lan_msg("fix_proxy_error_title"),
                        content: get_lan_msg('firefox_proxy_error_tips', [EInfo.name]),
                    });
                }
            });
        });

        chrome.proxy.settings.get({
                'incognito': false
            },
            function (proxy_config) {
                if (proxy_config.levelOfControl === 'controlled_by_this_extension' && proxy_config.value.autoConfigUrl && !MZK_BGS.mzk_config.is_ff_privateBrowsingAllowed) {
                    $.confirm({
                        title: get_lan_msg("fix_proxy_error_title"),
                        content: get_lan_msg("firefox_proxy_self_error_tips"),
                        type: 'red',
                        typeAnimated: true,
                        buttons: {
                            ok: {
                                text: get_lan_msg("fix_button"),
                                btnClass: 'btn-red',
                                action: function () {
                                    window.open(chrome.runtime.getURL("helper/ff_tips.html"), "iLinkhelper");
                                    window.close();
                                }
                            },
                            close: function () {
                                window.close();
                            }
                        }
                    });
                } else if ((proxy_config.levelOfControl === 'controlled_by_this_extension' || proxy_config.levelOfControl === 'controllable_by_this_extension') && MZK_BGS.mzk_is_connect && !proxy_config.value.autoConfigUrl && MZK_BGS.mzk_config.is_ff_privateBrowsingAllowed) {
                    open_vpn();
                }
            });

    } else {
        chrome.proxy.settings.get({
                'incognito': false
            },
            function (proxy_config) {
                if (proxy_config['levelOfControl'] === 'controlled_by_other_extensions') {
                    $.confirm({
                        title: get_lan_msg("fix_proxy_error_title"),
                        content: get_lan_msg("fix_proxy_per_tips"),
                        type: 'red',
                        typeAnimated: true,
                        buttons: {
                            ok: {
                                text: get_lan_msg("fix_button"),
                                btnClass: 'btn-red',
                                action: function () {
                                    chrome.runtime.sendMessage({cmd: "check_proxy_permissions"});
                                }
                            },
                            close: function () {
                            }
                        }
                    });
                }
            });
        chrome.runtime.sendMessage({cmd: "check_proxy_permissions"});
    }
}

function check_status() {
    $('#ilink_version').html(chrome.runtime.getManifest().version)
    var mobileLink = localStorage.getItem('mobileLink');
    if (mobileLink) {
        $('#mobilePage').css('display', '');
    }
    MZK_getJSON_DATA("api/status", {}, function (data) {
        if (data.status == 0) {
            // if (data.data.vip == true) {
            //     $('.flow-exp-tip').css('display', 'none')
            //     $('.flow-show-c').css('display', 'none')
            //     if (!MZK_BGS.mzk_is_connect) {
            //         if (!MZK_BGS.mzk_server_id) {
            //             return false;
            //         }
            //         open_vpn();
            //         console.log("open connect");
            //         enable_connect_button();
            //     }
            //     flowOut = false
            //     return
            // }
            // console.log(data)
            // if (data.data.signFlowRate > 0) {
            //     $('#signFlow').html('签到流量：' + data.data.signFlowRate + 'MB')
            // } else {
            //     $('#signFlow').html('签到流量：已耗尽')
            // }
            // if (data.data.signFlowRate > 0) {
            //     $('#invtFlow').html('邀请流量：' + data.data.invtFlowRate + 'MB')
            // } else {
            //     $('#invtFlow').html('邀请流量：已耗尽')
            // }
            //
            // if (data.data.totalFlowRate > 0) {
            //     $('#totalFlow').html('总流量：' + data.data.totalFlowRate + 'MB')
            // } else {
            //     $('#totalFlow').html('总流量：暂无')
            // }
            //
            // if (data.data.surplusFlowRate > 0) {
            //     $('#surplusFlow').html('剩余可用：' + data.data.surplusFlowRate + 'MB')
            //     if (data.data.surplusFlowRate <= 50) {
            //         $('#surplusFlow').css('color', '#bd2130');
            //     }
            //     $('.flow-exp-tip').css('display', 'none')
            //     $('.flow-show-c').css('display', '')
            //     if (!MZK_BGS.mzk_is_connect) {
            //         if (!MZK_BGS.mzk_server_id) {
            //             return false;
            //         }
            //         open_vpn();
            //         console.log("open connect");
            //         enable_connect_button();
            //     }
            //     flowOut = false
            // } else {
            //     $('#surplusFlow').html('剩余可用：已耗尽')
            //     $('.flow-exp-tip').css('display', '')
            //     $('.flow-show-c').css('display', 'none')
            //     $('.flow-exp-tip').on('click', function () {
            //         window.open(chrome.runtime.getURL("/helper/payment.html?pid=2"), "iLinkhelper");
            //     })
            //     //断开vpn
            //     close_vpn(function () {
            //         disable_connect_button();
            //     });
            //     console.log("close connect");
            //     flow_tips()
            //     flowOut = true
            // }
            //
            // if (data.data.signDay == true) {
            //     $('#user_sign').find('span').html('今日已签到')
            // }

            //flow_tips()
            if (data.data.homeLink) {
                mainConfig.homeLink = data.data.homeLink
            }
            if (data.data.mobileLink && data.data.mobileLink.indexOf('http') > -1) {
                $('#mobilePage').css('display', '');
                localStorage.setItem('mobileLink', data.data.mobileLink)
                mainConfig.mobileLink = data.data.mobileLink
            } else {
                $('#mobilePage').css('display', 'none');
                localStorage.removeItem('mobileLink')
            }
        }
    })

    MZK_getJSON_DATA("api/tips", {}, function (data) {
        if (data.tip) {
            $('#tips').html(data.tip)
            $('.tips-c').css("display", "block")
        }
    })
    iggservice.setUserIpInfo()
    keep_session()
    // MZK_getJSON_DATA("api/notices", {}, function (data) {
    //     if (data.status == 0) {
    //         if (data.data.length > 0) {
    //             var content = data.data[0].noticeContent;
    //             // if (content.length > 15) {
    //             //     content = content.substring(0, 15) + '...'
    //             // }
    //             //$('#main_note').find('span').html(content)
    //         }
    //     }
    // });
}

$('#kefuMail').on('click', function () {
    window.open(chrome.runtime.getURL("helper/open_tracket.html"), "iLinkhelper");
})

$('#homePage').on('click', function () {
    window.open(mainConfig.homeLink, "iLinkhelper");
})

$('#mobilePage').on('click', function () {
    window.open(mainConfig.mobileLink, "iLinkhelper");
})

check_status()