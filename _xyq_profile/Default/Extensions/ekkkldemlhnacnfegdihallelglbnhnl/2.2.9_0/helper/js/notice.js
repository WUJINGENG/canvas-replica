function notice_init() {
    MZK_getJSON_DATA("api/notices", {}, function (data) {
        if (data.status == 0) {
            $.each(data.data, function (i, k) {
                var s_str = '<div class="f-head-tis"><span class="f-text">' + k.noticeContent + '</span></div>';
                $("#notes").append(s_str);
            });
        }
    });
}

jQuery(function () {
    notice_init();

    // check_user_login(function () {
    //     notice_init();
    // });
});