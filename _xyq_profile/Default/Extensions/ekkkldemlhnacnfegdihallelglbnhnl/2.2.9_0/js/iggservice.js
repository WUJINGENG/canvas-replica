const getObjectFromLocalStorage = async function (key) {
    return new Promise((resolve, reject) => {
        try {
            chrome.storage.local.get(key, function (value) {
                resolve(value[key]);
            });
        } catch (ex) {
            reject(ex);
        }
    });
};

chrome.runtime.onInstalled.addListener(function (details) {
    if (details.reason === 'install') {
        console.log('This is the first install of the extension.');
        // chrome.tabs.create({
        //     url: chrome.runtime.getURL("/helper/notice.html")
        // });
    } else if (details.reason === 'update') {
        var thisVersion = chrome.runtime.getManifest().version;
        console.log('This extension has been updated to version ' + thisVersion);
    }
});

var iggservice = (function () {

    var iggcfg = {};

    function getconfig() {
        return iggcfg;
    }

    function get_base_domain() {
        return "https://cerest.i-linka.com/";
        //return "http://127.0.0.1:9550/";
    }

    function init_config(init_callback) {
        console.log("init config");
        iggcfg.mzk_config = {
            base_domain: get_base_domain(),
            vip_base_domain: "",
            app_ver: "1.0.0",
            browser_ver: "",
            device_name: "chrome",
            curr_server_id: "",
            lang: "zh-CN",
            notice: {title: "开通VIP可获取更高速加速通道", url: "login.html"},
            vip_notice: {title: "iLink官方网站 https://ilink-a.com", url: "https://ilink-a.com"},
            api_ver: "1.0",
            uninstall_url: "",
            read_vip_exp_count: 1,
            is_ff_privateBrowsingAllowed: false,
            proxy_permissions_namewhilelist: ["IDM Integration Module"]
        };
        iggcfg.mzk_pac_config = {
            geoip_data: "[]",
            testdomain: {},
            test_pac_domain: [],
            auto_test_server_rank: [],
            geoip_switch: true,
        };
        iggcfg.mzk_user_token = "";
        iggcfg.mzk_is_connect = false;
        iggcfg.mzk_select_server_info = false;
        iggcfg.mzk_connect_mode = "smart";
        iggcfg.mzk_user_info = {};
        iggcfg.mzk_server_id = '';

        iggcfg.mzk_backup_server = [
            //"http://127.0.0.1:9550/",
            "https://cerest.i-linka.com/",
            "https://cerest.i-linkc.com/",
            "https://cerest.i-linkv.com/",
            "https://node.aalink.xyz/"
        ];

        iggcfg.mzk_vip_backup_server = [
            //"http://127.0.0.1:9550/",
            "https://node.aalink.xyz/",
            "https://cerest.i-linka.com/",
            "https://cerest.i-linkc.com/",
            "https://cerest.i-linkv.com/"
        ];

        iggcfg.mzk_config.vip_base_domain = "https://node.aalink.xyz/";
        //iggcfg.mzk_config.vip_base_domain = "http://127.0.0.1:9550/";

        load_storage_config(init_callback);
    }

    async function hash(string) {
        const utf8 = new TextEncoder().encode(string);
        const hashBuffer = await crypto.subtle.digest('SHA-256', utf8);
        const hashArray = Array.from(new Uint8Array(hashBuffer));
        const hashHex = hashArray
            .map((bytes) => bytes.toString(16).padStart(2, '0'))
            .join('');
        return hashHex;
    }

    function replace_hash_domain(hash_domain) {
        let i = 0;

        while (i < iggcfg.mzk_backup_server.length) {
            iggcfg.mzk_backup_server[i] = iggcfg.mzk_backup_server[i].replace('$udomain$', hash_domain);
            i++;
        }

        i = 0;
        while (i < iggcfg.mzk_vip_backup_server.length) {
            iggcfg.mzk_vip_backup_server[i] = iggcfg.mzk_vip_backup_server[i].replace('$udomain$', hash_domain);
            i++;
        }
    }

    function handleNavigation(details) {
        //console.log('Navigating to:', details.url);
        if (iggcfg.mzk_user_info.is_vip || !iggcfg.mzk_is_connect) {
            return
        }

        const handle = () => {
            if (details.url.includes('youtube.com') || details.url.includes('facebook.com')
                || details.url.includes('twitter.com') || details.url.includes('google.com')) {
                var url = chrome.runtime.getURL("/helper/free_user_site.html?r=" + encodeURI(details.url))
                chrome.tabs.update(details.tabId, {url: url});
            }
        }
        chrome.storage.local.get(['show_free_tips'], function (result) {
            if (typeof result.show_free_tips !== "undefined") {
                function currentDate() {
                    const today = new Date();
                    return today.toISOString().slice(0, 10);
                }

                if (result.show_free_tips === currentDate()) {
                    return;
                }
            }

            handle()
        })
    }

    function enable_vip_site_tips() {
        const isFirefox = typeof InstallTrigger !== 'undefined';
        if (iggcfg.mzk_user_info.is_vip || isFirefox) {
            disabled_vip_site_tips();
            return;
        }

        chrome.webNavigation.onBeforeNavigate.addListener(handleNavigation);
    }


    function disabled_vip_site_tips() {
        chrome.webNavigation.onBeforeNavigate.removeListener(handleNavigation);
    }

    async function load_storage_config(init_callback) {
        chrome.storage.local.get(null, function (result) {
            iggcfg.mzk_is_connect = result.mzk_is_connect;
            iggcfg.mzk_server_id = result.mzk_server_id;
            if (result.mzk_select_server_info) {
                iggcfg.mzk_select_server_info = result.mzk_select_server_info;
            }

            if (typeof result.mzk_is_connect !== "undefined" && result.mzk_is_connect == true) {
                set_badge_on();
            } else {
                set_badge_off();
            }

            if (typeof result.mzk_user_ip !== "undefined") {
                iggcfg.mzk_user_ip = result.mzk_user_ip;
            }

            if (typeof result.mzk_geoip_switch !== "undefined") {
                iggcfg.mzk_pac_config.geoip_switch = result.mzk_geoip_switch;
            }

            if (typeof result.test_pac_domain !== "undefined") {
                iggcfg.mzk_pac_config.test_pac_domain = result.test_pac_domain;
            }

            if (typeof result.pac_auto_test_server !== "undefined") {
                iggcfg.mzk_pac_config.testdomain = result.pac_auto_test_server;
            }

            if (typeof result.backup_url_domain !== "undefined") {
                iggcfg.mzk_backup_server = result.backup_url_domain;
                iggcfg.mzk_config.base_domain = iggcfg.mzk_backup_server[0];
            }

            if (typeof result.backup_vip_domain !== "undefined") {
                iggcfg.mzk_vip_backup_server = result.backup_vip_domain;
                iggcfg.mzk_config.vip_base_domain = result.backup_vip_domain[0];
            }

            if (typeof result.last_api_domain !== "undefined") {
                iggcfg.mzk_config.base_domain = result.last_api_domain;
                iggcfg.mzk_config.vip_base_domain = result.last_api_domain;
            }

            if (typeof result.proxy_permissions_namewhilelist !== "undefined") {
                iggcfg.mzk_config.proxy_permissions_namewhilelist = result.proxy_permissions_namewhilelist;
            }

            if (typeof result.mzk_token !== "undefined") {
                iggcfg.mzk_user_token = result.mzk_token;
            }

            var hash_domain = "";
            if (typeof result.last_hash_domain !== "undefined") {
                hash_domain = result.last_hash_domain;
                replace_hash_domain(hash_domain);
            } else {
                hash(new Date()).then(function (hex) {
                    hash_domain = hex.substring(0, 16);
                    chrome.storage.local.set({last_hash_domain: hash_domain});
                    replace_hash_domain(hash_domain);
                });
            }


            if (result.uinfo) {
                iggcfg.mzk_user_info = JSON.parse(result.uinfo);
            }

            var browser_ver = getFirefoxVersion();
            if (browser_ver) {
                iggcfg.mzk_config.device_name = "firefox";
                iggcfg.mzk_config.browser_ver = browser_ver;
                check_firefox_privateBrowsingAllowed();
            } else if (navigator.userAgent.match(/Edg\/([0-9]+)\./)) {
                iggcfg.browser_ver = getEdgeVersion();
                iggcfg.mzk_config.device_name = "edge";
                iggcfg.mzk_config.browser_ver = browser_ver;
            } else if (navigator.userAgent.match(/OPR\/([0-9]+)\./)) {
                iggcfg.browser_ver = getOperaVersion();
                iggcfg.mzk_config.device_name = "opera";
                iggcfg.mzk_config.browser_ver = browser_ver;
            } else {
                iggcfg.mzk_config.browser_ver = getChromeVersion();
            }

            var Manifest = chrome.runtime.getManifest();
            iggcfg.mzk_config.app_ver = Manifest.version;
            if (init_callback) init_callback();
            check_proxy_permissions();
            enable_vip_site_tips();
        });
    }

    function init_connect() {
        get_user_token(function () {
            if (iggcfg.mzk_is_connect) {
                init_config(function () {
                    open_vpn();
                });
            }
        });
    }

    function getChromeVersion() {
        var raw = navigator.userAgent.match(/Chrom(e|ium)\/([0-9]+)\./);
        return raw ? parseInt(raw[2], 10) : false;
    }

    function getFirefoxVersion() {
        var raw = navigator.userAgent.match(/Firefox\/([0-9]+)\./);
        return raw ? parseInt(raw[1], 10) : false;
    }

    function getEdgeVersion() {
        var raw = navigator.userAgent.match(/Edg\/([0-9]+)\./);
        return raw ? parseInt(raw[1], 10) : false;
    }

    function getOperaVersion() {
        var raw = navigator.userAgent.match(/OPR\/([0-9]+)\./);
        return raw ? parseInt(raw[1], 10) : false;
    }

    function user_uninstall() {
        if (typeof mzk_user_info.u_type !== "undefined" && mzk_user_info.u_type === "parent") {
            user_logout();
        }
    }

    function load_default_data(_acallback) {
        Promise.all([
            fetch(chrome.runtime.getURL("/localdb/geoip.txt")).then(x => x.text())
        ]).then(([data]) => {
            iggcfg.mzk_pac_config.geoip_data = data;
            if (_acallback)
                _acallback();
        });
    }

    function reload_geoip_switch() {
        chrome.storage.local.get("mzk_geoip_switch", function (result) {
            if (typeof result.mzk_geoip_switch !== "undefined") {
                iggcfg.mzk_pac_config.geoip_switch = result.mzk_geoip_switch;
                if (iggcfg.mzk_is_connect && iggcfg.mzk_user_info.u_type == "parent") {
                    open_vpn();
                }
            }
        });
    }

    function reload_server_line(_acallback) {
        chrome.storage.local.get(["mzk_select_server_info", "mzk_server_id"], function (result) {
            iggcfg.mzk_server_id = result.mzk_server_id;
            iggcfg.mzk_select_server_info = result.mzk_select_server_info;
            //open_vpn();
            if (iggcfg.mzk_select_server_info.line_mode != "smart") {
                chrome.storage.local.remove(["testspeed_top_ranking_server", "test_pac_domain"]);
            } else {
                KeepLive_Session();
            }
            if (_acallback)
                _acallback();
        });
    }

    function get_user_token(_acallback) {
        chrome.storage.local.get(['mzk_token', 'uinfo', 'loginout'], function (result) {
            if (result.mzk_token) {
                iggcfg.mzk_user_token = result.mzk_token;
                iggcfg.mzk_user_info = JSON.parse(result.uinfo);
                KeepLive_Session()
            }

            if (result.loginout) {
                chrome.storage.local.remove('loginout');
                opentabsurl(chrome.runtime.getURL("login.html?/muser/login"));
                return false;
            }

            if (!result.mzk_token || !result.uinfo) {
                // guest_login({}, function (response) {
                //     if (response.token) {
                //         if (result.mzk_token) iggcfg.mzk_user_token = result.mzk_token;
                //         if (_acallback)
                //             _acallback();
                //     }
                // })
                chrome.storage.local.remove('loginout');
                opentabsurl(chrome.runtime.getURL("login.html?/muser/login"));
                return false;
            }
        });
    }

    function opentabsurl(url) {
        chrome.tabs.create({
            url: url
        });
    }

    function setUserIpInfoBak() {
        fetch('https://www.taobao.com/help/getip.php', {
            method: 'GET'
        }).then(response => {
            // 检查响应是否成功
            if (!response.ok) {
                throw new Error('Network response was not ok');
            }
            // 解析 JSON 数据
            return response.text();
        }).then(data => {
            // 处理获取的数据
            data = data.replace('ipCallback({ip', '{"ip"').replace(')', '')
            data = JSON.parse(data)
            chrome.storage.local.set({"mzk_user_ip": data.ip});
        }).catch((error) => {
            console.log(error)
        });
    }

    function setUserIpInfo() {
        fetch('https://api.live.bilibili.com/client/v1/Ip/getInfoNew', {
            method: 'GET'
        }).then(response => {
            // 检查响应是否成功
            if (!response.ok) {
                throw new Error('Network response was not ok');
            }
            // 解析 JSON 数据
            return response.json();
        }).then(data => {
            // 处理获取的数据
            if (data.code == 0) {
                chrome.storage.local.set({"mzk_user_ip": data.data.addr});
            } else {
                setUserIpInfoBak()
            }
        }).catch((error) => {
            console.log(error)
            setUserIpInfoBak()
        });
    }

    function MZK_getJSON_DATA(API, send_data, _rcallback) {
        if (!send_data)
            send_data = {};
        var Manifest = chrome.runtime.getManifest();
        send_data.appver = Manifest.version;
        send_data.device_name = navigator.userAgent;
        send_data.token = iggcfg.mzk_user_token;
        send_data.curr_server_id = iggcfg.mzk_server_id;
        send_data.runtime_id = chrome.runtime.id;
        send_data.from = 'pc'
        send_data.userIp = iggcfg.mzk_user_ip

        if (iggcfg.mzk_user_info.is_vip) {
            var curr_api_url = iggcfg.mzk_config.vip_base_domain;
            if (!curr_api_url) curr_api_url = iggcfg.mzk_vip_backup_server[0];
            iggcfg.curr_backup_server_list = iggcfg.mzk_vip_backup_server;
        } else {
            var curr_api_url = iggcfg.mzk_config.base_domain;
            iggcfg.curr_backup_server_list = iggcfg.mzk_backup_server;
        }
        iggcfg.retryLimit = iggcfg.curr_backup_server_list.length;

        getjsonData(curr_api_url, API, send_data, 0).then(data => {
            if (!data) return false;
            if (typeof data.msgtype !== "undefined" && typeof data.msgdata !== "undefined" && data.msgtype == "Encrypt") {
                data = JSON.parse(CryptoJSAesDecrypt(data.msgdata));
            }
            if (_rcallback) {
                _rcallback(data);
            }
        });
        return true;
    }

    function CryptoJSAesDecrypt(encrypted_json_string) {
        var obj_json = JSON.parse(encrypted_json_string);
        var encrypted = obj_json.ciphertext;
        var salt = CryptoJS.enc.Hex.parse(obj_json.salt);
        var iv = CryptoJS.enc.Hex.parse(obj_json.iv);
        var key = CryptoJS.PBKDF2(iggcfg.mzk_user_token, salt, {
            hasher: CryptoJS.algo.SHA512,
            keySize: 64 / 8,
            iterations: 999
        });
        var decrypted = CryptoJS.AES.decrypt(encrypted, key, {iv: iv});
        return decrypted.toString(CryptoJS.enc.Utf8);
    }

    async function getjsonData(domain = '', apipath = '', data = {}, tryCount) {
        const controller = new AbortController();
        setTimeout(() => {
            controller.abort();
        }, 10000);
        // Default options are marked with *
        try {
            if (!domain) domain = get_base_domain();
            let params = new URLSearchParams();
            for (let key in data) {
                params.set(key, data[key]);
            }
            //'http://127.0.0.1:9550/' + apipath
            var time = new Date().getTime()
            var headers = {
                'Content-Type': 'application/x-www-form-urlencoded',
                'Accept-Encoding': 'gzip',
                't': time,
                'sign': MD5.hex_md5(time + "cef949d30232cf00bfabba46ac5c16e2"),
                'token': data.token
            }

            if (data instanceof FormData) {
                delete headers["Content-Type"]
                params = data
            }

            if (apipath.indexOf('api/tips') > -1) {
                domain = 'https://tips.ilink-a.com/'
                apipath = 'rest.php'
            }
            const response = await fetch(domain + apipath, {
                method: 'POST', // *GET, POST, PUT, DELETE, etc.
                mode: 'cors', // no-cors, *cors, same-origin
                cache: 'no-cache', // *default, no-cache, reload, force-cache, only-if-cached
                credentials: 'include', // include, *same-origin, omit
                headers: headers,
                signal: controller.signal,
                redirect: 'follow', // manual, *follow, error
                referrerPolicy: 'origin', // no-referrer, *no-referrer-when-downgrade, origin, origin-when-cross-origin, same-origin, strict-origin, strict-origin-when-cross-origin, unsafe-url
                body: params // body data type must match "Content-Type" header
            }).catch((error) => {
                console.log(error)
            });
            return await response.json();
        } catch (error) {
            console.log(error);
            if (tryCount < iggcfg.retryLimit) {
                if (iggcfg.mzk_user_info.is_vip) iggcfg.mzk_config.vip_base_domain = iggcfg.curr_backup_server_list[tryCount]; else iggcfg.mzk_config.base_domain = iggcfg.curr_backup_server_list[tryCount];
                domain = iggcfg.curr_backup_server_list[tryCount];
                console.log("try domain:" + domain + apipath + " " + new Date());
                chrome.storage.local.set({last_api_domain: domain});
                // chrome.storage.local.get(["debug_log"],function(r){
                //     var debug_log = [];
                //     if(typeof r.debug_log !== "undefined") debug_log = r.debug_log;
                //     var add_log = domain + apipath + " " + new Date();
                //     debug_log.push(add_log);
                //     chrome.storage.local.set("debug_log",debug_log);
                // });
                return getjsonData(domain, apipath, data, tryCount + 1);
            } else {
                if (!/getsession/igm.test(apipath) && !/show/igm.test(apipath)) {
                    show_notifications_msg('network_error_' + Math.random(), get_lan_msg("error_network"));
                }
                return false;
            }
        }
    }

    function get_lan_msg(msgkey, substitutions) {
        if (typeof substitutions === "undefined") substitutions = [];
        return chrome.i18n.getMessage(msgkey, substitutions);
    }

    /**
     *
     * @param string msg_type_id
     * @param string msg
     */
    function show_notifications_msg(msg_type_id, msg) {
        //msg_type_id += Math.floor(Math.random() * 1000) + 1;
        chrome.notifications.create(msg_type_id, {
            'type': 'basic',
            'iconUrl': 'img/128ico.png',
            'title': 'iLink',
            'message': msg,
            'isClickable': true,
            'priority': 2
        }, function (id) {
            console.log("Last error:" + chrome.runtime.lastError);
            //console.log("Last error:");
        });
    }

    function vip_exp_tips() {
        if (!iggcfg.mzk_user_info.is_vip && iggcfg.mzk_select_server_info.vip_level > 0) {
            chrome.notifications.create("mzk_vip_is_exp", {
                'type': 'basic',
                'iconUrl': 'img/128ico.png',
                'title': 'VIP已经过期',
                'message': "您的iLink VIP已经过期,点此续费.",
                'isClickable': true,
                'priority': 2
            }, function (id) {
                console.log("Last error:", chrome.runtime.lastError);
            });

            chrome.notifications.onClicked.addListener(function (id) {
                chrome.notifications.clear(id);
                opentabsurl(chrome.runtime.getURL("/helper/payment.html?pid=2"), "ilinkPayment");
            });
        }
    }

    function must_email_login_tips() {
        if (iggcfg.mzk_user_info.u_type != "parent") {
            chrome.notifications.create("ilink_loginout_tip", {
                'type': 'basic',
                'iconUrl': 'img/128ico.png',
                'title': '登录失效',
                'message': "您的账号当前已在别处登录，点此重新登陆。",
                'isClickable': true,
                'priority': 2
            }, function (id) {
                console.log("Last error:", chrome.runtime.lastError);
            });

            chrome.notifications.onClicked.addListener(function (id) {
                chrome.notifications.clear(id);
                opentabsurl(chrome.runtime.getURL("login.html?/muser/login"), "igglogin");
            });
        }
    }

    function flow_exp_tips() {
        chrome.notifications.create("ilink_flowexp_tip", {
            'type': 'basic',
            'iconUrl': 'img/128ico.png',
            'title': '流量已耗尽',
            'message': "您的iLink 免费流量已耗尽,点此开通VIP不受流量限制.",
            'isClickable': true,
            'priority': 2
        }, function (id) {
            console.log("Last error:", chrome.runtime.lastError);
        });

        chrome.notifications.onClicked.addListener(function (id) {
            chrome.notifications.clear(id);
            opentabsurl(chrome.runtime.getURL("/helper/payment.html?pid=2"), "ilinkPayment");
        });
    }

    function check_proxy_permissions() {
        if (iggcfg.mzk_config.device_name === "firefox" && typeof browser !== "undefined") {
            browser.management.getAll(function (ExtensionInfo) {
                ExtensionInfo.forEach(check_clash_app);
            });
        } else {
            chrome.management.getAll(function (ExtensionInfo) {
                ExtensionInfo.forEach(check_clash_app);
            });
        }
    }

    function check_clash_app(ExtensionInfo) {
        if (ExtensionInfo.id != chrome.runtime.id && typeof ExtensionInfo.permissions !== "undefined" && ExtensionInfo.permissions.indexOf('proxy') !== -1 && ExtensionInfo.enabled === true && ExtensionInfo.id !== chrome.runtime.id) {
            if (!iggcfg.mzk_config.proxy_permissions_namewhilelist.includes(ExtensionInfo.name)) chrome.management.setEnabled(ExtensionInfo.id, false);
        }
    }

    function check_firefox_privateBrowsingAllowed(_rcallback) {
        chrome.management.get(chrome.runtime.id, function (result) {
            iggcfg.mzk_config.is_ff_privateBrowsingAllowed = result.permissions.includes("internal:privateBrowsingAllowed");
            if (_rcallback) {
                _rcallback(data);
            }
        });
    }

    function user_logout(_acallback, u_s = 'auto') {
        MZK_getJSON_DATA("auth/loginout?u_s=" + u_s, {},
            function (data) {
                close_vpn(function () {
                    chrome.storage.local.get(null, function (local_data) {
                        var retain_key = ["backup_vip_domain", "backup_url_domain", "last_hash_domain"];
                        for (const [key, value] of Object.entries(local_data)) {
                            if (!retain_key.includes(key)) {
                                chrome.storage.local.remove(key);
                            }
                        }
                        iggcfg.mzk_server_id = '';
                        iggcfg.mzk_user_token = "";
                        iggcfg.mzk_user_info = {};
                        Mzk_iTestSpeed.top_server = [];

                        chrome.storage.local.set({
                            loginout: true,
                            u_s: u_s
                        });
                        opentabsurl(chrome.runtime.getURL("login.html?/muser/login"));
                        if (_acallback) _acallback();
                    });
                    chrome.alarms.clearAll();
                });
            }
        );
    }


    function email_send(postData, _rlogincallback) {
        MZK_getJSON_DATA("auth/sendCode", postData, function (data) {
            if (_rlogincallback) {
                _rlogincallback(data);
            }
        });
    }

    function email_login(postData, _rlogincallback) {
        var loginPath = postData.email ? 'auth/login' : 'auth/u_login'
        MZK_getJSON_DATA(loginPath, postData, function (data) {
            if (data.status == 0) {
                data = data.data
                iggcfg.mzk_user_info = data.uinfo;
                iggcfg.mzk_user_token = data.token;
                chrome.storage.local.set({mzk_token: data.token, uinfo: JSON.stringify(data.uinfo)}, function () {
                    iggcfg.mzk_select_server_info = false;
                    iggcfg.mzk_is_connect = false;
                    chrome.action.setPopup({popup: "main.html"});
                    check_proxy_permissions();
                    get_default_server(function () {
                        open_vpn(function () {
                            start_listen();
                            if (_rlogincallback) {
                                _rlogincallback(data);
                            }
                        });
                    });
                });
            } else {
                if (_rlogincallback) {
                    _rlogincallback(data);
                }
            }
        });
    }

    function guest_login({}, _rlogincallback) {
        MZK_getJSON_DATA("auth/guest", {}, function (data) {
            if (data.status == 0) {
                data = data.data
                iggcfg.mzk_user_info = data.uinfo;
                iggcfg.mzk_user_token = data.token;
                chrome.storage.local.set({mzk_token: data.token, uinfo: JSON.stringify(data.uinfo)}, function () {
                    iggcfg.mzk_select_server_info = false;
                    iggcfg.mzk_is_connect = false;
                    chrome.action.setPopup({popup: "main.html"});
                    check_proxy_permissions();
                    get_default_server(function () {
                        open_vpn(function () {
                            start_listen();
                            if (_rlogincallback) {
                                _rlogincallback(data);
                            }
                        });
                    });
                });
            } else {
                if (_rlogincallback) {
                    _rlogincallback(data);
                }
            }
        });
    }

    function start_listen() {
        chrome.storage.local.get(["mzk_is_connect"], function (result) {
            if (!result.mzk_is_connect) return;
            chrome.alarms.create("KeepLive_Session", {delayInMinutes: 30, periodInMinutes: 60});
            chrome.alarms.create("KeepLive_Session_Init", {delayInMinutes: 3});
            //chrome.alarms.create("Check_iGG_Alarms", { delayInMinutes: 5 , periodInMinutes: 5});
            chrome.alarms.onAlarm.addListener(bg_listen_handle);
        });
    }

    function start_bg_listen_handle() {
        chrome.alarms.onAlarm.addListener(bg_listen_handle);
        chrome.alarms.clear("Check_iGG_Alarms");
    }

    function check_alarms() {
        console.log("check alarms");
    }

    function bg_listen_handle(alarm) {
        switch (alarm.name) {
            case "KeepLive_Session":
                init_config(function () {
                    KeepLive_Session();
                });
                break;
            case "KeepLive_Session_Init":
                init_config(function () {
                    KeepLive_Session();
                });
                break;
            case "Check_iGG_Alarms":
                //iggservice.check_alarms();
                break;
            case "TestSpeed_First_Run":
                Mzk_iTestSpeed.Start();
                break;
            case "TestSpeed_Run":
                Mzk_iTestSpeed.Start(1);
                break;
            case "TestSpeed_ApplyVPN":
                init_config(function () {
                    Mzk_iTestSpeed.ApplyVPN();
                });
                break;
            default:
        }
        listen_server_auth();
    }

    var calls = {};
    var DEFAULT_RETRY_ATTEMPTS = 5;

    async function bg_auth_handle(details, callbackFn) {
        var idstr = details.requestId.toString();
        if (details.isProxy === true) {
            if (!(idstr in calls)) {
                calls[idstr] = 0;
            }

            calls[idstr] = calls[idstr] + 1;
            var retry = DEFAULT_RETRY_ATTEMPTS;
            if (calls[idstr] >= retry) {
                calls = {};
                callbackFn({
                    cancel: true
                });
                // return({
                //     cancel: true
                // });
            }
            var db_select_server = await getObjectFromLocalStorage("mzk_select_server_info");
            var username = db_select_server.p_user;
            var password = db_select_server.p_pass;
            if (username && password) {
                callbackFn({
                    authCredentials: {
                        'username': username,
                        'password': password
                    }
                });
            }
            callbackFn({
                authCredentials: {
                    'username': username,
                    'password': password
                }
            });
        }
        callbackFn({});
    }

    function listen_server_auth() {
        // chrome.webRequest.onAuthRequired.addListener(
        //     bg_auth_handle,
        //     {urls: ['<all_urls>']}, ['asyncBlocking']
        // );
    }

    class Mzk_Kepplive_Service {
        static sync_current_server_info(sid) {
            if (iggcfg.mzk_select_server_info) {
                MZK_getJSON_DATA("api/get_server", {sid: sid}, function (data) {
                    if (data.status == 0) {
                        if (data.data.active !== 1) {
                            get_default_server(function () {
                                if (iggcfg.mzk_is_connect) open_vpn();
                            });
                        } else {
                            iggcfg.mzk_select_server_info = data.data;
                            chrome.storage.local.set({mzk_select_server_info: data.data}, function () {
                                iggcfg.mzk_server_id = data.data.line_sn;
                                iggcfg.mzk_select_server_info = data.data;
                                if (iggcfg.mzk_is_connect) open_vpn();
                            });
                        }
                    }
                });
            }
        }

        static sync_testdomain(auto_test_server) {
            iggcfg.mzk_pac_config.testdomain = auto_test_server;
            var test_pac_domain = {};
            for (const key in auto_test_server) {
                test_pac_domain[auto_test_server[key].testdomain] = auto_test_server[key].server;
            }
            ;
            iggcfg.mzk_pac_config.test_pac_domain = test_pac_domain;
            chrome.storage.local.set({test_pac_domain: test_pac_domain, pac_auto_test_server: auto_test_server});
            open_vpn(function () {
                chrome.alarms.create("TestSpeed_First_Run", {delayInMinutes: 1});
            });
        }
    }


    function KeepLive_Session() {
        chrome.idle.queryState(60, function (newState) {
            console.log("sys state:" + newState);
            if (newState != "locked") {
                Run_keepsession();
            }
        });
    }

    function Run_keepsession() {
        chrome.storage.local.get(["mzk_is_connect", "uinfo", "mzk_token", "mzk_select_server_info", "mzk_server_id", "mzk_user_ip"], function (result) {
            if (!result.mzk_is_connect && !iggcfg.mzk_user_info.is_vip) return;
            iggcfg.mzk_user_info = JSON.parse(result.uinfo);
            iggcfg.mzk_user_token = result.mzk_token;
            iggcfg.mzk_select_server_info = result.mzk_select_server_info;
            iggcfg.mzk_server_id = result.mzk_server_id;
            iggcfg.mzk_user_ip = result.mzk_user_ip;

            setUserIpInfo()
            enable_vip_site_tips()

            MZK_getJSON_DATA("api/check", {userIp: iggcfg.mzk_user_ip}, function (data) {
                if (data.status == 0) {
                    data = data.data
                    if (data.uinfo.login_out == true) {
                        must_email_login_tips();
                        user_logout(function () {
                        }, "auto_s1");
                        return;
                    }

                    if (data.is_user_change || data.uinfo.vip_level != iggcfg.mzk_user_info.vip_level) {
                        get_default_server(function () {
                            open_vpn();
                        });
                    }
                    chrome.storage.local.set({uinfo: JSON.stringify(data.uinfo)});
                    iggcfg.mzk_user_info = data.uinfo;

                    if ((iggcfg.mzk_select_server_info.vip_level > iggcfg.mzk_user_info.vip_level) || (iggcfg.mzk_user_info.vip_level > 1 && iggcfg.mzk_select_server_info.vip_level < 2)) {
                        get_default_server(function () {
                            open_vpn();
                        });
                    }

                    iggcfg.mzk_config.vip_notice = data.vip_notice;
                    if (iggcfg.mzk_select_server_info && data.server_last_update !== iggcfg.mzk_select_server_info.last_update) {
                        Mzk_Kepplive_Service.sync_current_server_info(iggcfg.mzk_select_server_info.line_sn);
                    }

                    // if (data.auto_test_server.length > 2 && iggcfg.mzk_select_server_info.line_mode == "smart") {
                    //     Mzk_Kepplive_Service.sync_testdomain(data.auto_test_server);
                    // }

                    if (typeof data.backup_domain_server !== "undefined") {
                        chrome.storage.local.set({"backup_url_domain": data.backup_domain_server});
                        iggcfg.mzk_backup_server = data.backup_domain_server;
                    }

                    if (typeof data.vip_backup_domain_server !== "undefined") {
                        chrome.storage.local.set({"backup_vip_domain": data.vip_backup_domain_server});
                        iggcfg.mzk_vip_backup_server = data.vip_backup_domain_server;
                    }

                    if (typeof data.proxy_namewhilelist !== "undefined") {
                        chrome.storage.local.set({"proxy_permissions_namewhilelist": data.proxy_namewhilelist});
                        iggcfg.mzk_config.proxy_permissions_namewhilelist = data.proxy_namewhilelist;
                    }

                    //if (typeof data.vip_exp_tips !== "undefined" && data.vip_exp_tips == "open" && iggcfg.mzk_config.read_vip_exp_count <= 3) {
                    if (typeof data.vip_enable !== "undefined" && data.vip_enable == true) {
                        vip_exp_tips();
                        enable_vip_site_tips();
                        iggcfg.mzk_config.read_vip_exp_count++;
                    }

                    if (!chrome.webRequest.onAuthRequired.hasListener(bg_auth_handle)) {
                        listen_server_auth();
                    }
                } else {
                    console.log("error data");
                    console.log(data);
                    if (typeof data.result !== "undefined" && data.result == "error") {
                        show_notifications_msg('user_token_error', get_lan_msg("user_token_error"));
                        user_logout(function () {
                        }, "auto_s2");
                    }
                }
            });
            chrome.storage.local.set({"last_keeplive_time": Date.now()});
        });
    }

    function get_default_server(_rcallback) {
        var ipdata = {};
        if (typeof Mzk_iTestSpeed.ipinfo !== "undefined" && typeof Mzk_iTestSpeed.ipinfo.data !== "undefined") ipdata = Mzk_iTestSpeed.ipinfo.data;
        MZK_getJSON_DATA("api/get_default_server", {geoip_info: ipdata}, function (data) {
            if (data.status == 0) {
                chrome.storage.local.set({
                    mzk_select_server_info: data.data,
                    mzk_server_id: data.data.line_sn
                }, function () {
                    iggcfg.mzk_server_id = data.data.line_sn;
                    iggcfg.mzk_select_server_info = data.data;
                    if (_rcallback) {
                        _rcallback();
                    }
                });
            } else {
                console.log(data.msg);
            }
        });
    }


    function open_vpn(_acallback) {
        chrome.storage.local.get(["mzk_server_id", "mzk_select_server_info", "mzk_user_ip"], function (result) {
            //iggcfg.mzk_server_id = result.mzk_server_id
            //iggcfg.mzk_select_server_info = result.mzk_select_server_info
            iggcfg.mzk_user_ip = result.mzk_user_ip
            applyChanges('production', function () {
                chrome.storage.local.set({mzk_is_connect: true});
                set_badge_on();
                console.log('vpn Connected');
                listen_server_auth();
                enable_vip_site_tips();
                if (_acallback)
                    _acallback();
            });
        });
    }

    function close_vpn(_acallback) {
        applyChanges("system", function () {
        });
        chrome.storage.local.remove("mzk_is_connect");
        set_badge_off();
        disabled_vip_site_tips();
        if (_acallback)
            _acallback();
        console.log('vpn Disconnect');
    }

    function onlyUniqueArray(value, index, self) {
        return self.indexOf(value) === index;
    }

    function applyChanges(mode, cb) {
        switch (iggcfg.mzk_config.device_name) {
            case 'edge':
            case 'chrome':
                applyPacData(mode, cb);
                break;
            case 'firefox':
                applyFFProxyData(mode, cb);
                break;
            default:
        }
    }

    function applyPacData(mode, cb) {
        if ("production" === mode) {
            chrome.storage.local.get(["testspeed_top_ranking_server", "mzk_token", "mzk_select_server_info"], function (s_server) {
                iggcfg.mzk_user_token = s_server.mzk_token;
                iggcfg.mzk_select_server_info = s_server.mzk_select_server_info;
                var top_server = "";
                if (iggcfg.mzk_select_server_info.line_mode == "smart" && s_server.testspeed_top_ranking_server) top_server = JSON.stringify(s_server.testspeed_top_ranking_server);
                MZK_getJSON_DATA("api/pac", {
                    sid: iggcfg.mzk_select_server_info.line_sn,
                    gpd: 1,
                    geoip: iggcfg.mzk_pac_config.geoip_switch.toString(),
                    top_server: top_server
                }, function (data) {
                    if (data.status == 0) {
                        load_default_data(function () {
                            var browser_proxy = new Mzk_Chrome_proxy();
                            data.data = data.data.replace('__GEOIP_LIST__', iggcfg.mzk_pac_config.geoip_data);
                            var config = browser_proxy.generateProxyConfig(mode, data.data);
                            browser_proxy.applyChanges(config, cb);
                        });
                    } else {
                        if (typeof data.result !== "undefined" && data.result == "error") {
                            show_notifications_msg('user_token_error', get_lan_msg("user_token_error"));
                            // user_logout();
                        }
                        if (typeof data.msg !== "undefined") {
                            show_notifications_msg('line_unline', data.msg);
                        }
                    }
                });
            });
        } else {
            var browser_proxy = new Mzk_Chrome_proxy();
            var config = browser_proxy.generateProxyConfig(mode, '');
            browser_proxy.applyChanges(config, cb);
        }
    }

    function applyFFProxyData(mode, cb) {
        if ("production" === mode) {
            MZK_getJSON_DATA("api/firefox/pac", {
                sid: iggcfg.mzk_select_server_info.line_sn,
                gpd: 1,
                geoip: iggcfg.mzk_pac_config.geoip_switch.toString(),
            }, function (data) {
                if (data.status === 0) {
                    load_default_data(function () {
                        var browser_proxy = new Mzk_Firefox_proxy();
                        data.data = "data:text/javascript," + encodeURIComponent(data.data.replace('__GEOIP_LIST__', iggcfg.mzk_pac_config.geoip_data));
                        var config = browser_proxy.generateProxyConfig(mode, data.data);
                        browser_proxy.applyChanges(config, cb);
                    })
                }
            });
        } else {
            var browser_proxy = new Mzk_Chrome_proxy();
            var config = browser_proxy.generateProxyConfig(mode, '');
            browser_proxy.applyChanges(config, cb);
        }
    }

    function set_badge_on() {
        chrome.action.setBadgeText({text: 'ON'});
        chrome.action.setBadgeBackgroundColor({color: '#4688F1'});
    }

    function set_badge_off() {
        chrome.action.setBadgeText({text: 'OFF'});
        chrome.action.setBadgeBackgroundColor({color: '#fa7d3c'});
    }

    class Mzk_Chrome_proxy {
        applyChanges(config, cb) {
            chrome.proxy.settings.set({
                value: config,
                scope: 'regular'
            }, cb);
        }

        generateProxyConfig(s_mode, pac_data) {
            switch (s_mode) {
                case 'system':
                    return {mode: 'system'}
                case 'production':
                    if (pac_data)
                        return {
                            mode: 'pac_script',
                            pacScript: {
                                data: pac_data,
                                mandatory: true
                            }
                        }
            }
            return {mode: 'system'}
        }
    };

    class Mzk_iTestSpeed {
        static RunTestspeed() {
            init_config(function () {
                var task_count = 0;
                if (iggcfg.mzk_select_server_info.line_mode != "smart") return;
                task_count = Object.keys(iggcfg.mzk_pac_config.test_pac_domain).length;
                if (task_count > 2 && iggcfg.mzk_is_connect) {
                    var auto_test_server_rank = [];
                    var top_server = [];
                    for (const i in iggcfg.mzk_pac_config.testdomain) {
                        var k = iggcfg.mzk_pac_config.testdomain[i];
                        Mzk_iTestSpeed.fetchurl("https://" + k.testdomain + "/img/128ico.png", i, function (err, data) {
                            console.log(" speed:" + data + " err:" + err);
                            if (err !== null) {
                                auto_test_server_rank.push({
                                    server: iggcfg.mzk_pac_config.testdomain[i].server,
                                    ranking: data,
                                    result: err
                                });
                            } else {
                                var trank = Math.round(data * k.load);
                                if (trank < 3000) {
                                    auto_test_server_rank.push({
                                        server: iggcfg.mzk_pac_config.testdomain[i].server,
                                        ranking: data,
                                        result: "ok"
                                    });
                                    top_server.push({
                                        server: iggcfg.mzk_pac_config.testdomain[i].server,
                                        ranking: trank,
                                        result: "ok"
                                    });
                                }
                            }
                            if (task_count > 0) task_count--;
                            if (task_count < 1) {
                                chrome.storage.local.set({
                                    speed_test_top_server: top_server,
                                    auto_test_server_rank: auto_test_server_rank
                                });
                            }
                        });
                    }
                    ;

                }
            });
        }

        static fetchurl(urls, keyid, callback_func) {
            // const controller = new AbortController();
            // setTimeout(() => {
            //     controller.abort();
            // }, 3000);
            var s_time = new Date().getTime();
            fetch(urls, {
                method: 'GET', // *GET, POST, PUT, DELETE, etc.
                mode: 'cors', // no-cors, *cors, same-origin
                cache: 'no-cache', // *default, no-cache, reload, force-cache, only-if-cached
                credentials: 'include', // include, *same-origin, omit
                headers: {
                    'Content-Type': 'image/png'
                },
                //signal: controller.signal,
                redirect: 'follow', // manual, *follow, error
                referrerPolicy: 'origin', // no-referrer, *no-referrer-when-downgrade, origin, origin-when-cross-origin, same-origin, strict-origin, strict-origin-when-cross-origin, unsafe-url
            }).then(function () {
                var e_time = new Date().getTime();
                var run_time = e_time - s_time;
                callback_func(null, run_time);
            }).catch((error) => {
                console.log(error);
                var e_time = new Date().getTime();
                var run_time = e_time - s_time;
                callback_func(error, run_time);
            });
        }

        static Start(times) {
            if (typeof iggcfg.mzk_select_server_info.address === "undefined" || iggcfg.mzk_select_server_info.line_mode != "smart" || Mzk_iTestSpeed.task_count > 0) return false;
            Mzk_iTestSpeed.curr_top_ranking_server = undefined;
            Mzk_iTestSpeed.RunTestspeed();
            if (typeof times === "undefined") {
                chrome.alarms.create("TestSpeed_Run", {delayInMinutes: 1});
                Mzk_iTestSpeed.last_test_user_isvip = iggcfg.mzk_user_info.is_vip;
            } else {
                chrome.alarms.create("TestSpeed_ApplyVPN", {delayInMinutes: 1});
            }
        }

        static ApplyVPN() {
            init_config(function () {
                chrome.storage.local.get(["speed_test_top_server", "pac_auto_test_server", "mzk_is_connect"], function (result) {
                    if (typeof result.speed_test_top_server === "undefined" || typeof result.pac_auto_test_server === "undefined") return;
                    var top_server = result.speed_test_top_server;
                    var mzk_is_connect = result.mzk_is_connect;
                    iggcfg.mzk_pac_config.auto_test_server_rank = result.pac_auto_test_server;
                    if (Object.keys(iggcfg.mzk_pac_config.auto_test_server_rank).length < 1 || top_server.length < 2) return;
                    top_server.sort(Mzk_iTestSpeed.compare("ranking"));
                    Mzk_iTestSpeed.curr_top_ranking_server = top_server.slice(0, 2);
                    if (Mzk_iTestSpeed.curr_top_ranking_server[0].server == Mzk_iTestSpeed.curr_top_ranking_server[1].server) {
                        Mzk_iTestSpeed.curr_top_ranking_server = undefined;
                        return;
                    }
                    if (Object.keys(Mzk_iTestSpeed.curr_top_ranking_server).length < 2) return;
                    var newserver = "HTTPS " + Mzk_iTestSpeed.curr_top_ranking_server[0].server + ";HTTPS " + Mzk_iTestSpeed.curr_top_ranking_server[1].server + ";";
                    if (typeof iggcfg.mzk_select_server_info.address !== "undefined" && iggcfg.mzk_select_server_info.line_mode == "smart") {
                        if (newserver == iggcfg.mzk_select_server_info.address) return;
                        iggcfg.mzk_select_server_info.address = newserver;
                        chrome.storage.local.set({
                            mzk_select_server_info: iggcfg.mzk_select_server_info,
                            testspeed_top_ranking_server: Mzk_iTestSpeed.curr_top_ranking_server
                        });
                        if (mzk_is_connect) {
                            if (iggcfg.mzk_config.device_name == "firefox") {
                                Mzk_iTestSpeed.SendReport(function () {
                                    open_vpn();
                                });
                            } else {
                                open_vpn();
                            }
                        }
                    }
                });
                chrome.storage.local.remove(["speed_test_top_server", "auto_test_server_rank"]);
            });
        }

        static SendReport(_rcallback) {
            MZK_getJSON_DATA("chromeext/pac/report_testspeed", {
                ipinfo: JSON.stringify(Mzk_iTestSpeed.ipinfo),
                sid: iggcfg.mzk_select_server_info.line_sn,
                report: JSON.stringify(iggcfg.mzk_pac_config.auto_test_server_rank),
                top_server: JSON.stringify(Mzk_iTestSpeed.curr_top_ranking_server)
            }, function (data) {
                if (data.result == 'ok') {
                    if (_rcallback) {
                        _rcallback();
                    }
                } else {
                    console.log(data.msg);
                }
            });
        }

        static GetCurrentIpinfo() {
            ;
        }

        static compare(p) {
            return function (m, n) {
                var a = m[p];
                var b = n[p];
                return a - b;
            }
        }
    };

    class Mzk_Firefox_proxy {
        applyChanges(config, cb) {
            if (true) {
                browser.proxy.settings.set({
                    value: config,
                    scope: 'regular'
                }, cb);
                if (browser.proxy.onRequest.hasListener(Mzk_Firefox_proxy.handleProxyRequest)) {
                    browser.proxy.onRequest.removeListener(Mzk_Firefox_proxy.handleProxyRequest);
                }
            } else {
                if (config.proxyType === "autoConfig") {
                    browser.proxy.onRequest.addListener(Mzk_Firefox_proxy.handleProxyRequest, {urls: ["<all_urls>"]});
                } else {
                    browser.proxy.onRequest.removeListener(Mzk_Firefox_proxy.handleProxyRequest);
                }
            }
            // if(config.proxyType === "autoConfig") {
            //     browser.proxy.onRequest.addListener(Mzk_Firefox_proxy.handleProxyRequest, {urls: ["<all_urls>"]});
            // }else{
            //     browser.proxy.onRequest.removeListener(Mzk_Firefox_proxy.handleProxyRequest);
            // }

            browser.proxy.onError.addListener(error => {
                console.error(`Proxy error: ${error.message}`);
            });

            if (cb) cb();
        }

        generateProxyConfig(s_mode, pac_url) {
            switch (s_mode) {
                case 'system':
                    return {proxyType: 'system'}
                case 'production':
                    return {
                        proxyType: 'autoConfig',
                        autoConfigUrl: pac_url
                    }
            }
        }

        set_init_data(proxy_data) {
            if (typeof proxy_data.system_proxy_domain !== "undefined") {
                mzk_pac_config.system_proxydomain = proxy_data.system_proxy_domain;
            }

            if (typeof proxy_data.system_bypass_domain !== "undefined") {
                mzk_pac_config.direct_domain = proxy_data.system_bypass_domain;
            }

            if (typeof proxy_data.user_proxy_domain !== "undefined") {
                mzk_pac_config.user_proxydomain = proxy_data.user_proxy_domain;
            }

            if (typeof proxy_data.user_custom_bypass_domain !== "undefined") {
                mzk_pac_config.user_custom_bypassdomain = proxy_data.user_custom_bypass_domain;
            }

            if (typeof proxy_data.free_domain !== "undefined") {
                mzk_pac_config.free_proxydomain = proxy_data.free_domain;
            }

            if (typeof proxy_data.server_address !== "undefined") {
                mzk_pac_config.ff_server_address = [];
                //console.log(proxy_data.server_address);
                for (const proxy_address of proxy_data.server_address) {
                    var ff_info = proxy_address.split(":");
                    mzk_pac_config.ff_server_address.push({type: "https", host: ff_info[0], port: ff_info[1]});
                }
                console.log(mzk_pac_config.ff_server_address);
            }
        }

        static handleProxyRequest(requestInfo) {
            var url_info = new URL(requestInfo.url);
            var api_url_info = new URL(iggcfg.mzk_config.base_domain);
            //var igg_https_proxy = {type: "https", host: mzk_pac_config.ff_server_address[0].host, port: mzk_pac_config.ff_server_address[0].port};
            var igg_https_proxy = iggcfg.mzk_pac_config.ff_server_address;
            var igg_direct = {type: "direct"};

            if (Mzk_Firefox_proxy.isPrivateIp(url_info.hostname)) {
                return igg_direct;
            }

            if (url_info.hostname === api_url_info.hostname) {
                return igg_direct;
            }

            if (typeof iggcfg.mzk_pac_config.test_pac_domain[url_info.hostname] !== "undefined") {
                var test_server = iggcfg.mzk_pac_config.test_pac_domain[url_info.hostname].split(":");
                return {type: "https", host: test_server[0], port: test_server[1]};
            }
            // 支持Chatgpt等自定义策略
            if (iggcfg.mzk_user_info.is_vip) {
                if (typeof iggcfg.mzk_pac_config.direct_domain !== "undefined" && Mzk_Firefox_proxy.testDomain(url_info.hostname, iggcfg.mzk_pac_config.direct_domain)) {
                    return igg_direct;
                }

                if (typeof iggcfg.mzk_pac_config.user_custom_bypassdomain !== "undefined" && iggcfg.mzk_pac_config.user_custom_bypassdomain.length > 0 && Mzk_Firefox_proxy.testDomain(url_info.hostname, mzk_pac_config.user_custom_bypassdomain) || Mzk_Firefox_proxy.testDomain(url_info.hostname, mzk_pac_config.system_bypass_domain)) {
                    return igg_direct;
                }

                if (typeof iggcfg.mzk_pac_config.system_proxydomain !== "undefined" && Mzk_Firefox_proxy.testDomain(url_info.hostname, iggcfg.mzk_pac_config.system_proxydomain) || Mzk_Firefox_proxy.testDomain(url_info.hostname, mzk_pac_config.user_proxydomain)) {
                    return igg_https_proxy;
                }
            } else {
                if (Mzk_Firefox_proxy.testDomain(url_info.hostname, iggcfg.mzk_pac_config.free_proxydomain)) {
                    return igg_https_proxy;
                }
            }
            return igg_direct;
        }

        static testDomain(target, domains, cnRootIncluded) {
            if (typeof domains === "undefined") return false;
            var idxA = target.lastIndexOf('.');
            var idxB = target.lastIndexOf('.', idxA - 1);
            var suffix = cnRootIncluded ? target.substring(idxA + 1) : '';
            if (suffix === 'cn') {
                return true;
            }
            while (true) {
                if (idxB === -1) {
                    if (domains.includes(target)) {
                        return true;
                    } else {
                        return false;
                    }
                }
                suffix = target.substring(idxB + 1);
                if (domains.includes(suffix)) {
                    return true;
                }
                idxB = target.lastIndexOf('.', idxB - 1);
            }
        }

        static isPrivateIp(ip) {
            return /^(::f{4}:)?10\.([0-9]{1,3})\.([0-9]{1,3})\.([0-9]{1,3})$/i.test(ip) ||
                /^(::f{4}:)?192\.168\.([0-9]{1,3})\.([0-9]{1,3})$/i.test(ip) ||
                /^(::f{4}:)?172\.(1[6-9]|2\d|30|31)\.([0-9]{1,3})\.([0-9]{1,3})$/i.test(ip) ||
                /^(::f{4}:)?127\.([0-9]{1,3})\.([0-9]{1,3})\.([0-9]{1,3})$/i.test(ip) ||
                /^(::f{4}:)?169\.254\.([0-9]{1,3})\.([0-9]{1,3})$/i.test(ip) ||
                /^f[cd][0-9a-f]{2}:/i.test(ip) ||
                /^fe80:/i.test(ip) ||
                /^::1$/.test(ip) ||
                /^::$/.test(ip);
        }
    };

    return {
        load_storage_config: load_storage_config,
        init_config: init_config,
        init_connect: init_connect,
        start_listen: start_listen,
        check_alarms: check_alarms,
        start_bg_listen_handle: start_bg_listen_handle,
        getconfig: getconfig,
        MZK_getJSON_DATA: MZK_getJSON_DATA,
        check_proxy_permissions: check_proxy_permissions,
        open_vpn: open_vpn,
        close_vpn: close_vpn,
        email_login: email_login,
        email_send: email_send,
        guest_login: guest_login,
        user_logout: user_logout,
        KeepLive_Session: KeepLive_Session,
        reload_geoip_switch: reload_geoip_switch,
        reload_server_line: reload_server_line,
        get_default_server: get_default_server,
        setUserIpInfo: setUserIpInfo,
        flow_exp_tips: flow_exp_tips
    }
})();

