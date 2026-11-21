(function ($) {
    $.getUrlParam = function (name) {
        var reg = new RegExp("(^|&)" + name + "=([^&]*)(&|$)");
        var r = window.location.search.substr(1).match(reg);
        if (r != null) return unescape(r[2]);
        return null;
    }
})(jQuery);

!(function () {
    function goPage() {
        var url = $.getUrlParam('r')

        function getDateString() {
            const today = new Date();
            return today.toISOString().slice(0, 10);
        }

        chrome.storage.local.set({show_free_tips: getDateString()}, () => {
        });
        window.open(url)
        window.close()
    }

    $('#goPage').on('click', function () {
        goPage()
    })

    $('.close').on('click', function () {
        $('#myModal').css('display', 'none')
    })
    $('#signPage').on('click', function () {
        $('#myModal').css('display', 'block')
    })

    var check = function (flush) {
        MZK_getJSON_DATA("rest/tips", {}, function (data) {
            if (data.status == 0) {
                if (data.data.sign && data.data.sign == true) {
                    goPage()
                    return
                }

                if (flush) {
                    return;
                }

                $('.list-unstyled').html(data.data.tips)

                if (data.data.signEnable && data.data.signEnable == true) {
                    $('#goPage').css('display', 'none')
                    $('#signPage').css('display', 'inline-block')
                    $('#signTips').html(data.data.signTips)
                    $('#signTitle').html(data.data.signTitle)
                    $('#signQrTitle').html(data.data.signQrTitle)

                    new QRCode(document.getElementById("signQrcode"), {
                        text: data.data.signUrl,
                        width: 300,
                        height: 300,
                        colorDark: "#000000",
                        colorLight: "#ffffff",
                        correctLevel: QRCode.CorrectLevel.H
                    });
                }
            }
        });
    }
    check()
    setInterval(() => {
        check(true)
    }, 8888);
})()