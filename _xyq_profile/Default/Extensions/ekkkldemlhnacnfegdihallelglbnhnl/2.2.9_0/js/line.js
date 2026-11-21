var server_list = new Array();
var totalPage = 0

function get_server_list() {
    MZK_getJSON_DATA("api/servers", {}, function (data) {
        if (data.status == 0) {

            var isVip = false
            if (MZK_BGS.mzk_user_info.is_vip == true) {
                $('#vip_list_ul').hide()
                isVip = true
            }

            var vipList = []
            var areas = [{name: "香港", list: []}]
            for (let i = 0; i < data.data.length; i++) {
                var line = data.data[i]
                if (line.vip_level == 0 && isVip === true) {
                    continue
                }
                if (line.vip_level > 0 && isVip === false) {
                    vipList.push(line)
                    continue
                }
                var start = line.name.indexOf('(') + 1
                var area = line.name.substring(start).replace(")", "")

                var index = -1
                for (let j = 0; j < areas.length; j++) {
                    if (areas[j].name == area) {
                        index = j
                    }
                }
                if (index > -1) {
                    areas[index].list.push(line)
                } else {
                    areas.push({name: area, list: [line]})
                }
            }

            console.log(areas)

            if (isVip == false) {
                $("#vip_list_ul").append('<div class="f-title">VIP线路</div>');
                for (let i = 0; i < vipList.length; i++) {
                    var k = vipList[i]
                    var s_str = '<div class="f-li">\n' +
                        '                <div class="f-text"><p class="f-mf">' + k.name + '</p></div>\n' +
                        '                <div class="f-btn" data-vip="true">开通VIP</div>\n' +
                        '            </div>'
                    $("#vip_list_ul").append(s_str);
                }
            }

            var rows = 0
            for (let i = 0; i < areas.length; i++) {
                var area = areas[i]
                for (let j = 0; j < area.list.length; j++) {
                    var s_str = ''
                    if (j == 0) {
                        s_str += '<div class="f-title">' + area.name + '地区</div>'
                    }

                    rows++
                    var k = area.list[j]
                    var match = MZK_BGS.mzk_select_server_info.line_sn == k.line_sn
                    if (k.connect) {
                        s_str += '<div ' + (rows % 7 == 0 || rows == 1 ? "id='page" + (++totalPage) + "'" : "") + ' class="f-li">\n' +
                            '                <div class="f-text">' +
                            '                       <p class="f-mf">' + k.name + '</p>' +
                            '                       <span style="display: ' + (k.line_desc == null ? 'none' : '') + '" class="f-desc">' + (k.line_desc == null ? '' : k.line_desc) + '</span>' +
                            '                   </div>\n' +
                            '                <div class="f-btn ' + (match ? 'f-btn-active' : '') + '" id="' + k.line_sn + '">' + (match ? '已连接' : '连接') + '</div>\n' +
                            '            </div>'
                    } else {
                        s_str += '<div ' + (rows % 7 == 0 || rows == 1 ? "id='page" + (++totalPage) + "'" : "") + ' class="f-li">\n' +
                            '                <div class="f-text"><p class="f-mf">' + k.name + '</p></div>\n' +
                            '                <div class="f-btn f-btn-disable" data-disable="true">已满员</div>\n' +
                            '            </div>'
                    }
                    $("#server_list_ul").append(s_str);
                    server_list[k.line_sn] = k;
                }
            }

            $(".f-btn").click(function () {
                if ($(this).attr('data-vip')) {
                    window.open(chrome.runtime.getURL("helper/payment.html?pid=2"))
                    return
                }
                if ($(this).attr('data-disable')) {
                    $.confirm({
                        title: '提示',
                        content: '当前线路已达到最大使用负载，请使用其他线路或者等待该线路负载降低后再使用，或开通VIP使用VIP专用线路不受限制',
                        type: 'red',
                        typeAnimated: true,
                        buttons: {
                            ok: {
                                text: get_lan_msg("to_buy_vip"),
                                btnClass: 'btn-red',
                                action: function () {
                                    window.open(chrome.runtime.getURL("helper/payment.html?pid=2"), "iLink_payment");
                                }
                            },
                            close: function () {
                            }
                        }
                    });
                    setTimeout(() => {
                        $('.jconfirm-content').find('div').css({'font-size': '16px'})
                    }, 10);
                    return
                }
                select_server(this.id);
            });
            $(".line-inform-free").css({cursor: "not-allowed"}).unbind("click");
            $(".line-inform-free > h4").css({color: "#e5e5e5"});
        } else {
            alert("获取服务器列表失败 [" + data.msg + "]");
        }
    });
}

function sleepms(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

var page = 0
$('.next-page').on('click', function () {
    page++
    if (totalPage < page) {
        page = location.href = "#server_list_ul"
        page = 0
    } else {
        location.href = "#page" + page
    }
})


async function select_server(sid) {
    var server_info = server_list[sid];
    chrome.storage.local.set({mzk_select_server_info: server_info, mzk_server_id: sid}, function () {
        chrome.runtime.sendMessage({cmd: "reload_server_line"});
        start_loading();
        open_vpn();
    });
    await sleepms(1500);
    stop_loading();
    window.location.href = "/main.html";
}

jQuery(function () {
    check_user_login(function () {
        get_server_list();
        lang_init();
    });
});