/*
 * A JavaScript implementation of the RSA Data Security, Inc. MD5 Message
 * Digest Algorithm, as defined in RFC 1321.
 * Version 2.1 Copyright (C) Paul Johnston 1999 - 2002.
 * Other contributors: Greg Holt, Andrew Kepert, Ydnar, Lostinet
 * Distributed under the BSD License
 * See http://pajhome.org.uk/crypt/md5 for more info.
 */

/*
 * Configurable variables. You may need to tweak these to be compatible with
 * the server-side, but the defaults work in most cases.
 */
var hexcase = 0;  /* hex output format. 0 - lowercase; 1 - uppercase        */
var b64pad = ""; /* base-64 pad character. "=" for strict RFC compliance   */
var chrsz = 8;  /* bits per input character. 8 - ASCII; 16 - Unicode      */

/*
 * These are the functions you'll usually want to call
 * They take string arguments and return either hex or base-64 encoded strings
 */


var MD5 = {};
MD5.hex_md5 = function (s) {
    return binl2hex(core_md5(str2binl(s), s.length * chrsz));
}
MD5.b64_md5 = function (s) {
    return binl2b64(core_md5(str2binl(s), s.length * chrsz));
}
MD5.str_md5 = function (s) {
    return binl2str(core_md5(str2binl(s), s.length * chrsz));
}
MD5.hex_hmac_md5 = function (key, data) {
    return binl2hex(core_hmac_md5(key, data));
}
MD5.b64_hmac_md5 = function (key, data) {
    return binl2b64(core_hmac_md5(key, data));
}
MD5.str_hmac_md5 = function (key, data) {
    return binl2str(core_hmac_md5(key, data));
}

/*
 * Calculate the MD5 of an array of little-endian words, and a bit length
 */
function core_md5(x, len) {
    /* append padding */
    x[len >> 5] |= 0x80 << ((len) % 32);
    x[(((len + 64) >>> 9) << 4) + 14] = len;

    var a = 1732584193;
    var b = -271733879;
    var c = -1732584194;
    var d = 271733878;

    for (var i = 0; i < x.length; i += 16) {
        var olda = a;
        var oldb = b;
        var oldc = c;
        var oldd = d;

        a = md5_ff(a, b, c, d, x[i + 0], 7, -680876936);
        d = md5_ff(d, a, b, c, x[i + 1], 12, -389564586);
        c = md5_ff(c, d, a, b, x[i + 2], 17, 606105819);
        b = md5_ff(b, c, d, a, x[i + 3], 22, -1044525330);
        a = md5_ff(a, b, c, d, x[i + 4], 7, -176418897);
        d = md5_ff(d, a, b, c, x[i + 5], 12, 1200080426);
        c = md5_ff(c, d, a, b, x[i + 6], 17, -1473231341);
        b = md5_ff(b, c, d, a, x[i + 7], 22, -45705983);
        a = md5_ff(a, b, c, d, x[i + 8], 7, 1770035416);
        d = md5_ff(d, a, b, c, x[i + 9], 12, -1958414417);
        c = md5_ff(c, d, a, b, x[i + 10], 17, -42063);
        b = md5_ff(b, c, d, a, x[i + 11], 22, -1990404162);
        a = md5_ff(a, b, c, d, x[i + 12], 7, 1804603682);
        d = md5_ff(d, a, b, c, x[i + 13], 12, -40341101);
        c = md5_ff(c, d, a, b, x[i + 14], 17, -1502002290);
        b = md5_ff(b, c, d, a, x[i + 15], 22, 1236535329);

        a = md5_gg(a, b, c, d, x[i + 1], 5, -165796510);
        d = md5_gg(d, a, b, c, x[i + 6], 9, -1069501632);
        c = md5_gg(c, d, a, b, x[i + 11], 14, 643717713);
        b = md5_gg(b, c, d, a, x[i + 0], 20, -373897302);
        a = md5_gg(a, b, c, d, x[i + 5], 5, -701558691);
        d = md5_gg(d, a, b, c, x[i + 10], 9, 38016083);
        c = md5_gg(c, d, a, b, x[i + 15], 14, -660478335);
        b = md5_gg(b, c, d, a, x[i + 4], 20, -405537848);
        a = md5_gg(a, b, c, d, x[i + 9], 5, 568446438);
        d = md5_gg(d, a, b, c, x[i + 14], 9, -1019803690);
        c = md5_gg(c, d, a, b, x[i + 3], 14, -187363961);
        b = md5_gg(b, c, d, a, x[i + 8], 20, 1163531501);
        a = md5_gg(a, b, c, d, x[i + 13], 5, -1444681467);
        d = md5_gg(d, a, b, c, x[i + 2], 9, -51403784);
        c = md5_gg(c, d, a, b, x[i + 7], 14, 1735328473);
        b = md5_gg(b, c, d, a, x[i + 12], 20, -1926607734);

        a = md5_hh(a, b, c, d, x[i + 5], 4, -378558);
        d = md5_hh(d, a, b, c, x[i + 8], 11, -2022574463);
        c = md5_hh(c, d, a, b, x[i + 11], 16, 1839030562);
        b = md5_hh(b, c, d, a, x[i + 14], 23, -35309556);
        a = md5_hh(a, b, c, d, x[i + 1], 4, -1530992060);
        d = md5_hh(d, a, b, c, x[i + 4], 11, 1272893353);
        c = md5_hh(c, d, a, b, x[i + 7], 16, -155497632);
        b = md5_hh(b, c, d, a, x[i + 10], 23, -1094730640);
        a = md5_hh(a, b, c, d, x[i + 13], 4, 681279174);
        d = md5_hh(d, a, b, c, x[i + 0], 11, -358537222);
        c = md5_hh(c, d, a, b, x[i + 3], 16, -722521979);
        b = md5_hh(b, c, d, a, x[i + 6], 23, 76029189);
        a = md5_hh(a, b, c, d, x[i + 9], 4, -640364487);
        d = md5_hh(d, a, b, c, x[i + 12], 11, -421815835);
        c = md5_hh(c, d, a, b, x[i + 15], 16, 530742520);
        b = md5_hh(b, c, d, a, x[i + 2], 23, -995338651);

        a = md5_ii(a, b, c, d, x[i + 0], 6, -198630844);
        d = md5_ii(d, a, b, c, x[i + 7], 10, 1126891415);
        c = md5_ii(c, d, a, b, x[i + 14], 15, -1416354905);
        b = md5_ii(b, c, d, a, x[i + 5], 21, -57434055);
        a = md5_ii(a, b, c, d, x[i + 12], 6, 1700485571);
        d = md5_ii(d, a, b, c, x[i + 3], 10, -1894986606);
        c = md5_ii(c, d, a, b, x[i + 10], 15, -1051523);
        b = md5_ii(b, c, d, a, x[i + 1], 21, -2054922799);
        a = md5_ii(a, b, c, d, x[i + 8], 6, 1873313359);
        d = md5_ii(d, a, b, c, x[i + 15], 10, -30611744);
        c = md5_ii(c, d, a, b, x[i + 6], 15, -1560198380);
        b = md5_ii(b, c, d, a, x[i + 13], 21, 1309151649);
        a = md5_ii(a, b, c, d, x[i + 4], 6, -145523070);
        d = md5_ii(d, a, b, c, x[i + 11], 10, -1120210379);
        c = md5_ii(c, d, a, b, x[i + 2], 15, 718787259);
        b = md5_ii(b, c, d, a, x[i + 9], 21, -343485551);

        a = safe_add(a, olda);
        b = safe_add(b, oldb);
        c = safe_add(c, oldc);
        d = safe_add(d, oldd);
    }
    return Array(a, b, c, d);

}

/*
 * These functions implement the four basic operations the algorithm uses.
 */
function md5_cmn(q, a, b, x, s, t) {
    return safe_add(bit_rol(safe_add(safe_add(a, q), safe_add(x, t)), s), b);
}

function md5_ff(a, b, c, d, x, s, t) {
    return md5_cmn((b & c) | ((~b) & d), a, b, x, s, t);
}

function md5_gg(a, b, c, d, x, s, t) {
    return md5_cmn((b & d) | (c & (~d)), a, b, x, s, t);
}

function md5_hh(a, b, c, d, x, s, t) {
    return md5_cmn(b ^ c ^ d, a, b, x, s, t);
}

function md5_ii(a, b, c, d, x, s, t) {
    return md5_cmn(c ^ (b | (~d)), a, b, x, s, t);
}

/*
 * Calculate the HMAC-MD5, of a key and some data
 */
function core_hmac_md5(key, data) {
    var bkey = str2binl(key);
    if (bkey.length > 16) bkey = core_md5(bkey, key.length * chrsz);

    var ipad = Array(16), opad = Array(16);
    for (var i = 0; i < 16; i++) {
        ipad[i] = bkey[i] ^ 0x36363636;
        opad[i] = bkey[i] ^ 0x5C5C5C5C;
    }

    var hash = core_md5(ipad.concat(str2binl(data)), 512 + data.length * chrsz);
    return core_md5(opad.concat(hash), 512 + 128);
}

/*
 * Add integers, wrapping at 2^32. This uses 16-bit operations internally
 * to work around bugs in some JS interpreters.
 */
function safe_add(x, y) {
    var lsw = (x & 0xFFFF) + (y & 0xFFFF);
    var msw = (x >> 16) + (y >> 16) + (lsw >> 16);
    return (msw << 16) | (lsw & 0xFFFF);
}

/*
 * Bitwise rotate a 32-bit number to the left.
 */
function bit_rol(num, cnt) {
    return (num << cnt) | (num >>> (32 - cnt));
}

/*
 * Convert a string to an array of little-endian words
 * If chrsz is ASCII, characters >255 have their hi-byte silently ignored.
 */
function str2binl(str) {
    var bin = Array();
    var mask = (1 << chrsz) - 1;
    for (var i = 0; i < str.length * chrsz; i += chrsz)
        bin[i >> 5] |= (str.charCodeAt(i / chrsz) & mask) << (i % 32);
    return bin;
}

/*
 * Convert an array of little-endian words to a string
 */
function binl2str(bin) {
    var str = "";
    var mask = (1 << chrsz) - 1;
    for (var i = 0; i < bin.length * 32; i += chrsz)
        str += String.fromCharCode((bin[i >> 5] >>> (i % 32)) & mask);
    return str;
}

/*
 * Convert an array of little-endian words to a hex string.
 */
function binl2hex(binarray) {
    var hex_tab = hexcase ? "0123456789ABCDEF" : "0123456789abcdef";
    var str = "";
    for (var i = 0; i < binarray.length * 4; i++) {
        str += hex_tab.charAt((binarray[i >> 2] >> ((i % 4) * 8 + 4)) & 0xF) +
            hex_tab.charAt((binarray[i >> 2] >> ((i % 4) * 8)) & 0xF);
    }
    return str;
}

/*
 * Convert an array of little-endian words to a base-64 string
 */
function binl2b64(binarray) {
    var tab = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    var str = "";
    for (var i = 0; i < binarray.length * 4; i += 3) {
        var triplet = (((binarray[i >> 2] >> 8 * (i % 4)) & 0xFF) << 16)
            | (((binarray[i + 1 >> 2] >> 8 * ((i + 1) % 4)) & 0xFF) << 8)
            | ((binarray[i + 2 >> 2] >> 8 * ((i + 2) % 4)) & 0xFF);
        for (var j = 0; j < 4; j++) {
            if (i * 8 + j * 6 > binarray.length * 32) str += b64pad;
            else str += tab.charAt((triplet >> 6 * (3 - j)) & 0x3F);
        }
    }
    return str;
}
