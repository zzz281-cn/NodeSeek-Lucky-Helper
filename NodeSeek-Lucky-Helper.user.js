// ==UserScript==
// @name         NodeSeek 抽奖与中奖助手
// @namespace    https://github.com/ruoqianfengshao/nodeseek-issue-template
// @version      1.1.0
// @description  独立轻量的 NodeSeek 抽奖工具：发帖页抽奖配置与自动回写帖子 ID、右侧「抽奖 / 中奖」双分区跟踪与实时倒计时、历史回帖自动同步、列表页分类标签左侧「已参与 / 已中奖」徽章、一键公布中奖名单。
// @author       vico (NodeSeek Issue Templates) / Standalone enhanced build
// @match        *://www.nodeseek.com/*
// @exclude      *://www.nodeseek.com/lucky*
// @icon         https://www.google.com/s2/favicons?sz=64&domain=nodeseek.com
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @grant        GM_unregisterMenuCommand
// @grant        GM_addStyle
// @grant        unsafeWindow
// @run-at       document-end
// ==/UserScript==

(function () {
    'use strict';
    // 防止在读取中奖名单的隐藏同源 iframe 内套娃运行
    try { if (window.top !== window.self) return; } catch { return; }
    if (location.pathname === '/lucky') return;
    if (window.__nsxLuckyHelperStandalone__) return;
    window.__nsxLuckyHelperStandalone__ = true;

    // 兼容无 GM_addStyle 的脚本管理器
    const _gmAddStyle = typeof GM_addStyle === 'function'
        ? GM_addStyle
        : (css) => {
            const el = document.createElement('style');
            el.textContent = css;
            (document.head || document.documentElement).appendChild(el);
            return el;
        };

    // 轻量设置存储（独立于 NodeSeek Duo，默认全部开启）
    const STORE_KEY = 'nsx_lucky_helper_cfg_v1';
    const DEFAULTS = {
        'lucky_compose.enabled': true,
        'lucky_track.enabled': true,
        'lucky_list_mark.enabled': true,
    };
    const readCfg = () => {
        try {
            const saved = typeof GM_getValue === 'function' ? GM_getValue(STORE_KEY, null) : JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
            return saved && typeof saved === 'object' ? { ...DEFAULTS, ...saved } : { ...DEFAULTS };
        } catch {
            return { ...DEFAULTS };
        }
    };
    let cfg = readCfg();
    const saveCfg = () => {
        try {
            if (typeof GM_setValue === 'function') GM_setValue(STORE_KEY, cfg);
            else localStorage.setItem(STORE_KEY, JSON.stringify(cfg));
        } catch {}
    };

    const ctx = {
        site: { code: 'ns' },
        uid: '',
        store: {
            get(key, fallback) {
                return Object.prototype.hasOwnProperty.call(cfg, key) ? Boolean(cfg[key]) : fallback;
            },
            set(key, val) {
                cfg[key] = Boolean(val);
                saveCfg();
            },
        },
    };

    // Tampermonkey 菜单开关
    let menuIds = [];
    const registerMenus = () => {
        if (typeof GM_registerMenuCommand !== 'function') return;
        if (typeof GM_unregisterMenuCommand === 'function') {
            menuIds.forEach((id) => { try { GM_unregisterMenuCommand(id); } catch {} });
            menuIds = [];
        }
        const items = [
            ['lucky_compose.enabled', '抽奖配置（发帖页插入模板）'],
            ['lucky_track.enabled', '抽奖跟踪与中奖提醒'],
            ['lucky_list_mark.enabled', '列表页显示「已参与」徽章'],
        ];
        items.forEach(([key, label]) => {
            const on = ctx.store.get(key, true);
            const id = GM_registerMenuCommand(`${on ? '✅' : '⬜'} ${label}`, () => {
                ctx.store.set(key, !on);
                registerMenus();
                try { refreshUi(); } catch {}
            });
            if (id !== undefined) menuIds.push(id);
        });
        const syncId = GM_registerMenuCommand('🔄 立即同步回帖与开奖结果', () => {
            try {
                if (typeof syncRepliedPostsHistory === 'function') void syncRepliedPostsHistory(true);
                if (typeof runLuckyNotifyChecks === 'function') void runLuckyNotifyChecks(true);
            } catch {}
        });
        if (syncId !== undefined) menuIds.push(syncId);
    };

    const GM_addStyleLocal = _gmAddStyle;
            const APP_ID = 'nsit-app';
            const LUCKY_ARMED_KEY = 'nsx_lucky_armed_v1';
            const LUCKY_DONE_KEY = 'nsx_lucky_done_v1';
            const LUCKY_RUNTIME_KEY = '__nsxDuoLucky__';
            const LUCKY_DEFAULT_HOURS = 24;
            const LUCKY_DEFAULT_LINK_TEXT = '点此查看';
            const LUCKY_DEFAULT_HEADING = '# 🎁 抽奖信息';
            const LUCKY_POST_ID_PLACEHOLDER = '__POST_ID__';
            const LUCKY_SUBMIT_WINDOW = 10 * 60 * 1000;
            const LUCKY_REPLY_OPTIONS = [['any', '任意回复'], ['contains', '包含回复'], ['exact', '固定回复']];
            const LUCKY_POSITION_OPTIONS = [['end', '正文末尾'], ['start', '正文开头']];
            const LUCKY_INTERACTION_OPTIONS = [['like', '点赞']];
            const LUCKY_RECORDS_KEY = 'nsx_lucky_records_v1';
            const LUCKY_NOTIFY_RUNTIME_KEY = '__nsxDuoLuckyNotify__';
            const LUCKY_NOTIFY_REVEAL_SLACK = 2000;
            const LUCKY_NOTIFY_RECHECK_MS = 10 * 60 * 1000;
            const LUCKY_JOINED_KEY = 'nsx_lucky_joined_map_v1';
            let joinedCache = null;
            let repliedCache = { key: '', data: null };
            let probeCacheMem = null;
            const LUCKY_REPLIED_PREFIX = 'nsx_lucky_replied_posts_v1_';
            const LUCKY_REPLIED_SYNC_PREFIX = 'nsx_lucky_replied_sync_v1_';
            const LUCKY_PROBE_KEY = 'nsx_lucky_draw_probe_v1';
            const LUCKY_LIST_TITLE_RE = /抽奖|开奖|抽\s*[\d一二两三四五六七八九十百几]|[】\]]\s*抽|^抽/;
            const LUCKY_REPLIED_SYNC_COOLDOWN_MS = 3 * 60 * 1000;
            const LUCKY_PROBE_NEG_TTL_MS = 6 * 60 * 60 * 1000;

            const pageWindow = typeof unsafeWindow === 'undefined' ? window : unsafeWindow;
            const featureEnabled = key => key === 'lucky'
                ? ctx.store.get('lucky_compose.enabled', true)
                : ctx.store.get('lucky_track.enabled', true);
            const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
            function injectStyles(css) { if (css) GM_addStyleLocal(css); }
            let baseCssReady = false;
            function injectBaseStyles() {
                if (baseCssReady) return;
                baseCssReady = true;
                injectStyles("\n:root{\n  --nsxlk-accent:#d9961c;\n  --nsxlk-accent-hover:#b87500;\n  --nsxlk-accent-hover-2:#b97c12;\n  --nsxlk-accent-hover-3:#c98a12;\n  --nsxlk-accent-ink:#875800;\n  --nsxlk-accent-ink-2:#8b5c00;\n  --nsxlk-accent-ink-3:#885700;\n  --nsxlk-accent-ink-4:#a56b00;\n  --nsxlk-accent-ink-5:#8b641e;\n  --nsxlk-accent-line:#f0d49c;\n  --nsxlk-accent-line-2:#f0cf8a;\n  --nsxlk-accent-ring:rgba(217,150,28,.14);\n  --nsxlk-accent-ring-2:rgba(217,150,28,.18);\n  --nsxlk-accent-ring-3:rgba(139,100,30,.18);\n  --nsxlk-accent-soft:#fff8ea;\n  --nsxlk-accent-soft-2:#fff8e9;\n  --nsxlk-badge-red:#f01212;\n  --nsxlk-chip:#edf2f8;\n  --nsxlk-chip-active-ink:#6d4900;\n  --nsxlk-chip-active-soft:#f4c96c;\n  --nsxlk-chip-info-ink:#3f6d9f;\n  --nsxlk-chip-info-soft:#dce8f8;\n  --nsxlk-custom-from:#eaf8ff;\n  --nsxlk-custom-to:#fff4df;\n  --nsxlk-danger:#c04444;\n  --nsxlk-danger-deep:#a04e59;\n  --nsxlk-danger-edge:#e0a5a5;\n  --nsxlk-danger-ink:#b34b4b;\n  --nsxlk-danger-ink-2:#b4515d;\n  --nsxlk-danger-ink-3:#913945;\n  --nsxlk-danger-line-2:#e9c3c7;\n  --nsxlk-danger-line-3:#eec2c2;\n  --nsxlk-danger-soft-2:#fff8f8;\n  --nsxlk-danger-soft-3:#fff0f0;\n  --nsxlk-dim:#62708a;\n  --nsxlk-dim-2:#7b8798;\n  --nsxlk-dim-3:#888;\n  --nsxlk-faint:#8794aa;\n  --nsxlk-fieldline:#b8c5d5;\n  --nsxlk-fold-warn:#7e5c1d;\n  --nsxlk-head-from:#f9fbff;\n  --nsxlk-head-from-2:#f7faff;\n  --nsxlk-hl-veil:rgba(0,0,0,0);\n  --nsxlk-hover:rgba(127,142,164,.16);\n  --nsxlk-hover-bg:#f0f3f8;\n  --nsxlk-info:#3976bc;\n  --nsxlk-info-ink:#316ab7;\n  --nsxlk-info-ink-2:#245892;\n  --nsxlk-info-line-2:#b7cef0;\n  --nsxlk-info-line-3:#6d9bd2;\n  --nsxlk-info-ring:rgba(57,118,188,.14);\n  --nsxlk-info-ring-2:rgba(57,118,188,.12);\n  --nsxlk-info-soft:#f2f7ff;\n  --nsxlk-ink:#27334a;\n  --nsxlk-ink-soft:#506078;\n  --nsxlk-ink-soft-2:#40506a;\n  --nsxlk-ink-soft-3:#52627c;\n  --nsxlk-ink-soft-4:#39485f;\n  --nsxlk-ink-soft-5:#33425a;\n  --nsxlk-ink-soft-6:#394962;\n  --nsxlk-input-line:#c9d2de;\n  --nsxlk-inset:#f4f6fa;\n  --nsxlk-knob-off:#aebacd;\n  --nsxlk-line:#e5eaf1;\n  --nsxlk-line-2:#e5e7eb;\n  --nsxlk-line-soft:#eef2f7;\n  --nsxlk-line-soft-2:#edf1f5;\n  --nsxlk-line-soft-3:#e2e8f0;\n  --nsxlk-line-soft-4:#e3e9f2;\n  --nsxlk-line-strong:#d8e0eb;\n  --nsxlk-line-strong-2:#b9c9df;\n  --nsxlk-muted:#718096;\n  --nsxlk-muted-2:#66758d;\n  --nsxlk-notice-err-bg:#fff6f6;\n  --nsxlk-notice-ok-bg:#f4fbf6;\n  --nsxlk-notice-ok-line:#a9d8b8;\n  --nsxlk-ok:#27834a;\n  --nsxlk-ok-ink:#2c8a4e;\n  --nsxlk-ok-line:#9ad6b1;\n  --nsxlk-ok-soft:#effaf3;\n  --nsxlk-ok-soft-2:rgba(239,250,243,.82);\n  --nsxlk-on-accent:#fff;\n  --nsxlk-on-info:#fff;\n  --nsxlk-overlay-bg:rgba(255,255,255,.82);\n  --nsxlk-pill-bg:rgba(39,51,74,.88);\n  --nsxlk-pill-bg-2:#27334a;\n  --nsxlk-pill-ink:#fff;\n  --nsxlk-preview-bg:#f8fafc;\n  --nsxlk-progress-from:#6fbc82;\n  --nsxlk-progress-to:#239652;\n  --nsxlk-progress-track:#def0e3;\n  --nsxlk-raised:#f6f8fb;\n  --nsxlk-registered-soft:#f5f8fc;\n  --nsxlk-scrim:rgba(20,29,45,.46);\n  --nsxlk-scrim-2:rgba(24,32,48,.42);\n  --nsxlk-scrim-3:rgba(24,32,48,.28);\n  --nsxlk-shadow:rgba(31,44,67,.24);\n  --nsxlk-shadow-2:rgba(0,0,0,.24);\n  --nsxlk-shadow-soft:rgba(31,44,67,.18);\n  --nsxlk-shadow-soft-2:rgba(31,44,67,.16);\n  --nsxlk-shadow-soft-3:rgba(31,44,67,.2);\n  --nsxlk-shadow-soft-4:rgba(31,44,67,.08);\n  --nsxlk-shadow-soft-5:rgba(29,40,65,.06);\n  --nsxlk-shadow-soft-6:rgba(29,40,65,.05);\n  --nsxlk-shadow-soft-7:rgba(29,40,65,.38);\n  --nsxlk-shadow-soft-8:rgba(15,23,38,.28);\n  --nsxlk-shadow-soft-9:rgba(15,23,38,.2);\n  --nsxlk-site-ink:#333;\n  --nsxlk-spinner:#e8eef6;\n  --nsxlk-sunken:#fbfcfe;\n  --nsxlk-surface:#fff;\n  --nsxlk-surface-3:rgba(35,47,67,.76);\n  --nsxlk-switch-knob:#fff;\n  --nsxlk-switch-on:#41a76c;\n  --nsxlk-tag-broker-ink:#187961;\n  --nsxlk-tag-broker-line:#83d1bf;\n  --nsxlk-tag-broker-soft:#f0fbf7;\n  --nsxlk-tag-contact-ink:#c04444;\n  --nsxlk-tag-contact-line:#efb0b0;\n  --nsxlk-tag-contact-soft:#fff1f1;\n  --nsxlk-tag-extras-ink:#ad3c61;\n  --nsxlk-tag-extras-line:#ea9db4;\n  --nsxlk-tag-extras-soft:#fff3f6;\n  --nsxlk-tag-identity-ink:#7452ae;\n  --nsxlk-tag-identity-line:#cbb7ee;\n  --nsxlk-tag-identity-soft:#f8f3ff;\n  --nsxlk-tag-payment-ink:#996009;\n  --nsxlk-tag-payment-line:#e7ba74;\n  --nsxlk-tag-payment-soft:#fff9ec;\n  --nsxlk-tag-push-ink:#b35c20;\n  --nsxlk-tag-push-line:#f2bd91;\n  --nsxlk-tag-push-soft:#fff6ee;\n  --nsxlk-tag-transfer-ink:#316ab7;\n  --nsxlk-tag-transfer-line:#a9c6f5;\n  --nsxlk-tag-transfer-soft:#f2f7ff;\n  --nsxlk-warn:#e7ba74;\n  --nsxlk-warn-ink:#8b6a2b;\n  --nsxlk-warn-soft:#fff3da;\n}\nbody.dark-layout{\n  --nsxlk-accent:#e8ac3c;\n  --nsxlk-accent-hover:#f5c76a;\n  --nsxlk-accent-hover-2:#f5c76a;\n  --nsxlk-accent-hover-3:#f5c76a;\n  --nsxlk-accent-ink:#f0bd5f;\n  --nsxlk-accent-ink-2:#f0bd5f;\n  --nsxlk-accent-ink-3:#f0bd5f;\n  --nsxlk-accent-ink-4:#f0bd5f;\n  --nsxlk-accent-ink-5:#f0bd5f;\n  --nsxlk-accent-line:#7a6431;\n  --nsxlk-accent-line-2:#7a6431;\n  --nsxlk-accent-ring:rgba(232,172,60,.22);\n  --nsxlk-accent-ring-2:rgba(232,172,60,.22);\n  --nsxlk-accent-ring-3:rgba(232,172,60,.22);\n  --nsxlk-accent-soft:#4e422b;\n  --nsxlk-accent-soft-2:#4e422b;\n  --nsxlk-badge-red:#f01212;\n  --nsxlk-chip:#373737;\n  --nsxlk-chip-active-ink:#c5b699;\n  --nsxlk-chip-active-soft:#322c21;\n  --nsxlk-chip-info-ink:#b2c5d9;\n  --nsxlk-chip-info-soft:#2b323a;\n  --nsxlk-custom-from:#2b323a;\n  --nsxlk-custom-to:#3d3529;\n  --nsxlk-danger:#e88b8b;\n  --nsxlk-danger-deep:#d4afb4;\n  --nsxlk-danger-edge:#483e3e;\n  --nsxlk-danger-ink:#ddb1b6;\n  --nsxlk-danger-ink-2:#ddb1b6;\n  --nsxlk-danger-ink-3:#ddb1b6;\n  --nsxlk-danger-line-2:#6b4747;\n  --nsxlk-danger-line-3:#6b4747;\n  --nsxlk-danger-soft-2:#4a3636;\n  --nsxlk-danger-soft-3:#4a3636;\n  --nsxlk-dim:#a8a8b2;\n  --nsxlk-dim-2:#a8a8b2;\n  --nsxlk-dim-3:#a8a8b2;\n  --nsxlk-faint:#8f8f98;\n  --nsxlk-fieldline:#414346;\n  --nsxlk-fold-warn:#e7ba74;\n  --nsxlk-head-from:#2c2c2c;\n  --nsxlk-head-from-2:#2c3138;\n  --nsxlk-hl-veil:rgba(0,0,0,.88);\n  --nsxlk-hover:rgba(255,255,255,.12);\n  --nsxlk-hover-bg:#3a3a3a;\n  --nsxlk-info:#7cb0e8;\n  --nsxlk-info-ink:#8fbfef;\n  --nsxlk-info-ink-2:#8fbfef;\n  --nsxlk-info-line-2:#546a80;\n  --nsxlk-info-line-3:#546a80;\n  --nsxlk-info-ring:rgba(124,176,232,.22);\n  --nsxlk-info-ring-2:rgba(124,176,232,.22);\n  --nsxlk-info-soft:#38424e;\n  --nsxlk-ink:#e8e8e8;\n  --nsxlk-ink-soft:#c9c9c9;\n  --nsxlk-ink-soft-2:#c9c9c9;\n  --nsxlk-ink-soft-3:#c9c9c9;\n  --nsxlk-ink-soft-4:#c9c9c9;\n  --nsxlk-ink-soft-5:#c9c9c9;\n  --nsxlk-ink-soft-6:#c9c9c9;\n  --nsxlk-input-line:#444648;\n  --nsxlk-inset:#2a2a2a;\n  --nsxlk-knob-off:#5a5a5a;\n  --nsxlk-line:#3d3d3d;\n  --nsxlk-line-2:#3d3d3d;\n  --nsxlk-line-soft:#333333;\n  --nsxlk-line-soft-2:#333333;\n  --nsxlk-line-soft-3:#333333;\n  --nsxlk-line-soft-4:#333333;\n  --nsxlk-line-strong:#4d4d4d;\n  --nsxlk-line-strong-2:#4d4d4d;\n  --nsxlk-muted:#a1a1aa;\n  --nsxlk-muted-2:#a1a1aa;\n  --nsxlk-notice-err-bg:#332a2a;\n  --nsxlk-notice-ok-bg:#252e28;\n  --nsxlk-notice-ok-line:#3e4741;\n  --nsxlk-ok:#6fbc82;\n  --nsxlk-ok-ink:#7ccb8f;\n  --nsxlk-ok-line:#3c4640;\n  --nsxlk-ok-soft:#26332b;\n  --nsxlk-ok-soft-2:#26332b;\n  --nsxlk-on-accent:#1f1204;\n  --nsxlk-on-info:#16202c;\n  --nsxlk-overlay-bg:rgba(39,39,39,.86);\n  --nsxlk-pill-bg:#e8e8e8;\n  --nsxlk-pill-bg-2:#e8e8e8;\n  --nsxlk-pill-ink:#272727;\n  --nsxlk-preview-bg:#2a2a2a;\n  --nsxlk-progress-from:#6fbc82;\n  --nsxlk-progress-to:#4ea46a;\n  --nsxlk-progress-track:#2b3a30;\n  --nsxlk-raised:#2f2f2f;\n  --nsxlk-registered-soft:#2a2f36;\n  --nsxlk-scrim:rgba(0,0,0,.58);\n  --nsxlk-scrim-2:rgba(0,0,0,.58);\n  --nsxlk-scrim-3:rgba(0,0,0,.58);\n  --nsxlk-shadow:rgba(0,0,0,.6);\n  --nsxlk-shadow-2:rgba(0,0,0,.6);\n  --nsxlk-shadow-soft:rgba(0,0,0,.45);\n  --nsxlk-shadow-soft-2:rgba(0,0,0,.45);\n  --nsxlk-shadow-soft-3:rgba(0,0,0,.45);\n  --nsxlk-shadow-soft-4:rgba(0,0,0,.45);\n  --nsxlk-shadow-soft-5:rgba(0,0,0,.45);\n  --nsxlk-shadow-soft-6:rgba(0,0,0,.45);\n  --nsxlk-shadow-soft-7:rgba(0,0,0,.45);\n  --nsxlk-shadow-soft-8:rgba(0,0,0,.45);\n  --nsxlk-shadow-soft-9:rgba(0,0,0,.45);\n  --nsxlk-site-ink:#c9c9c9;\n  --nsxlk-spinner:#4a4a4a;\n  --nsxlk-sunken:#232323;\n  --nsxlk-surface:#272727;\n  --nsxlk-surface-3:#2a2a2a;\n  --nsxlk-switch-knob:#fff;\n  --nsxlk-switch-on:#41a76c;\n  --nsxlk-tag-broker-ink:#97c3b8;\n  --nsxlk-tag-broker-line:#295e51;\n  --nsxlk-tag-broker-soft:#253430;\n  --nsxlk-tag-contact-ink:#e3abab;\n  --nsxlk-tag-contact-line:#854141;\n  --nsxlk-tag-contact-soft:#3f2c2c;\n  --nsxlk-tag-extras-ink:#daa7b8;\n  --nsxlk-tag-extras-line:#7b3c51;\n  --nsxlk-tag-extras-soft:#3c2a30;\n  --nsxlk-tag-identity-ink:#c0b1db;\n  --nsxlk-tag-identity-line:#5b497b;\n  --nsxlk-tag-identity-soft:#332e3d;\n  --nsxlk-tag-payment-ink:#d1b790;\n  --nsxlk-tag-payment-line:#705020;\n  --nsxlk-tag-payment-soft:#393022;\n  --nsxlk-tag-push-ink:#ddb69b;\n  --nsxlk-tag-push-line:#7e4e2d;\n  --nsxlk-tag-push-soft:#3d2f26;\n  --nsxlk-tag-transfer-ink:#a2bcdf;\n  --nsxlk-tag-transfer-line:#365680;\n  --nsxlk-tag-transfer-soft:#29323e;\n  --nsxlk-warn:#e7ba74;\n  --nsxlk-warn-ink:#e7ba74;\n  --nsxlk-warn-soft:#4a4029;\n}\n.nsx-lucky-modal{position:fixed;z-index:100000;inset:0;display:none;align-items:center;justify-content:center;padding:24px;background:var(--nsxlk-scrim-2)}\n.nsx-lucky-modal.is-open{display:flex}\n.nsx-lucky-dialog,.nsx-lucky-dialog *{box-sizing:border-box}\n.nsx-lucky-head{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 18px;border-bottom:1px solid var(--nsxlk-line);background:linear-gradient(110deg,var(--nsxlk-head-from),var(--nsxlk-accent-soft))}\n.nsx-lucky-head h3{margin:0;font-size:16px}\n.nsx-lucky-head-copy{display:flex;align-items:baseline;gap:9px;min-width:0}\n.nsx-lucky-head-title{display:flex;align-items:baseline;gap:9px;min-width:0}\nbody.dark-layout .nsx-lucky-dialog input::placeholder{color:var(--nsxlk-muted);opacity:1}\nbody.dark-layout .nsx-lucky-dialog input[type=\"datetime-local\"],body.dark-layout .nsx-lucky-dialog input[type=\"number\"]{color-scheme:dark}\n.nsx-lucky-list-badge{display:inline-flex;align-items:center;padding:0 7px;border-radius:6px;font-size:11px;font-weight:500;line-height:19px;vertical-align:middle;white-space:nowrap;pointer-events:none;border:1px solid transparent;box-sizing:border-box;z-index:2}\n.post-title .nsx-lucky-list-badge{margin-left:6px}\n.post-list-item>.nsx-lucky-list-badge{position:absolute;right:68px;bottom:12px}\n.nsx-lucky-list-badge[data-kind=\"active\"]{background:#e8f3ff;color:#1677ff;border-color:#bae0ff}\n.nsx-lucky-list-badge[data-kind=\"done\"]{background:rgba(127,142,164,.12);color:#7b8798;border-color:rgba(127,142,164,.22)}\n.nsx-lucky-list-badge[data-kind=\"won\"]{background:#fff3d6;color:#a16207;border-color:#fcd34d}\nbody.dark-layout .nsx-lucky-list-badge[data-kind=\"active\"]{background:rgba(22,119,255,.18);color:#69b1ff;border-color:rgba(105,177,255,.35)}\nbody.dark-layout .nsx-lucky-list-badge[data-kind=\"done\"]{background:rgba(255,255,255,.08);color:#a0aec0;border-color:rgba(255,255,255,.12)}\nbody.dark-layout .nsx-lucky-list-badge[data-kind=\"won\"]{background:rgba(250,204,21,.18);color:#fde047;border-color:rgba(250,204,21,.35)}\n");
            }
            function currentPostId() {
                const m = location.pathname.match(/(?:^|\/)post-(\d+)(?:-|$)|(?:^|\/)post\/(\d+)(?:\/|$)/);
                return m?.[1] || m?.[2] || '';
            }
            function currentPostPage() {
                return Number(location.pathname.match(/\/post-\d+-(\d+)(?:\/|$)/)?.[1] || 1);
            }
            function currentNodeSeekUserId() {
                const cid = pageWindow.__config__?.user?.member_id || pageWindow.__config__?.user?.id;
                if (/^\d+$/.test(String(cid || ''))) return String(cid);
                if (ctx.uid) return String(ctx.uid);
                const href = document.querySelector('.Username[href^="/space/"]')?.getAttribute('href') || '';
                return href.match(/^\/space\/(\d+)/)?.[1] || '';
            }
            function waitForElement(getter, timeout = 2200) {
                return new Promise(resolve => {
                    const t0 = Date.now();
                    const timer = setInterval(() => {
                        const el = getter();
                        if (el || Date.now() - t0 >= timeout) { clearInterval(timer); resolve(el || null); }
                    }, 50);
                });
            }

            /* ===== 移植的抽奖核心逻辑（数据存本机 localStorage，中奖名单直接读官方 /lucky 页面） ===== */
  let luckyArmedCache;
  let luckyWritebackRunning = false;
  let luckyStylesReady = false;

  function luckyEditorPage() {
    return Boolean(document.querySelector('#mde-title')) && !currentPostId();
  }

  // 用 localStorage 而不是 sessionStorage：发布后 NodeSeek 可能开新页签展示新帖，
  // sessionStorage 只在同一个浏览上下文里可见，跨页签会丢 armed 配置。
  // LUCKY_ARMED_KEY 自带 submitAt + 10 分钟窗口，语义仍是“单次有效”。
  function luckyReadStorage(key) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  }

  function luckyWriteStorage(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (_) { /* 存储不可用时忽略 */ }
  }

  function luckyRemoveStorage(key) {
    try { localStorage.removeItem(key); } catch (_) { /* 存储不可用时忽略 */ }
  }

  function luckyArmedConfig() {
    if (luckyArmedCache === undefined) luckyArmedCache = luckyReadStorage(LUCKY_ARMED_KEY);
    return luckyArmedCache;
  }

  function saveLuckyArmedConfig(config) {
    luckyArmedCache = config;
    luckyWriteStorage(LUCKY_ARMED_KEY, config);
  }

  function clearLuckyArmedConfig() {
    luckyArmedCache = null;
    luckyRemoveStorage(LUCKY_ARMED_KEY);
  }

  function luckyPad(value) {
    return String(value).padStart(2, '0');
  }

  function luckyTimeText(timestamp) {
    const date = new Date(timestamp);
    return `${date.getFullYear()}-${luckyPad(date.getMonth() + 1)}-${luckyPad(date.getDate())} ${luckyPad(date.getHours())}:${luckyPad(date.getMinutes())}`;
  }

  function luckyTimeInputValue(timestamp) {
    const date = new Date(timestamp);
    const offset = date.getTimezoneOffset() * 60000;
    return new Date(date.getTime() - offset).toISOString().slice(0, 16);
  }

  function luckyTimestampFromInput(value) {
    const timestamp = new Date(String(value || '').trim().replace(' ', 'T')).getTime();
    return Number.isFinite(timestamp) ? timestamp : 0;
  }

  function luckyDefaultTimestamp() {
    const date = new Date(Date.now() + LUCKY_DEFAULT_HOURS * 60 * 60 * 1000);
    date.setSeconds(0, 0);
    return date.getTime();
  }

  function luckyInteger(value, fallback, minimum) {
    const text = String(value ?? '').trim();
    const number = Number(text);
    return text && Number.isFinite(number) ? Math.max(minimum, Math.floor(number)) : fallback;
  }

  function luckyNormalized(source) {
    const config = source && typeof source === 'object' ? source : {};
    const show = config.show && typeof config.show === 'object' ? config.show : {};
    const keyword = String(config.keyword || '').trim();
    const exact = String(config.exact || '').trim();
    const reply = LUCKY_REPLY_OPTIONS.some(([value]) => value === config.reply) ? config.reply : 'any';
    return {
      time: luckyInteger(config.time, luckyDefaultTimestamp(), 1),
      count: luckyInteger(config.count, 1, 1),
      start: luckyInteger(config.start, 1, 0),
      dedupe: config.dedupe !== false,
      reply: (reply === 'contains' && !keyword) || (reply === 'exact' && !exact) ? 'any' : reply,
      keyword,
      exact,
      interactions: Array.isArray(config.interactions) ? config.interactions.filter((value) => LUCKY_INTERACTION_OPTIONS.some(([key]) => key === value)) : [],
      fallback: config.fallback !== false,
      position: config.position === 'start' ? 'start' : 'end',
      heading: typeof config.heading === 'string' ? config.heading.trim() : LUCKY_DEFAULT_HEADING,
      show: { participation: show.participation !== false, time: show.time !== false, count: show.count !== false },
      title: String(config.title || '').trim(),
      insertedText: String(config.insertedText || ''),
      submitAt: Number(config.submitAt) || 0,
      createdAt: Number(config.createdAt) || Date.now(),
      // 回写重试次数：持久化在配置里，刷新页面后继续累计
      writebackAttempts: Number(config.writebackAttempts) || 0,
    };
  }

  function luckyLink(config, postId, origin = 'https://www.nodeseek.com') {
    const timeMs = luckyNormalizeTimestamp(config.time) || Number(config.time) || 0;
    const startFloor = Math.max(1, Number(config.start ?? 1) || 1);
    const countNum = Math.max(1, Number(config.count) || 1);
    const base = String(origin || 'https://www.nodeseek.com').replace(/\/+$/, '');
    const query = [['post', postId], ['time', timeMs], ['count', countNum], ['start', startFloor], ['duplicate', config.dedupe ? 'false' : 'true'], ['mode', 'view']]
      .map(([key, value]) => `${key}=${value}`).join('&');
    return `${base}/lucky?${query}`;
  }

  function luckyReplyText(config) {
    if (config.reply === 'any') return '回复本帖';
    if (config.reply === 'contains') return '回复内容需包含';
    if (config.reply === 'exact') return '回复内容需为';
    return '';
  }

  function luckyInteractionText(config) {
    const parts = [];
    if (config.interactions.includes('like')) parts.push('点赞本帖');
    return parts.join('、');
  }

  function luckyParticipationText(config) {
    // 互动放在回复内容前面
    return [luckyInteractionText(config), luckyReplyText(config)].filter(Boolean).join('，且');
  }

  function luckyQuotedReply(config) {
    if (config.reply === 'contains') return config.keyword;
    if (config.reply === 'exact') return config.exact;
    return '';
  }

  function luckyHasCondition(config) {
    return config.reply !== 'any' || config.interactions.length > 0;
  }

  function luckyBlockMarkdown(config, postId) {
    const lines = [];
    if (config.show.participation) {
      const participation = luckyParticipationText(config);
      if (participation) {
        lines.push(`参与方式：${participation}`);
        const quoted = luckyQuotedReply(config);
        if (quoted) {
          lines.push(`> ${quoted}`);
          // 引用行后面要空一行，否则后面的内容会被当成引用的懒延续
          lines.push('');
        }
      }
      if (config.fallback && luckyHasCondition(config)) lines.push('不满足条件时顺延至下一位');
    }
    if (config.show.time) lines.push(`开奖时间：${luckyTimeText(config.time)}`);
    if (config.show.count) lines.push(`中奖人数：${config.count}`);
    lines.push(`开奖链接：[${LUCKY_DEFAULT_LINK_TEXT}](${luckyLink(config, postId)})`);
    return (config.heading ? [config.heading, ...lines] : lines).join('\n');
  }

  function luckyInsertContent(content, block, position) {
    const base = String(content || '').trimEnd();
    if (!base) return block;
    return position === 'start' ? `${block}\n\n${base}` : `${base}\n\n${block}`;
  }

  function luckyTriggerButton() {
    return document.querySelector('[data-nsx-lucky-trigger]');
  }

  function luckyDialogElement() {
    return document.querySelector('[data-nsx-lucky-modal]');
  }

  function luckySubmitButton() {
    const title = document.querySelector('#mde-title');
    if (!title) return null;
    const scopes = [title.closest('form'), document.querySelector('#editor-body')?.closest('form'), document].filter(Boolean);
    const seen = new Set();
    const buttons = scopes
      .flatMap((scope) => Array.from(scope.querySelectorAll('button.submit.btn, button.submit, .submit.btn, button[type="submit"], button')))
      .filter((button) => {
        if (seen.has(button)) return false;
        seen.add(button);
        return !button.closest(`#${APP_ID}`) && !button.hasAttribute('data-nsx-lucky-trigger') && !button.disabled;
      });
    return buttons.find((button) => /^\s*发布/.test(button.textContent.trim()) && !/草稿/.test(button.textContent))
      || buttons.find((button) => button.matches('button.submit.btn, button.submit, .submit.btn'))
      || buttons.find((button) => button.matches('button[type="submit"]'))
      || null;
  }

  function injectLuckyStyles() {
    if (luckyStylesReady) return;
    luckyStylesReady = true;
    injectBaseStyles();
    injectStyles(luckyStyles());
  }

  function ensureLuckyDialog() {
    let dialog = luckyDialogElement();
    if (!dialog) {
      const holder = document.createElement('div');
      holder.innerHTML = luckyDialogMarkup();
      dialog = holder.firstElementChild;
      document.body.append(...holder.children);
    }
    return dialog;
  }

  function renderLuckyTrigger() {
    const submit = luckyEditorPage() ? luckySubmitButton() : null;
    const trigger = luckyTriggerButton();
    if (!submit || !featureEnabled('lucky')) {
      trigger?.remove();
      return;
    }
    injectLuckyStyles();
    ensureLuckyDialog();
    let button = trigger;
    if (!button) {
      const holder = document.createElement('div');
      holder.innerHTML = luckyTriggerMarkup();
      button = holder.firstElementChild;
    }
    if (button.nextElementSibling !== submit) submit.before(button);
    if (!button._nsxLuckyPlaced) {
      button._nsxLuckyPlaced = true;
      const rect = button.getBoundingClientRect();
      const submitRect = submit.getBoundingClientRect();
      // 发布按钮通常靠 margin-left:auto 贴右边，这段空档会落在两个按钮之间；
      // 把 auto 外边距让给抽奖配置按钮，发布按钮位置不变，抽奖配置紧贴它左边
      if (rect.width && submitRect.width && submitRect.left - rect.right > 48) {
        submit.style.marginLeft = '0';
        button.style.marginLeft = 'auto';
        button.style.marginRight = '8px';
      }
    }
    const label = button.querySelector('[data-nsx-lucky-trigger-label]');
    const stored = luckyArmedConfig();
    const config = stored ? luckyNormalized(stored) : null;
    if (config) {
      const title = document.querySelector('#mde-title')?.value.trim() || '';
      if (title !== config.title) saveLuckyArmedConfig({ ...config, title });
    }
    const armed = Boolean(config);
    const nextTitle = armed ? `${luckyTimeText(config.time)} 开奖 · ${config.count} 份，点击修改本次抽奖` : '设置本次发布的抽奖';
    const nextLabel = armed ? `抽奖配置 ${luckyTimeText(config.time).slice(5)} · ${config.count} 份` : '抽奖配置';
    if (button.getAttribute('data-nsx-lucky-armed') !== (armed ? '' : null)) {
      if (armed) button.setAttribute('data-nsx-lucky-armed', '');
      else button.removeAttribute('data-nsx-lucky-armed');
    }
    if (button.title !== nextTitle) button.title = nextTitle;
    if (label && label.textContent !== nextLabel) label.textContent = nextLabel;
  }

  function luckyDialogStatus(message) {
    const node = luckyDialogElement()?.querySelector('[data-nsx-lucky-status]');
    if (node) node.textContent = message || '';
  }

  function luckyFieldValues() {
    const dialog = luckyDialogElement();
    const field = (selector) => dialog?.querySelector(selector) || null;
    const reply = field('[name="luckyReply"]:checked')?.value || 'any';
    const replyText = field('[data-nsx-lucky-reply-text]')?.value || '';
    return {
      time: luckyTimestampFromInput(field('[data-nsx-lucky-time]')?.value),
      count: field('[name="luckyCount"]')?.value,
      start: field('[name="luckyStart"]')?.value,
      dedupe: Boolean(field('[name="luckyDedupe"]')?.checked),
      reply,
      keyword: reply === 'contains' ? replyText : '',
      exact: reply === 'exact' ? replyText : '',
      interactions: Array.from(dialog?.querySelectorAll('[name="luckyInteraction"]:checked') || []).map((input) => input.value),
      fallback: Boolean(field('[data-nsx-lucky-fallback]')?.checked),
      position: field('[name="luckyPosition"]:checked')?.value || 'end',
      heading: field('[name="luckyHeading"]')?.value ?? LUCKY_DEFAULT_HEADING,
      show: {
        participation: Boolean(field('[data-nsx-lucky-show="participation"]')?.checked),
        time: Boolean(field('[data-nsx-lucky-show="time"]')?.checked),
        count: Boolean(field('[data-nsx-lucky-show="count"]')?.checked),
      },
    };
  }

  // 距开奖时间还有多久，精确到分钟；已过或未填则不显示
  function luckyCountdownText(timestamp) {
    const target = Number(timestamp) || 0;
    if (!target) return '';
    const diff = target - Date.now();
    if (diff <= 0) return '';
    // 向上取整到分钟：还剩几十秒时显示"1 分钟"，不会出现"0 分钟"；
    // 选整点（比如正好一小时后）也不会因几百毫秒误差显示成"59 分钟"
    const minutes = Math.ceil(diff / 60000);
    const days = Math.floor(minutes / 1440);
    const hours = Math.floor((minutes % 1440) / 60);
    const mins = minutes % 60;
    // 为 0 的较大单位不显示，避免"1 天 0 小时"这种啰嗦写法
    if (days > 0) return `还剩 ${days} 天${hours ? ` ${hours} 小时` : ''}`;
    if (hours > 0) return `还剩 ${hours} 小时${mins ? ` ${mins} 分钟` : ''}`;
    return `还剩 ${mins} 分钟`;
  }

  function syncLuckyDialog() {
    const dialog = luckyDialogElement();
    if (!dialog) return;
    const countdown = dialog.querySelector('[data-nsx-lucky-countdown]');
    if (countdown) {
      countdown.textContent = luckyCountdownText(luckyTimestampFromInput(dialog.querySelector('[data-nsx-lucky-time]')?.value));
    }
    const reply = dialog.querySelector('[name="luckyReply"]:checked')?.value || 'any';
    const replyText = dialog.querySelector('[data-nsx-lucky-reply-text]');
    if (replyText) {
      replyText.hidden = reply === 'any';
      replyText.placeholder = reply === 'exact' ? '回复需要填写的内容（完全一致）' : '回复需要包含的文字';
    }
    const interactions = Array.from(dialog.querySelectorAll('[name="luckyInteraction"]:checked')).map((input) => input.value);
    const fallback = dialog.querySelector('[data-nsx-lucky-fallback]');
    if (fallback) fallback.closest('label').hidden = !luckyHasCondition({ reply, interactions });
    const preview = dialog.querySelector('[data-nsx-lucky-preview]');
    if (preview) preview.textContent = luckyBlockMarkdown(luckyNormalized(luckyFieldValues()), LUCKY_POST_ID_PLACEHOLDER);
  }

  function openLuckyDialog() {
    const dialog = ensureLuckyDialog();
    const config = luckyNormalized(luckyArmedConfig());
    const setValue = (selector, value) => {
      const node = dialog.querySelector(selector);
      if (node) node.value = value;
    };
    const setChecked = (selector, checked) => {
      const node = dialog.querySelector(selector);
      if (node) node.checked = checked;
    };
    injectLuckyStyles();
    setValue('[data-nsx-lucky-time]', luckyTimeInputValue(config.time));
    setValue('[name="luckyCount"]', String(config.count));
    setValue('[name="luckyStart"]', String(config.start));
    setValue('[data-nsx-lucky-reply-text]', config.keyword || config.exact);
    setValue('[name="luckyHeading"]', config.heading);
    setChecked('[name="luckyDedupe"]', config.dedupe);
    dialog.querySelectorAll('[name="luckyReply"]').forEach((input) => { input.checked = input.value === config.reply; });
    dialog.querySelectorAll('[name="luckyInteraction"]').forEach((input) => { input.checked = config.interactions.includes(input.value); });
    dialog.querySelectorAll('[name="luckyPosition"]').forEach((input) => { input.checked = input.value === config.position; });
    setChecked('[data-nsx-lucky-fallback]', config.fallback);
    dialog.querySelectorAll('[data-nsx-lucky-show]').forEach((input) => { input.checked = config.show[input.dataset.nsxLuckyShow] !== false; });
    dialog.classList.add('is-open');
    dialog.setAttribute('aria-hidden', 'false');
    luckyTriggerButton()?.setAttribute('aria-expanded', 'true');
    luckyDialogStatus('');
    syncLuckyDialog();
  }

  function closeLuckyDialog() {
    const dialog = luckyDialogElement();
    if (!dialog) return;
    closeLuckyConfirm();
    dialog.classList.remove('is-open');
    dialog.setAttribute('aria-hidden', 'true');
    luckyTriggerButton()?.setAttribute('aria-expanded', 'false');
    luckyDialogStatus('');
  }

  let pendingLuckySave = null;

  function luckyConfirmElement() {
    return document.querySelector('[data-nsx-lucky-confirm]');
  }

  function closeLuckyConfirm() {
    pendingLuckySave = null;
    luckyConfirmElement()?.classList.remove('is-open');
  }

  function saveLuckyFromDialog(mode = 'auto') {
    const values = luckyFieldValues();
    const config = luckyNormalized(values);
    if (!values.time) { luckyDialogStatus('请选择开奖时间。'); return; }
    if (config.time <= Date.now()) { luckyDialogStatus('开奖时间需要晚于当前时间。'); return; }
    if (values.reply === 'contains' && !config.keyword) { luckyDialogStatus('请填写回复需要包含的文字。'); return; }
    if (values.reply === 'exact' && !config.exact) { luckyDialogStatus('请填写回复需要填写的内容。'); return; }
    const previousConfig = luckyArmedConfig();
    const saved = {
      ...config,
      insertedText: String(previousConfig?.insertedText || ''),
      title: document.querySelector('#mde-title')?.value.trim() || '',
      createdAt: Date.now(),
      submitAt: 0,
    };
    if (mode === 'auto' && luckyTemplateNeedsConfirm(saved)) {
      pendingLuckySave = saved;
      luckyConfirmElement()?.classList.add('is-open');
      return;
    }
    if (mode === 'keep') saved.insertedText = '';
    else if (applyLuckyTemplate(saved, mode)) saved.insertedText = luckyTemplateBlock(saved);
    else {
      saveLuckyArmedConfig(saved);
      renderLuckyTrigger();
      luckyDialogStatus('未找到正文编辑器：配置已保存，发布后会写进正文。');
      return;
    }
    closeLuckyConfirm();
    saveLuckyArmedConfig(saved);
    renderLuckyTrigger();
    closeLuckyDialog();
  }

  function luckyNoticeElement() {
    let notice = document.querySelector('[data-nsx-lucky-notice]');
    if (notice) return notice;
    injectLuckyStyles();
    notice = document.createElement('div');
    notice.className = 'nsx-lucky-notice';
    notice.dataset.nsxLuckyNotice = '';
    notice.innerHTML = '<p data-nsx-lucky-notice-text></p><code data-nsx-lucky-notice-link hidden></code><div class="nsx-lucky-notice-actions"><button type="button" data-nsx-lucky-action="copy-link">复制链接</button><button type="button" data-nsx-lucky-action="close-notice">关闭</button></div>';
    document.body.append(notice);
    return notice;
  }

  function showLuckyNotice(message, { link = '', sticky = false, tone = 'info' } = {}) {
    const notice = luckyNoticeElement();
    notice.dataset.nsxLuckyTone = tone;
    notice.querySelector('[data-nsx-lucky-notice-text]').textContent = message;
    const linkNode = notice.querySelector('[data-nsx-lucky-notice-link]');
    linkNode.textContent = link;
    linkNode.hidden = !link;
    notice.querySelector('[data-nsx-lucky-action="copy-link"]').hidden = !link;
    notice.classList.add('is-open');
    clearTimeout(notice._nsxLuckyTimer);
    if (!sticky) notice._nsxLuckyTimer = setTimeout(() => notice.classList.remove('is-open'), 6000);
  }

  function hideLuckyNotice() {
    luckyNoticeElement().classList.remove('is-open');
  }

  function luckyCopyText(text) {
    if (!text) return;
    const fallback = () => {
      try {
        const textarea = document.createElement('textarea');
        textarea.value = text;
        textarea.setAttribute('readonly', '');
        textarea.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
        document.body.append(textarea);
        textarea.select();
        document.execCommand('copy');
        textarea.remove();
      } catch (_) { /* 复制不可用时用户可手动选中链接 */ }
    };
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).catch(fallback);
      return;
    }
    fallback();
  }

  function luckyPostTitle() {
    const element = document.querySelector('.post-title');
    if (element?.textContent?.trim()) return element.textContent.trim();
    return document.title.replace(/\s*[-–]\s*NodeSeek\s*$/i, '').trim();
  }

  function luckyTitleKey(value) {
    return String(value || '').replace(/\s+/g, ' ').trim();
  }

  function luckyFirstFloor() {
    return document.querySelector('.content-item[id="0"]')
      || Array.from(document.querySelectorAll('.content-item')).find((item) => item.querySelector('.floor-link[href="#0"]'))
      || null;
  }

  // 只有正文里确实写着占位符（模板块真的在帖子里）才需要回写，否则照常发布
  function luckyPostHasPlaceholder() {
    const firstFloor = luckyFirstFloor();
    if (!firstFloor) return false;
    return firstFloor.innerHTML.includes(LUCKY_POST_ID_PLACEHOLDER) || firstFloor.textContent.includes(LUCKY_POST_ID_PLACEHOLDER);
  }

  function luckyEditAction() {
    const firstFloor = luckyFirstFloor();
    return Array.from(firstFloor?.querySelectorAll('.comment-menu .menu-item') || []).find((item) => item.textContent.trim() === '编辑') || null;
  }

  // NS 的编辑接口是 POST /api/content/edit-discussion，请求头 csrf-token 由前端自行生成
  // （随机 16 位串，不依赖服务端下发），所以可以直接调接口，不必走
  // 「点编辑按钮 → 等弹窗 → 填表单 → 点提交」那套脆弱的 UI 自动化。
  function luckyRandomToken(length = 16) {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    let token = '';
    for (let index = 0; index < length; index += 1) {
      token += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return token;
  }

  function luckyPostRankFromConfig(postId) {
    const pageWindow = typeof unsafeWindow === 'undefined' ? window : unsafeWindow;
    const postData = pageWindow.__config__?.postData;
    if (!postData) return 0;
    if (postId && String(postData.postId || '') !== String(postId)) return 0;
    const rank = Number(postData.rank);
    return Number.isFinite(rank) ? rank : 0;
  }

  // NS 提交编辑时总会带上 title，这里保持一致：不传空会让接口报错或把标题清掉
  function luckyPostTitleFromConfig(postId) {
    const pageWindow = typeof unsafeWindow === 'undefined' ? window : unsafeWindow;
    const postData = pageWindow.__config__?.postData;
    if (postData && (!postId || String(postData.postId || '') === String(postId))) {
      const fromConfig = String(postData.title || '').trim();
      if (fromConfig) return fromConfig;
    }
    return luckyAnnounceTargetTitle();
  }

  // NS 编辑成功后自己会 location.reload()；走接口改完数据也要刷新，
  // 否则页面还显示旧的标题/正文，用户以为没生效
  function luckyRefreshPostView() {
    try {
      location.reload();
    } catch (_) {
      /* 测试环境不支持导航时忽略 */
    }
  }

  // 直接调编辑接口改标题和正文；成功返回 true
  async function luckyEditPostViaApi({ postId, title = '', content = '' } = {}) {
    const id = Number(postId);
    if (!Number.isInteger(id) || id <= 0) throw new Error('帖子 ID 无效');
    if (!content) throw new Error('正文内容为空');
    const body = {
      content,
      mode: 'edit-discussion',
      postId: id,
      // title 必传：沿用当前标题，避免被清空
      title: title || luckyPostTitleFromConfig(postId),
      rank: luckyPostRankFromConfig(postId),
    };
    const response = await fetch('/api/content/edit-discussion', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        'csrf-token': luckyRandomToken(16),
      },
      body: JSON.stringify(body),
    });
    if (!response.ok) throw new Error(`编辑接口返回 ${response.status}`);
    const payload = await response.json().catch(() => null);
    if (!payload?.success) throw new Error(payload?.message || '编辑接口未返回成功');
    return true;
  }

  // NS 把整个帖子的数据挂在页面全局变量上：__config__.postData.comments[0].markdown
  // 就是 #0 楼正文的 Markdown 源码。直接读它比读编辑弹窗里的编辑器可靠得多：
  // 编辑器是异步灌内容的，读早了会拿到空串。
  function luckyPostMarkdownFromConfig(postId) {
    const pageWindow = typeof unsafeWindow === 'undefined' ? window : unsafeWindow;
    const postData = pageWindow.__config__?.postData;
    if (!postData) return '';
    // 页面 data 可能还是上一篇帖子的（跳转场景），用 postId 校验一下
    if (postId && String(postData.postId || '') !== String(postId)) return '';
    const comments = postData.comments;
    if (!Array.isArray(comments)) return '';
    const first = comments.find((comment) => Number(comment?.floorIndex) === 0) || comments[0];
    return typeof first?.markdown === 'string' ? first.markdown : '';
  }

  function luckyEditorWithin(scopeRoot) {
    const scope = scopeRoot || (document.querySelector('#editor-body') ? document : null);
    if (!scope) return null;
    const container = scope.querySelector('#editor-body') || scope.querySelector('.md-editor') || scope.querySelector('.CodeMirror')?.closest('.md-editor') || scope;
    const codeMirror = container.matches?.('.CodeMirror') ? container : container.querySelector?.('.CodeMirror');
    if (codeMirror?.CodeMirror) return codeMirror;
    if (container.matches?.('textarea')) return container;
    return container.querySelector?.('textarea') || null;
  }

  function luckyTemplateBlock(config) {
    return luckyBlockMarkdown(config, LUCKY_POST_ID_PLACEHOLDER);
  }

  function luckyTemplateLinkLine(config) {
    return `开奖链接：[${LUCKY_DEFAULT_LINK_TEXT}](${luckyLink(config, LUCKY_POST_ID_PLACEHOLDER)})`;
  }

  // 从正文里去掉旧的那块抽奖模板（用于「强制覆盖」）：从带占位符的那行往上吃掉连续的模板行
  function stripLuckyTemplate(content) {
    const lines = String(content || '').split('\n');
    const index = lines.findIndex((line) => line.includes(LUCKY_POST_ID_PLACEHOLDER));
    if (index < 0) return content;
    const templateLine = /^(#{1,6}\s|>\s?|参与方式：|互动：|不满足条件时顺延至下一位|开奖时间：|中奖人数：|开奖链接：)/;
    let start = index;
    while (start > 0) {
      const previous = lines[start - 1];
      if (templateLine.test(previous)) { start -= 1; continue; }
      if (previous.trim() === '' && start - 2 >= 0 && templateLine.test(lines[start - 2])) { start -= 1; continue; }
      break;
    }
    lines.splice(start, index - start + 1);
    return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  }

  // 保存抽奖配置时，把整块模板写进正文；再次保存时替换上一次插入的内容，不重复堆叠
  function applyLuckyTemplate(config, mode = 'auto') {
    const editor = luckyEditorWithin(null);
    if (!editor) return false;
    const current = luckyEditorValue(editor);
    const block = luckyTemplateBlock(config);
    const previous = String(config.insertedText || '');
    let next;
    if (mode === 'overwrite') next = luckyInsertContent(stripLuckyTemplate(current), block, config.position);
    else if (previous && current.includes(previous)) next = current.replace(previous, block);
    else if (current.includes(LUCKY_POST_ID_PLACEHOLDER)) {
      const linkLine = luckyTemplateLinkLine(config);
      next = current.split('\n').map((line) => (line.includes(LUCKY_POST_ID_PLACEHOLDER) ? linkLine : line)).join('\n');
    } else next = luckyInsertContent(current, block, config.position);
    if (next !== current) luckySetEditorValue(editor, next);
    return true;
  }

  // 判断这次保存会不会和正文里已有的模板打架：能整块匹配就直接替换，匹配不上才需要用户确认
  function luckyTemplateNeedsConfirm(config) {
    const editor = luckyEditorWithin(null);
    if (!editor) return false;
    const current = luckyEditorValue(editor);
    const previous = String(config.insertedText || '');
    if (previous && current.includes(previous)) return false;
    return Boolean(previous) || current.includes(LUCKY_POST_ID_PLACEHOLDER);
  }

  // 发帖页把模板写进正文时用：那里是草稿编辑器，没有接口可调，只能直接写编辑器
  function luckyEditorValue(editor) {
    if (editor?.CodeMirror?.getValue) return editor.CodeMirror.getValue();
    return editor?.value || '';
  }

  function luckySetEditorValue(editor, content) {
    if (editor?.CodeMirror?.setValue) {
      editor.CodeMirror.setValue(content);
      return true;
    }
    if (editor?.value === undefined) return false;
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set;
    if (setter) setter.call(editor, content);
    else editor.value = content;
    editor.dispatchEvent(new Event('input', { bubbles: true }));
    editor.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  }

  function luckyWritebackTarget(config) {
    if (document.querySelector('#mde-title')) return false;
    const now = Date.now();
    const armedAt = Number(config.createdAt) || 0;
    const recent = Boolean(config.submitAt) && now - config.submitAt <= LUCKY_SUBMIT_WINDOW;
    const stillFresh = armedAt && now - armedAt <= LUCKY_SUBMIT_WINDOW;
    const stored = luckyTitleKey(config.title);
    if (!stored) return recent || stillFresh;
    return recent || stillFresh || stored === luckyTitleKey(luckyPostTitle());
  }

  // 把模板里的 __POST_ID__ 换成真实 ID，或者把模板块追加/插入正文
  function luckyWritebackContent(config, postId, current) {
    if (current.includes(LUCKY_POST_ID_PLACEHOLDER)) {
      return current.split(LUCKY_POST_ID_PLACEHOLDER).join(postId);
    }
    if (current.includes(`lucky?post=${postId}`)) return current;
    return luckyInsertContent(current, luckyBlockMarkdown(config, postId), config.position);
  }

  // 成功后清配置；失败时保留，刷新页面还能重试（但同一帖最多重试 N 次，避免死循环）
  const LUCKY_WRITEBACK_MAX_ATTEMPTS = 3;

  async function performLuckyWriteback(config, postId) {
    luckyWritebackRunning = true;
    const link = luckyLink(config, postId);
    try {
      // 正文优先取页面全局变量，拿不到再退回 DOM 文本
      const fromConfig = luckyPostMarkdownFromConfig(postId);
      const current = fromConfig || luckyFirstFloor()?.querySelector('.post-content')?.textContent || '';
      if (!current) throw new Error('没有取到正文内容');
      const next = luckyWritebackContent(config, postId, current);
      await luckyEditPostViaApi({ postId, content: next });
      // 只有真的提交成功才清掉一次性配置
      clearLuckyArmedConfig();
      // 记一条自己发起的抽奖，供右侧「抽奖 / 中奖」通知使用
      recordOwnLuckyDraw(config, postId);
      // 数据已落库，刷新页面让正文显示出来
      luckyRefreshPostView();
    } catch (error) {
      console.warn('[NSX-Lucky] 抽奖回写失败', error);
      const attempts = Number(config.writebackAttempts || 0) + 1;
      if (attempts >= LUCKY_WRITEBACK_MAX_ATTEMPTS) {
        // 重试太多次就放弃并清配置，避免每次开页面都弹提示
        clearLuckyArmedConfig();
        showLuckyNotice('抽奖信息没有自动写进帖子，请打开帖子手动补充开奖链接：', { link, sticky: true, tone: 'error' });
      } else {
        // 保留配置并在下次进入帖子时再试一次
        saveLuckyArmedConfig({ ...config, writebackAttempts: attempts });
      }
    } finally {
      luckyWritebackRunning = false;
    }
  }

  function runLuckyWriteback() {
    if (luckyWritebackRunning) return;
    const postId = currentPostId();
    if (!postId) return;
    const stored = luckyArmedConfig();
    if (!stored) return;
    const config = luckyNormalized(stored);
    if (!luckyWritebackTarget(config)) return;
    if (!luckyPostHasPlaceholder()) return;
    performLuckyWriteback(config, postId);
  }

  function showLuckyWritebackResult() {
    if (luckyWritebackRunning) return;
    const record = luckyReadStorage(LUCKY_DONE_KEY);
    if (!record || String(record.postId) !== currentPostId()) return;
    luckyRemoveStorage(LUCKY_DONE_KEY);
  }

  function markLuckySubmitAttempt() {
    const config = luckyArmedConfig();
    if (!config) return;
    saveLuckyArmedConfig({ ...config, submitAt: Date.now() });
  }

  function installLuckyRuntime() {
    const pageWindow = typeof unsafeWindow === 'undefined' ? window : unsafeWindow;
    if (pageWindow[LUCKY_RUNTIME_KEY]) return;
    pageWindow[LUCKY_RUNTIME_KEY] = true;
    if (luckyEditorPage()) {
      // 抽奖配置只对当前这次发帖有效：重新打开或刷新发帖页都从头开始，
      // 除非 10 分钟内刚配置过 / 刚点过发布（可能被校验拦下重载）
      const stored = luckyReadStorage(LUCKY_ARMED_KEY);
      const fresh = Number(stored?.createdAt) && Date.now() - Number(stored.createdAt) <= LUCKY_SUBMIT_WINDOW;
      const submitted = Number(stored?.submitAt) && Date.now() - Number(stored.submitAt) <= LUCKY_SUBMIT_WINDOW;
      if (stored && !fresh && !submitted) luckyRemoveStorage(LUCKY_ARMED_KEY);
    }
    document.addEventListener('click', (event) => {
      const action = event.target.closest('[data-nsx-lucky-action]')?.dataset.nsxLuckyAction || '';
      if (event.target.closest('[data-nsx-lucky-trigger]')) {
        if (luckyDialogElement()?.classList.contains('is-open')) closeLuckyDialog();
        else openLuckyDialog();
        return;
      }
      if (action === 'close') { closeLuckyDialog(); return; }
      if (action === 'save') { saveLuckyFromDialog(); return; }
      if (action === 'confirm-keep') { if (pendingLuckySave) saveLuckyFromDialog('keep'); return; }
      if (action === 'confirm-overwrite') { if (pendingLuckySave) saveLuckyFromDialog('overwrite'); return; }
      if (action === 'confirm-cancel') { closeLuckyConfirm(); return; }
      if (action === 'close-notice') { hideLuckyNotice(); return; }
      if (action === 'copy-link') {
        luckyCopyText(luckyNoticeElement().querySelector('[data-nsx-lucky-notice-link]')?.textContent || '');
        return;
      }
      if (event.target.matches('[data-nsx-lucky-time]') && typeof event.target.showPicker === 'function') {
        try { event.target.showPicker(); } catch (_) { /* 已由浏览器打开或当前环境不允许 */ }
      }
      if (event.target.matches('[data-nsx-lucky-modal]')) closeLuckyDialog();
      if (event.target.matches('[data-nsx-lucky-confirm]')) closeLuckyConfirm();
    });
    document.addEventListener('input', (event) => {
      if (event.target.closest('[data-nsx-lucky-modal]')) syncLuckyDialog();
    });
    document.addEventListener('change', (event) => {
      if (event.target.closest('[data-nsx-lucky-modal]')) syncLuckyDialog();
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && luckyConfirmElement()?.classList.contains('is-open')) { closeLuckyConfirm(); return; }
      if (event.key === 'Escape' && luckyDialogElement()?.classList.contains('is-open')) closeLuckyDialog();
    });
    document.addEventListener('click', (event) => {
      const button = event.target.closest('button, input[type="submit"], a');
      if (!button || button.closest(`#${APP_ID}`) || button.hasAttribute('data-nsx-lucky-trigger')) return;
      if (!document.querySelector('#mde-title')) return;
      if (!/^\s*(发布|发帖|提交)/.test(button.textContent.trim())) return;
      markLuckySubmitAttempt();
    }, true);
    document.addEventListener('submit', (event) => {
      if (!document.querySelector('#mde-title') || !luckyArmedConfig()) return;
      if (event.target.closest?.(`#${APP_ID}`)) return;
      markLuckySubmitAttempt();
    }, true);
    // 回帖参与：按下「发布评论」就记为参与。未中奖的记录对用户不可见，
    // 所以不需要确认回帖是否成功；开奖后比对名单，没中奖直接清掉。
    document.addEventListener('click', (event) => {
      const button = event.target.closest('button, input[type="submit"], a');
      if (!button || button.closest(`#${APP_ID}`)) return;
      // 只认回帖场景：当前是帖子页、且不在发帖页
      if (!currentPostId() || document.querySelector('#mde-title')) return;
      if (!/^\s*(发布评论|回帖|回复)/.test(button.textContent.trim())) return;
      const draw = luckyDrawForReply();
      // 只记「参与别人的抽奖」。在自己发起的帖子里回复不算参与 ——
      // 否则会把 participated 改成 true，这条就从「我发起的抽奖」里消失了。
      if (draw && !luckyIsOwnDraw()) recordParticipation(draw);
    }, true);
  }

  /* 抽奖通知 ---------------------------------------------------------------
   * 只记录本脚本经手发起的抽奖（发布时写入），不回溯历史帖子。
   * - 「抽奖」：徽标 = 已开奖但正文里还没 @ 中奖人的帖子数
   * - 「中奖」：徽标 = 已开奖且我在中奖名单里、还没点开看过的帖子数
   * 中奖名单直接读 NS 自己的开奖页面（同源 iframe），不复刻抽奖算法。
   * ------------------------------------------------------------------------- */

  let luckyNotifyStylesReady = false;
  let luckyNotifyRecordsCache;
  let luckyNotifyChecking = false;

  // lucky 页也匹配本脚本，读名单用的隐藏 iframe 会让脚本在里层再跑一遍。
  // 不加这道判断，就会不断套娃创建 iframe。
  function luckyNotifyTopFrame() {
    try {
      return window.top === window.self;
    } catch (_) {
      return false;
    }
  }

  function luckyNotifyReadStorage() {
    try {
      const parsed = JSON.parse(localStorage.getItem(LUCKY_RECORDS_KEY) || '{}');
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch (_) {
      return {};
    }
  }

  // 内存缓存 + 跨标签页 storage 事件失效，避免 MutationObserver 频繁 JSON.parse
  function luckyNotifyRecords() {
    if (luckyNotifyRecordsCache) return luckyNotifyRecordsCache;
    luckyNotifyRecordsCache = luckyNotifyReadStorage();
    return luckyNotifyRecordsCache;
  }

  function luckyNotifyWriteRecords(records) {
    luckyNotifyRecordsCache = records;
    try { localStorage.setItem(LUCKY_RECORDS_KEY, JSON.stringify(records)); } catch (_) { /* 存储不可用时忽略 */ }
  }

  // 共享 in-flight 帖子首楼 HTML 请求池，避免探测 / 回填标题 / 核对公布状态重复请求同一帖子
  const postHtmlInflight = new Map();
  function fetchPostHtmlShared(postId) {
    const id = String(postId || '').trim();
    if (!/^\d+$/.test(id)) return Promise.resolve(null);
    const pending = postHtmlInflight.get(id);
    if (pending) return pending;
    const req = fetch(`/post-${id}-1`, { credentials: 'same-origin' })
      .then((res) => (res.ok ? res.text() : null))
      .catch(() => null)
      .finally(() => { postHtmlInflight.delete(id); });
    postHtmlInflight.set(id, req);
    return req;
  }

  // 「我发起的抽奖」统一写入：抽奖配置发布后、以及进帖子从开奖链接解析到，
  // 两条来源都走这里，保证参数与状态字段的语义完全一致。
  // 参数没变 → 保留已拉到的名单和已读状态；参数变了 → 整组作废重来。
  function upsertOwnDraw(draw) {
    if (!draw || !/^\d+$/.test(String(draw.postId))) return false;
    const id = String(draw.postId);
    const records = { ...luckyNotifyRecords() };
    const previous = records[id];
    const next = {
      postId: id,
      // 归一化放在汇合点：无论来自抽奖配置还是链接解析，存进记录的都是毫秒
      time: luckyNormalizeTimestamp(draw.time),
      count: Number(draw.count) || 1,
      start: Number(draw.start) || 1,
      dedupe: draw.dedupe !== false,
    };
    const sameParams = Boolean(previous)
      && previous.time === next.time && previous.count === next.count
      && previous.start === next.start && previous.dedupe === next.dedupe;
    if (sameParams) return false;
    records[id] = {
      ...next,
      // 参与别人的抽奖不会被这里覆盖：那是另一条来源，participated 语义不同
      participated: previous?.participated === true,
      winners: null,
      checkedAt: 0,
      wonAt: 0,
      wonSeen: 0,
      announced: 0,
    };
    luckyNotifyWriteRecords(records);
    renderLuckyNotifyEntries();
    return true;
  }

  // 抽奖配置发布成功后调用
  function recordOwnLuckyDraw(config, postId) {
    const id = String(postId || '').trim();
    if (!/^\d+$/.test(id)) return;
    upsertOwnDraw({ postId: id, ...luckyNormalized(config) });
  }

  function luckyNotifyList() {
    return Object.values(luckyNotifyRecords())
      .filter((item) => item && /^\d+$/.test(String(item.postId)))
      .sort((left, right) => Number(right.time || 0) - Number(left.time || 0));
  }

  function luckyNotifyRevealed(item) {
    return Number(item?.time || 0) > 0 && Date.now() >= Number(item.time) + LUCKY_NOTIFY_REVEAL_SLACK;
  }

  function luckyNotifyWinners(item) {
    return Array.isArray(item?.winners) ? item.winners.filter((winner) => winner && winner.id) : null;
  }

  function luckyNotifyLuckyUrl(item, origin = 'https://www.nodeseek.com') {
    return luckyLink({ time: item.time, count: item.count, start: item.start, dedupe: item.dedupe }, item.postId, origin);
  }

  // 从一段 markdown 里解析开奖链接
  // 开奖时间统一成毫秒。NS 官方链接用 13 位毫秒，但手动贴的链接常见 10 位秒级，
  // 直接当毫秒用会让「还没开奖」被判断成「已开奖」。
  function luckyNormalizeTimestamp(value) {
    const num = Number(value);
    if (!Number.isFinite(num) || num <= 0) return 0;
    // 10 位（秒）→ 毫秒；13 位及以上原样返回
    return num < 1e11 ? Math.round(num * 1000) : Math.round(num);
  }

  function luckyParseLinkFromText(text) {
    const match = String(text || '').match(/https?:\/\/[^\s)]*\/lucky\?[^\s)]*/)
      || String(text || '').match(/\/lucky\?[^\s)]*/);
    if (!match) return null;
    let url = null;
    try { url = new URL(match[0], location.origin); } catch (_) { return null; }
    if (!url.searchParams.get('post')) return null;
    const num = (key, fallback) => {
      const raw = url.searchParams.get(key);
      if (raw === null || raw === '') return fallback;
      const value = Number(raw);
      return Number.isFinite(value) ? value : fallback;
    };
    return {
      postId: String(num('post', 0)),
      time: luckyNormalizeTimestamp(url.searchParams.get('time')),
      count: Math.max(1, Math.floor(num('count', 1))),
      start: Math.max(1, Math.floor(num('start', 1))),
      dedupe: url.searchParams.get('duplicate') !== 'true',
    };
  }

  // 判断当前帖子是不是抽奖贴，并取到开奖参数。
  // ① 优先从 __config__.postData 找楼层 0 的 markdown 解析（进非第一页时没有 0 楼）
  // ② 没有 0 楼时，用帖子 ID 拼开奖地址补拉第 1 页解析
  // 关键：postData.postId 在任何分页都可用，所以"是不是抽奖贴"总能判断
  function luckyCurrentDraw() {
    const postId = currentPostId();
    if (!postId) return null;
    const pageWindow = typeof unsafeWindow === 'undefined' ? window : unsafeWindow;
    const postData = pageWindow.__config__?.postData;
    const samePost = postData && String(postData.postId || '') === String(postId);
    // ① 当前页有 0 楼数据：直接解析
    if (samePost && Array.isArray(postData.comments)) {
      const floor0 = postData.comments.find((item) => Number(item?.floorIndex) === 0);
      const parsed = floor0 ? luckyParseLinkFromText(floor0.markdown) : null;
      if (parsed && parsed.postId === String(postId)) return parsed;
    }
    // ①b 退而用 DOM 里的 0 楼（兼容超链接和纯文本开奖地址）
    const domFloor = luckyFirstFloor();
    if (domFloor) {
      const href = domFloor.querySelector('a[href*="/lucky?"]')?.getAttribute('href') || '';
      const parsed = luckyParseLinkFromText(href) || luckyParseLinkFromText(domFloor.textContent || '');
      if (parsed && parsed.postId === String(postId)) return parsed;
    }
    // ② 非第一页：拿不到 0 楼，交给上层补拉
    return null;
  }

  // 非第一页时的兜底：补拉第 1 页，解析出完整开奖参数（含楼主 uid 供列表页探测排重）
  async function luckyFetchDrawFromPostPage(postId, withMeta = false) {
    try {
      const html = await fetchPostHtmlShared(postId);
      if (!html) return withMeta ? { ok: false, draw: null, opUid: '' } : null;
      const doc = new DOMParser().parseFromString(html, 'text/html');
      const floor0Item = doc.querySelector('.content-item[id="0"]');
      const floor0 = floor0Item?.querySelector('.post-content') || floor0Item;
      if (!floor0) return withMeta ? { ok: true, draw: null, opUid: '' } : null;
      const opHref = floor0Item?.querySelector('a.author-name[href^="/space/"], a[href^="/space/"]')?.getAttribute('href') || '';
      const opUid = opHref.match(/\/space\/(\d+)/)?.[1] || '';
      const rawTitle = doc.querySelector('.post-title h1 a, .post-title h1')?.textContent?.trim()
        || (doc.title || '').replace(/\s*[-|]\s*NodeSeek\s*$/i, '').trim();
      // 从 a[href] 读：直接读 innerHTML 会拿到 HTML 实体（&amp;）和尾随标签；若为纯文本再兜底扫 textContent
      const href = floor0.querySelector('a[href*="/lucky?"]')?.getAttribute('href') || '';
      const parsed = luckyParseLinkFromText(href) || luckyParseLinkFromText(floor0.textContent || '');
      const draw = parsed && parsed.postId === String(postId) ? (rawTitle ? { ...parsed, title: rawTitle } : parsed) : null;
      return withMeta ? { ok: true, draw, opUid, title: rawTitle } : draw;
    } catch (_) {
      return withMeta ? { ok: false, draw: null, opUid: '' } : null;
    }
  }

  // 非第一页时本页没有 0 楼，补拉第 1 页解析开奖参数，并缓存结果。
  // 不这样做的话，在 2 页以后回复别人就记不到参与。
  let luckyDrawCache = { postId: '', draw: null, resolved: false };

  // 判断当前帖是不是「我发起的抽奖」：我是楼主 + 帖子里有有效开奖链接。
  // 不看是否走过抽奖配置 —— 手动发起、后来补开奖链接的同样要跟踪。
  function luckyIsOwnDraw() {
    const pageWindow = typeof unsafeWindow === 'undefined' ? window : unsafeWindow;
    const postData = pageWindow.__config__?.postData;
    if (!postData) return false;
    const ownId = String(currentNodeSeekUserId() || '');
    if (!ownId) return false;
    const opUid = String(postData.op?.uid || '');
    if (!opUid) return false;
    return opUid === ownId;
  }

  async function resolveCurrentDraw() {
    const postId = currentPostId();
    if (!postId) return null;
    if (luckyDrawCache.postId !== postId) luckyDrawCache = { postId, draw: null, resolved: false };
    let draw = luckyCurrentDraw();
    if (!draw && !luckyDrawCache.resolved) {
      luckyDrawCache.resolved = true;
      draw = await luckyFetchDrawFromPostPage(postId);
      luckyDrawCache.draw = draw || null;
    }
    draw = draw || (luckyDrawCache.postId === postId ? luckyDrawCache.draw : null);
    // 我发起的抽奖：补一条跟踪记录（开奖检查、公布按钮都依赖它）
    if (draw && luckyIsOwnDraw()) trackOwnDrawFromPage(draw);
    return draw;
  }

  // 进帖子解析到开奖链接时补记「我发起的抽奖」；参数一致时不重复写
  function trackOwnDrawFromPage(draw) {
    upsertOwnDraw(draw);
  }

  // 点击回复时用：本页解析得到就直接用，否则用已解析好的缓存
  function luckyDrawForReply() {
    const postId = currentPostId();
    if (!postId) return null;
    const direct = luckyCurrentDraw();
    if (direct) return direct;
    return luckyDrawCache.postId === postId ? luckyDrawCache.draw : null;
  }

  // 点击「发布评论」就记为参与，不再确认回帖是否真的成功：
  // 未中奖的参与记录对用户完全不可见（「中奖」弹窗只列名单含我的，「抽奖」徽标只算我发起的），
  // 所以"记错"没有任何用户可见的代价；开奖后比对名单，没中奖直接清掉。
  function recordParticipation(draw) {
    if (!draw || !/^\d+$/.test(String(draw.postId))) return;
    if (Number(draw.time) <= Date.now()) return;
    const records = { ...luckyNotifyRecords() };
    const previous = records[draw.postId] || {};
    // 已有记录就不动，避免重复点击把已拉到的名单清掉
    if (previous.participated) return;
    // 兜底：这条已经标记为「我发起的抽奖」，不能改写成参与（会从弹窗里消失）
    if (previous.postId && previous.participated === false) return;
    const ownTitle = currentPostTitle();
    const withTitle = ownTitle && !draw.title ? { ...draw, title: ownTitle } : draw;
    records[draw.postId] = {
      ...previous,
      ...withTitle,
      title: withTitle.title || previous.title || '',
      winners: previous.winners ?? null,
      checkedAt: Number(previous.checkedAt) || 0,
      wonAt: Number(previous.wonAt) || 0,
      wonSeen: Number(previous.wonSeen) || 0,
      announced: Number(previous.announced) || 0,
      participated: true,
      participatedAt: Date.now(),
    };
    luckyNotifyWriteRecords(records);
    rememberJoined({ ...withTitle, won: false });
    renderLuckyNotifyEntries();
  }

  // 徽标：已开奖、有人中奖，但正文里还没 @ 全部中奖人
  function luckyNotifyPendingAnnounceCount(source = luckyNotifyRecords()) {
    return Object.values(source)
      .filter((item) => item && /^\d+$/.test(String(item.postId)) && !item.participated)
      .filter((item) => {
      if (!luckyNotifyRevealed(item)) return false;
      const winners = luckyNotifyWinners(item);
      if (!winners || !winners.length) return false;
      return Number(item.announced) !== winners.length;
    }).length;
  }

  // 徽标：已开奖、我在名单里，且还没点开看过
  function luckyNotifyWonUnreadCount(source = luckyNotifyRecords()) {
    const ownId = String(currentNodeSeekUserId() || '');
    if (!ownId) return 0;
    return Object.values(source)
      .filter((item) => item && /^\d+$/.test(String(item.postId)))
      .filter((item) => {
      if (!luckyNotifyRevealed(item)) return false;
      if (Number(item.wonSeen)) return false;
      const winners = luckyNotifyWinners(item);
      return Boolean(winners) && winners.some((winner) => String(winner.id) === ownId);
    }).length;
  }

  function luckyNotifyPanel() {
    return document.querySelector('.user-card .user-stat');
  }

  function ensureLuckyNotifyStyles() {
    if (luckyNotifyStylesReady) return;
    luckyNotifyStylesReady = true;
    injectBaseStyles();
    // 通知面板出现在列表页/帖子页，而这些页面不会渲染发帖页的抽奖弹窗，
    // 所以要自己带上弹窗外壳样式（.nsx-lucky-modal/.nsx-lucky-dialog 等）
    injectStyles(`
      /* 站点的 .stat-block / .iconpark-icon / .notify-count 规则都带 data-v 作用域，
         注入的节点匹配不到，所以这里自带一份等价样式。
         行距也要照抄，否则我们的两行会比原生条目挤在一起。 */
      [data-nsx-lucky-notify]{font-size:14px}
      /* 站点的链接色规则也带 data-v 作用域（.user-stat a[data-v-...]{color:#333}），
         我们的锚点匹配不到，会掉到全局的 #555，数字看着就比原生浅 */
      [data-nsx-lucky-notify] a{color:var(--nsxlk-site-ink)}
      [data-nsx-lucky-notify] a:hover{color:var(--nsxlk-dim-3)}
      [data-nsx-lucky-notify] .iconpark-icon{width:14px;height:14px;margin-right:3.8px;vertical-align:middle}
      /* 和站点一致：只有有数字时才画成红色胶囊，0 就是普通文字。
         站点规则里没有 line-height，这里也不能加，否则数字基线会偏。 */
      .nsx-lucky-notify-dot.is-hot{display:inline;padding:0 6px;border-radius:6px;font-size:12.6px;vertical-align:middle;background-color:var(--nsxlk-badge-red);color:#fff}
      .nsx-lucky-dialog{display:flex;flex-direction:column;width:min(560px,100%);min-width:0;max-width:100%;max-height:min(560px,86vh);overflow:hidden;border-radius:12px;background:var(--nsxlk-surface);color:var(--nsxlk-ink);font:14px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;box-shadow:0 20px 48px var(--nsxlk-shadow-soft-8);animation:nsxLuckyPop .16s ease-out}
      @keyframes nsxLuckyPop{from{opacity:0;transform:translateY(6px) scale(.985)}to{opacity:1;transform:translateY(0) scale(1)}}
      .nsx-lucky-head-actions{display:inline-flex;align-items:center;gap:6px;flex:none}
      .nsx-lucky-notify-refresh{display:inline-flex;align-items:center;gap:4px;height:28px;margin:0;padding:0 9px;border:1px solid var(--nsxlk-line-strong);border-radius:7px;background:var(--nsxlk-surface);color:var(--nsxlk-ink-soft-2);font:inherit;font-size:12px;cursor:pointer;white-space:nowrap}
      .nsx-lucky-notify-refresh:hover{border-color:var(--nsxlk-accent);color:var(--nsxlk-accent-ink-2)}
      .nsx-lucky-notify-refresh:disabled{cursor:wait;opacity:.7}
      .nsx-lucky-notify-refresh svg{width:13px;height:13px;flex:none}
      .nsx-lucky-notify-refresh.is-loading svg{animation:nsxLuckySpin .8s linear infinite}
      @keyframes nsxLuckySpin{to{transform:rotate(360deg)}}
      .nsx-lucky-close{display:inline-flex;flex:none;align-items:center;justify-content:center;width:28px;height:28px;margin:0;padding:0;border:1px solid transparent;border-radius:7px;background:transparent;color:var(--nsxlk-dim-2);cursor:pointer}
      .nsx-lucky-close:hover{border-color:var(--nsxlk-line-strong);background:var(--nsxlk-surface);color:var(--nsxlk-ink-soft-2)}
      .nsx-lucky-notify-body{flex:1 1 auto;min-height:0;overflow-y:auto;overscroll-behavior:contain;scroll-padding-top:38px;padding:0}
      .nsx-lucky-notify-empty{padding:26px 18px;color:var(--nsxlk-muted);font-size:13px;text-align:center}
      .nsx-lucky-notify-item{display:flex;align-items:flex-start;gap:10px;padding:11px 18px;border-bottom:1px solid var(--nsxlk-line-soft);transition:background-color .12s}
      .nsx-lucky-notify-item:hover{background:var(--nsxlk-raised)}
      .nsx-lucky-notify-item:last-child{border-bottom:0}
      .nsx-lucky-notify-main{display:grid;gap:3px;min-width:0;flex:1 1 auto}
      .nsx-lucky-notify-title{display:flex;align-items:center;gap:8px;color:var(--nsxlk-ink);font-size:13px;font-weight:600;line-height:1.5;word-break:break-word}
      .nsx-lucky-notify-title a{min-width:0}
      .nsx-lucky-notify-title a,.nsx-lucky-notify-meta a,.nsx-lucky-notify-winners a{color:var(--nsxlk-info)}
      .nsx-lucky-notify-title a:hover,.nsx-lucky-notify-meta a:hover{text-decoration:underline}
      .nsx-lucky-notify-meta{color:var(--nsxlk-muted);font-size:12px;line-height:1.6}
      .nsx-lucky-notify-countdown{color:var(--nsxlk-accent-ink-5);font-weight:500}
      .nsx-lucky-notify-tag{flex:none;padding:1px 6px;border:1px solid transparent;border-radius:4px;font-size:12px;line-height:18px;white-space:nowrap}
      .nsx-lucky-notify-tag[data-tone="wait"]{border-color:var(--nsxlk-accent-line);background:var(--nsxlk-accent-soft-2);color:var(--nsxlk-accent-ink-5)}
      .nsx-lucky-notify-tag[data-tone="done"]{border-color:var(--nsxlk-ok-line);background:var(--nsxlk-ok-soft);color:var(--nsxlk-ok)}
      .nsx-lucky-notify-tag[data-tone="won"]{border-color:#fcd34d;background:#fff3d6;color:#a16207}
      body.dark-layout .nsx-lucky-notify-tag[data-tone="won"]{border-color:rgba(250,204,21,.35);background:rgba(250,204,21,.18);color:#fde047}
      .nsx-lucky-notify-tag[data-tone="muted"]{border-color:rgba(127,142,164,.24);background:rgba(127,142,164,.1);color:var(--nsxlk-muted)}
      .nsx-lucky-notify-tag[data-tone="pending"]{border-color:var(--nsxlk-danger-line-3);background:var(--nsxlk-notice-err-bg);color:var(--nsxlk-danger-ink)}
      .nsx-lucky-notify-section+.nsx-lucky-notify-section{border-top:1px solid var(--nsxlk-line)}
      .nsx-lucky-notify-section-head{position:sticky;top:0;z-index:1;display:flex;align-items:center;gap:8px;padding:9px 18px;border-bottom:1px solid var(--nsxlk-line-soft);background:var(--nsxlk-sunken);color:var(--nsxlk-ink-soft);font-size:12.5px;font-weight:600}
      .nsx-lucky-notify-section-clear{margin-left:auto;padding:2px 8px;border:1px solid var(--nsxlk-line-strong);border-radius:5px;background:var(--nsxlk-surface);color:var(--nsxlk-muted);font:inherit;font-size:11.5px;font-weight:500;cursor:pointer}
      .nsx-lucky-notify-section-clear:hover{border-color:var(--nsxlk-danger-edge);background:var(--nsxlk-danger-soft-2);color:var(--nsxlk-danger-ink)}
      .nsx-lucky-notify-section-count{display:inline-flex;align-items:center;justify-content:center;min-width:18px;height:18px;padding:0 6px;border-radius:99px;background:var(--nsxlk-chip);color:var(--nsxlk-ink-soft-2);font-size:11px;font-weight:600;line-height:1}
      .nsx-lucky-notify-section-empty{margin:0;padding:16px 18px;color:var(--nsxlk-muted);font-size:12.5px;text-align:center}
      .nsx-lucky-announce-button{margin:0 8px 0 0;padding:2px 7px;border:1px solid var(--nsxlk-accent);border-radius:5px;background:var(--nsxlk-accent-soft);color:var(--nsxlk-accent-ink);font:inherit;font-size:12px;line-height:1.4;vertical-align:middle;cursor:pointer}
      .nsx-lucky-announce-button:hover{border-color:var(--nsxlk-accent-hover);background:var(--nsxlk-accent);color:var(--nsxlk-on-accent)}
      .nsx-lucky-announce-button:disabled{cursor:wait;opacity:.55}
      .nsx-lucky-notify-confirm{position:fixed;z-index:100001;inset:0;display:none;align-items:center;justify-content:center;padding:24px;background:var(--nsxlk-scrim-3)}
      .nsx-lucky-notify-confirm.is-open{display:flex}
      .nsx-lucky-notify-confirm .nsx-lucky-dialog{width:min(400px,100%)}
      .nsx-lucky-notify-confirm-body{padding:16px 18px 20px;color:var(--nsxlk-ink-soft);font-size:14px;line-height:1.8}
      .nsx-lucky-notify-confirm-body p{margin:0}
      .nsx-lucky-notify-confirm-foot{display:flex;align-items:center;justify-content:flex-end;gap:8px;padding:12px 18px;border-top:1px solid var(--nsxlk-line);background:var(--nsxlk-surface)}
      .nsx-lucky-notify-confirm-foot button{margin:0;padding:7px 11px;border:1px solid var(--nsxlk-line-strong);border-radius:7px;background:var(--nsxlk-surface);color:var(--nsxlk-ink-soft-2);font:inherit;font-size:13px;cursor:pointer}
      .nsx-lucky-notify-confirm-foot button:hover{border-color:var(--nsxlk-fieldline);background:var(--nsxlk-raised)}
      .nsx-lucky-notify-confirm-foot button.nsx-lucky-danger{border-color:var(--nsxlk-danger-edge);background:var(--nsxlk-surface);color:var(--nsxlk-danger-ink)}
      .nsx-lucky-notify-confirm-foot button.nsx-lucky-danger:hover{border-color:var(--nsxlk-danger-ink);background:var(--nsxlk-danger-soft-3)}
      .nsx-lucky-notify-item-actions{display:flex;flex:none;flex-direction:column;align-items:flex-end;gap:5px}
      .nsx-lucky-notify-actions{margin-top:5px}
      .nsx-lucky-notify-actions button{margin:0;padding:3px 8px;border:1px solid var(--nsxlk-line-strong);border-radius:5px;background:var(--nsxlk-surface);color:var(--nsxlk-ink-soft-2);font:inherit;font-size:12px;line-height:1.4;cursor:pointer}
      .nsx-lucky-notify-actions button:hover{border-color:var(--nsxlk-accent);color:var(--nsxlk-accent-ink-2)}
      .nsx-lucky-notify-actions button.nsx-lucky-primary{border-color:var(--nsxlk-accent);background:var(--nsxlk-accent);color:var(--nsxlk-on-accent)}
      .nsx-lucky-notify-actions button.nsx-lucky-primary:hover{background:var(--nsxlk-accent-hover-3);border-color:var(--nsxlk-accent-hover-3);color:var(--nsxlk-on-accent)}
      .nsx-lucky-notify-actions button:disabled{cursor:default;opacity:.6}
      .nsx-lucky-notify-item-actions .nsx-lucky-primary{margin:0;padding:3px 8px;border:1px solid var(--nsxlk-accent);border-radius:5px;background:var(--nsxlk-accent);color:var(--nsxlk-on-accent);font:inherit;font-size:12px;line-height:1.4;cursor:pointer}
      .nsx-lucky-notify-item-actions .nsx-lucky-primary:hover{background:var(--nsxlk-accent-hover-3);border-color:var(--nsxlk-accent-hover-3);color:var(--nsxlk-on-accent)}
      .nsx-lucky-notify-delete{margin:0;padding:3px 8px;border:1px solid var(--nsxlk-danger-line-3);border-radius:5px;background:var(--nsxlk-notice-err-bg);color:var(--nsxlk-danger-ink);font:inherit;font-size:12px;line-height:1.4;cursor:pointer}
      .nsx-lucky-notify-delete:hover{border-color:var(--nsxlk-danger-ink);background:var(--nsxlk-danger-soft-3);color:var(--nsxlk-danger-ink)}
      .nsx-lucky-notify-winners{margin:2px 0 0;padding:0;list-style:none;color:var(--nsxlk-ink-soft-2);font-size:12px}
      .nsx-lucky-notify-winners li{margin:0;padding:0;line-height:1.7}
    `);
  }

  // user-stat 是两列（两个 .stat-block）。一个条目放一列：两列行数才齐，
  // 两个条目正好并排落在末行，左「抽奖」右「中奖」，与原先的上下顺序一致。
  const LUCKY_NOTIFY_ENTRIES = [
    ['own', '抽奖', 'box', 0],
    ['won', '中奖', 'trophy', 1],
  ];

  function renderLuckyNotifyEntries() {
    if (!luckyNotifyTopFrame() || !featureEnabled('luckyNotify')) {
      document.querySelectorAll('[data-nsx-lucky-notify]').forEach((node) => node.remove());
      return;
    }
    const panel = luckyNotifyPanel();
    if (!panel || !currentNodeSeekUserId()) {
      document.querySelectorAll('[data-nsx-lucky-notify]').forEach((node) => node.remove());
      return;
    }
    ensureLuckyNotifyStyles();
    const blocks = Array.from(panel.querySelectorAll('.stat-block'));
    const allRecords = luckyNotifyRecords();
    const counts = { own: luckyNotifyPendingAnnounceCount(allRecords), won: luckyNotifyWonUnreadCount(allRecords) };
    LUCKY_NOTIFY_ENTRIES.forEach(([kind, label, icon, column]) => {
      // 追加到对应列末尾：其它脚本已注入的条目位置不受影响
      const host = blocks[column] || blocks[0] || panel;
      let node = document.querySelector(`[data-nsx-lucky-notify="${kind}"]`);
      if (!node) {
        // 和站点原生条目同构：<div><a>图标 文字 数字</a></div>
        const holder = document.createElement('div');
        holder.innerHTML = `<div data-nsx-lucky-notify="${kind}"><a href="javascript:void(0)"><svg class="iconpark-icon" aria-hidden="true"><use href="#${icon}"></use></svg><span>${escapeHtml(label)} </span><span class="nsx-lucky-notify-dot" data-nsx-lucky-notify-count>0</span></a></div>`;
        node = holder.firstElementChild;
      }
      if (node.parentElement !== host) host.append(node);
      const badge = node.querySelector('[data-nsx-lucky-notify-count]');
      const value = String(counts[kind]);
      // 只在真的变化时写 DOM：写 textContent 会造成 childList 变动，
      // 而本函数挂在 MutationObserver 上，无条件写会形成死循环
      if (badge.textContent !== value) badge.textContent = value;
      const hot = counts[kind] > 0;
      if (badge.classList.contains('is-hot') !== hot) badge.classList.toggle('is-hot', hot);
    });
  }

  function luckyNotifyModal(kind) {
    return document.querySelector(`[data-nsx-lucky-notify-modal="${kind}"]`);
  }

  function currentPostTitle() {
    return document.querySelector('.post-title h1 a, .post-title h1')?.textContent?.trim() || '';
  }

  function participatedItemsMerged() {
    const liveMap = luckyNotifyRecords();
    const joinedMap = readJoined();
    const ids = new Set();
    Object.values(liveMap).forEach((item) => {
      if (item && /^\d+$/.test(String(item.postId)) && item.participated) ids.add(String(item.postId));
    });
    Object.keys(joinedMap).forEach((id) => {
      if (/^\d+$/.test(id) && !joinedMap[id]?.hiddenInModal) ids.add(id);
    });
    return Array.from(ids).map((id) => {
      const live = liveMap[id];
      const joined = joinedMap[id];
      const time = luckyNormalizeTimestamp(live?.time || joined?.time || 0);
      const count = Number(live?.count ?? joined?.count) || 1;
      const start = Number(live?.start ?? joined?.start);
      const dedupe = live?.dedupe !== undefined ? live.dedupe !== false : joined?.dedupe !== false;
      const title = String(live?.title || joined?.title || '').trim();
      const winners = Array.isArray(live?.winners) ? live.winners : null;
      const checked = Boolean(winners) || Boolean(joined?.checked);
      const won = winners
        ? winners.some((w) => String(w.id) === String(currentNodeSeekUserId() || ''))
        : Boolean(joined?.won);
      const wonCount = winners ? winners.length : (typeof joined?.wonCount === 'number' ? joined.wonCount : null);
      return {
        postId: id,
        time,
        count,
        start: Number.isFinite(start) ? start : 1,
        dedupe,
        title,
        winners,
        checked,
        won,
        wonCount,
        participated: true,
        at: Number(joined?.at || live?.participatedAt || 0),
        hasLive: Boolean(live),
      };
    });
  }

  function luckyNotifyItemMarkup(item, kind) {
    const revealed = luckyNotifyRevealed(item);
    const winners = luckyNotifyWinners(item);
    const ownId = String(currentNodeSeekUserId() || '');
    const won = kind === 'won'
      ? (Boolean(item.won) || (Boolean(winners) && winners.some((winner) => String(winner.id) === ownId)))
      : (Boolean(winners) && winners.some((winner) => String(winner.id) === ownId));
    const announced = Boolean(winners && winners.length) && Number(item.announced) === winners.length;
    // 「参与与中奖」弹窗是参与者视角，「我发起的抽奖」是发起者视角，标签不能混用
    let tone = 'wait';
    let tag = '未开奖';
    if (revealed) {
      if (kind === 'won') {
        if (won) { tone = 'won'; tag = '已中奖'; }
        else if (item.checked) { tone = 'muted'; tag = item.wonCount === 0 ? '无人中奖' : '未中奖'; }
        else { tone = 'wait'; tag = '待查结果'; }
      } else {
        tone = announced ? 'done' : 'pending';
        tag = announced ? '已公布' : '待公布';
      }
    }
    const postUrl = `https://www.nodeseek.com/post-${item.postId}-1`;
    const displayTitle = item.title ? item.title : `帖子 ${item.postId}`;
    const hasLuckyTime = Number(item.time || 0) > 0;
    const metaParts = [];
    if (hasLuckyTime) {
      const timeStr = `开奖 ${escapeHtml(luckyTimeText(Number(item.time || 0)))}`;
      if (!revealed) {
        const cd = luckyCountdownText(Number(item.time || 0));
        metaParts.push(cd ? `${timeStr} <span class="nsx-lucky-notify-countdown">（${escapeHtml(cd)}）</span>` : timeStr);
      } else {
        metaParts.push(timeStr);
      }
    }
    metaParts.push(`奖品 ${Number(item.count) || 1} 个`);
    metaParts.push(escapeHtml(luckyNotifyWinnerText(item, kind)));
    const list = winners && winners.length && kind === 'own'
      ? `<ul class="nsx-lucky-notify-winners">${winners.map((winner) => `<li><a href="https://www.nodeseek.com/space/${escapeHtml(winner.id)}" target="_blank" rel="noopener noreferrer">${escapeHtml(winner.name || winner.id)}</a>${winner.floor ? ` · ${escapeHtml(String(winner.floor))}楼` : ''}</li>`).join('')}</ul>`
      : '';
    return `<article class="nsx-lucky-notify-item">
      <div class="nsx-lucky-notify-main">
        <div class="nsx-lucky-notify-title">
          <a href="${postUrl}" target="_blank" rel="noopener noreferrer">${escapeHtml(displayTitle)}</a>
          <span class="nsx-lucky-notify-tag" data-tone="${tone}">${escapeHtml(tag)}</span>
        </div>
        <div class="nsx-lucky-notify-meta">${metaParts.join(' · ')}</div>
        ${hasLuckyTime ? `<div class="nsx-lucky-notify-meta"><a href="${escapeHtml(luckyNotifyLuckyUrl(item, location.origin))}" target="_blank" rel="noopener noreferrer">开奖链接</a></div>` : ''}
        ${list}
      </div>
      <div class="nsx-lucky-notify-item-actions">
        ${kind === 'own' && revealed && winners && winners.length && !announced ? `<button type="button" class="nsx-lucky-primary" data-nsx-lucky-announce-post="${escapeHtml(item.postId)}">${escapeHtml(LUCKY_ANNOUNCE_BUTTON)}</button>` : ''}
        ${kind === 'won' && revealed && !won && !item.checked ? `<button type="button" class="nsx-lucky-notify-recheck" data-nsx-lucky-recheck-post="${escapeHtml(item.postId)}" title="重新查询该条开奖结果">重查</button>` : ''}
        ${revealed ? `<button type="button" class="nsx-lucky-notify-delete" data-nsx-lucky-delete-post="${escapeHtml(item.postId)}" title="从列表中删除">删除</button>` : ''}
      </div>
    </article>`;
  }

  function luckyNotifyWinnerText(item, kind = 'own') {
    if (!luckyNotifyRevealed(item)) return '未开奖';
    if (kind === 'won') {
      if (item.won) return '恭喜中奖';
      if (item.checked) return item.wonCount === 0 ? '无人中奖' : '未中奖';
      return '待查结果';
    }
    const winners = luckyNotifyWinners(item);
    if (!winners) return '正在获取名单';
    if (!winners.length) return '无人中奖';
    const ownId = String(currentNodeSeekUserId() || '');
    return winners.some((winner) => String(winner.id) === ownId) ? `中奖 ${winners.length} 人（包含你）` : `中奖 ${winners.length} 人`;
  }

  // 「参与与中奖」列全部参与过的抽奖（拆分为未开奖、已开奖两部分），「我发起的抽奖」只列自己发布的
  function luckyNotifyItemsFor(kind) {
    if (kind === 'won') return participatedItemsMerged();
    return luckyNotifyList().filter((item) => !item.participated);
  }

  function luckyNotifyListMarkup(kind) {
    const items = luckyNotifyItemsFor(kind);
    if (kind === 'won') {
      const pending = items
        .filter((item) => !luckyNotifyRevealed(item))
        .sort((a, b) => (Number(a.time) || Infinity) - (Number(b.time) || Infinity));
      const drawn = items
        .filter((item) => luckyNotifyRevealed(item))
        .sort((a, b) => {
          if (Boolean(a.won) !== Boolean(b.won)) return a.won ? -1 : 1;
          return (Number(b.time) || Number(b.at) || 0) - (Number(a.time) || Number(a.at) || 0);
        });
      const lostCount = drawn.filter((item) => item.checked && !item.won).length;
      const renderSection = (label, list, emptyText, extraAction = '') => `<section class="nsx-lucky-notify-section">
        <div class="nsx-lucky-notify-section-head"><span>${escapeHtml(label)}</span><span class="nsx-lucky-notify-section-count">${list.length}</span>${extraAction}</div>
        ${list.length ? list.map((item) => luckyNotifyItemMarkup(item, 'won')).join('') : `<p class="nsx-lucky-notify-section-empty">${escapeHtml(emptyText)}</p>`}
      </section>`;
      const clearBtn = lostCount ? `<button type="button" class="nsx-lucky-notify-section-clear" data-nsx-lucky-notify-action="clear-lost" title="从弹窗移除所有未中奖/无人中奖记录（保留列表页已参与徽章）">清理未中奖 (${lostCount})</button>` : '';
      return renderSection('已参与 · 未开奖', pending, '暂无未开奖的参与记录。')
        + renderSection('已参与 · 已开奖', drawn, '暂无已开奖的参与记录。', clearBtn);
    }
    if (!items.length) {
      return '<p class="nsx-lucky-notify-empty">还没有用抽奖配置发起过抽奖。</p>';
    }
    return items.map((item) => luckyNotifyItemMarkup(item, kind)).join('');
  }

  function refreshOpenLuckyNotifyModals() {
    document.querySelectorAll('[data-nsx-lucky-notify-modal].is-open').forEach((modal) => {
      const kind = modal.getAttribute('data-nsx-lucky-notify-modal');
      const box = modal.querySelector('[data-nsx-lucky-notify-list]');
      if (!box) return;
      const nextHtml = luckyNotifyListMarkup(kind);
      if (box.innerHTML === nextHtml) return;
      const prevTop = box.scrollTop;
      box.innerHTML = nextHtml;
      box.scrollTop = prevTop;
    });
  }

  function clearLostParticipatedRecords() {
    const joined = readJoined();
    const liveMap = luckyNotifyRecords();
    let changed = false;
    Object.keys(joined).forEach((id) => {
      const entry = joined[id];
      if (!entry || entry.hiddenInModal) return;
      const live = liveMap[id];
      const time = luckyNormalizeTimestamp(live?.time || entry.time || 0);
      if (!time || time + LUCKY_NOTIFY_REVEAL_SLACK > Date.now()) return;
      const winners = Array.isArray(live?.winners) ? live.winners : null;
      const ownId = String(currentNodeSeekUserId() || '');
      const checked = Boolean(winners) || Boolean(entry.checked);
      const won = winners ? winners.some((w) => String(w.id) === ownId) : Boolean(entry.won);
      if (checked && !won) {
        joined[id] = { ...entry, hiddenInModal: true };
        changed = true;
      }
    });
    if (changed) writeJoined(joined);
    refreshOpenLuckyNotifyModals();
  }

  function luckyNotifyDialogMarkup(kind) {
    const title = kind === 'won' ? '参与与中奖' : '我发起的抽奖';
    return `<div class="nsx-lucky-modal nsx-lucky-notify-dialog" data-nsx-lucky-notify-modal="${kind}" aria-hidden="true">
      <section class="nsx-lucky-dialog" role="dialog" aria-modal="true" aria-label="${escapeHtml(title)}">
        <header class="nsx-lucky-head"><div class="nsx-lucky-head-copy"><div class="nsx-lucky-head-title"><h3>${escapeHtml(title)}</h3></div></div><div class="nsx-lucky-head-actions"><button type="button" class="nsx-lucky-notify-refresh" data-nsx-lucky-notify-action="refresh" title="立即同步回帖与开奖结果"><svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M21 12a9 9 0 1 1-2.64-6.36M21 3v6h-6" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg><span>刷新</span></button><button type="button" class="nsx-lucky-close" data-nsx-lucky-notify-action="close" aria-label="关闭${escapeHtml(title)}"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/></svg></button></div></header>
        <div class="nsx-lucky-notify-body" data-nsx-lucky-notify-list></div>
      </section>
    </div>`;
  }

  const titleBackfillAttempted = new Set();
  const titleBackfillQueue = [];
  let titleBackfillActive = 0;
  function backfillMissingLuckyTitles(items = []) {
    items.forEach((item) => {
      const id = String(item?.postId || '').trim();
      if (!/^\d+$/.test(id)) return;
      if (String(item?.title || '').trim()) return;
      if (titleBackfillAttempted.has(id)) return;
      titleBackfillAttempted.add(id);
      titleBackfillQueue.push(id);
    });
    while (titleBackfillActive < 2 && titleBackfillQueue.length > 0) {
      const id = titleBackfillQueue.shift();
      titleBackfillActive += 1;
      (async () => {
        try {
          const html = await fetchPostHtmlShared(id);
          if (!html) return;
          const doc = new DOMParser().parseFromString(html, 'text/html');
          const fetchedTitle = doc.querySelector('.post-title h1 a, .post-title h1')?.textContent?.trim()
            || (doc.title || '').replace(/\s*[-|]\s*NodeSeek\s*$/i, '').trim();
          if (!fetchedTitle) return;
          const joined = readJoined();
          if (joined[id] && !String(joined[id].title || '').trim()) {
            joined[id] = { ...joined[id], title: fetchedTitle };
            writeJoined(joined);
          }
          const records = { ...luckyNotifyRecords() };
          if (records[id] && !String(records[id].title || '').trim()) {
            records[id] = { ...records[id], title: fetchedTitle };
            luckyNotifyWriteRecords(records);
          }
          refreshOpenLuckyNotifyModals();
        } catch {} finally {
          await new Promise((r) => setTimeout(r, 120));
          titleBackfillActive -= 1;
          if (titleBackfillQueue.length > 0) backfillMissingLuckyTitles([]);
        }
      })();
    }
  }

  let bodyScrollLocked = false;
  let bodyPrevOverflow = '';
  function lockModalBodyScroll(lock) {
    const body = document.body;
    if (!body) return;
    if (lock && !bodyScrollLocked) {
      bodyPrevOverflow = body.style.overflow;
      body.style.overflow = 'hidden';
      bodyScrollLocked = true;
    } else if (!lock && bodyScrollLocked) {
      body.style.overflow = bodyPrevOverflow;
      bodyScrollLocked = false;
    }
  }

  function openLuckyNotifyModal(kind) {
    ensureLuckyNotifyStyles();
    let modal = luckyNotifyModal(kind);
    if (!modal) {
      const holder = document.createElement('div');
      holder.innerHTML = luckyNotifyDialogMarkup(kind);
      modal = holder.firstElementChild;
      document.body.append(modal);
    }
    const items = luckyNotifyItemsFor(kind);
    const box = modal.querySelector('[data-nsx-lucky-notify-list]');
    const nextHtml = luckyNotifyListMarkup(kind);
    if (box.innerHTML !== nextHtml) box.innerHTML = nextHtml;
    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
    lockModalBodyScroll(true);
    if (kind === 'won') {
      markLuckyNotifyWonSeen();
      // 若有已开奖但待查结果的记录，打开弹窗时立刻在后台启动查询
      if (items.some((item) => luckyNotifyRevealed(item) && !item.checked)) {
        void runLuckyNotifyChecks(false);
      }
    }
    backfillMissingLuckyTitles(items);
  }

  function deleteLuckyNotifyRecord(postId) {
    const id = String(postId || '').trim();
    if (!/^\d+$/.test(id)) return;
    const records = { ...luckyNotifyRecords() };
    const joined = readJoined();
    const liveItem = records[id];
    const joinedItem = joined[id];
    const hasLive = Boolean(liveItem);
    const hasJoined = Boolean(joinedItem && !joinedItem.hiddenInModal);
    if (!hasLive && !hasJoined) return;
    // 未开奖的记录不允许删除：开奖结果还没出来，删了就彻底追踪不到了
    if (hasLive && !luckyNotifyRevealed(liveItem)) return;
    if (!hasLive && hasJoined && !luckyNotifyRevealed(joinedItem)) return;
    if (hasLive) {
      delete records[id];
      luckyNotifyWriteRecords(records);
    }
    if (joinedItem) {
      // 仅在弹窗内隐藏，保留列表页「已参与」徽章
      joined[id] = { ...joinedItem, hiddenInModal: true };
      writeJoined(joined);
    }
    // 刷新两个弹窗和右侧徽标
    document.querySelectorAll('[data-nsx-lucky-notify-modal]').forEach((modal) => {
      const kind = modal.getAttribute('data-nsx-lucky-notify-modal');
      modal.querySelector('[data-nsx-lucky-notify-list]').innerHTML = luckyNotifyListMarkup(kind);
    });
    renderLuckyNotifyEntries();
  }

  // 「待公布」的帖子删掉就找不回来了（通知入口消失），删除前二次确认；
  // 其他状态的记录直接删，不给用户添麻烦
  function luckyNotifyRecordNeedsConfirm(postId) {
    const record = luckyNotifyRecords()[String(postId || '').trim()];
    if (!record) return false;
    if (!luckyNotifyRevealed(record)) return false;
    const winners = luckyNotifyWinners(record);
    if (!winners || !winners.length) return false;
    return Number(record.announced) !== winners.length;
  }

  function ensureLuckyNotifyConfirm() {
    ensureLuckyNotifyStyles();
    let confirm = document.querySelector('[data-nsx-lucky-notify-confirm]');
    if (confirm) return confirm;
    const holder = document.createElement('div');
    holder.innerHTML = `<div class="nsx-lucky-notify-confirm" data-nsx-lucky-notify-confirm>
      <section class="nsx-lucky-dialog" role="dialog" aria-modal="true" aria-label="确认删除">
        <header class="nsx-lucky-head"><div class="nsx-lucky-head-copy"><div class="nsx-lucky-head-title"><h3>删除这条记录？</h3></div></div><button type="button" class="nsx-lucky-close" data-nsx-lucky-notify-confirm-action="cancel" aria-label="关闭"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/></svg></button></header>
        <div class="nsx-lucky-notify-confirm-body"><p>这条抽奖还没公布中奖名单，删掉后就没有提醒入口了。确定删除吗？</p></div>
        <footer class="nsx-lucky-notify-confirm-foot"><button type="button" data-nsx-lucky-notify-confirm-action="cancel">取消</button><button type="button" class="nsx-lucky-danger" data-nsx-lucky-notify-confirm-action="confirm">删除</button></footer>
      </section>
    </div>`;
    confirm = holder.firstElementChild;
    document.body.append(confirm);
    return confirm;
  }

  function closeLuckyNotifyConfirm() {
    document.querySelector('[data-nsx-lucky-notify-confirm]')?.classList.remove('is-open');
  }

  function openLuckyNotifyConfirm(postId) {
    const confirm = ensureLuckyNotifyConfirm();
    confirm.dataset.nsxLuckyConfirmPost = String(postId);
    confirm.classList.add('is-open');
  }

  function closeLuckyNotifyModals() {
    document.querySelectorAll('[data-nsx-lucky-notify-modal]').forEach((modal) => {
      modal.classList.remove('is-open');
      modal.setAttribute('aria-hidden', 'true');
    });
    lockModalBodyScroll(false);
  }

  function markLuckyNotifyWonSeen() {
    const records = { ...luckyNotifyRecords() };
    let changed = false;
    const ownId = String(currentNodeSeekUserId() || '');
    Object.keys(records).forEach((key) => {
      const item = records[key];
      if (!item || Number(item.wonSeen)) return;
      // 只标记当前名单里确实包含我的记录；旧数据里 wonAt 可能来自上一次检查
      const winners = Array.isArray(item.winners) ? item.winners : [];
      const isWinner = Boolean(ownId) && winners.some((winner) => String(winner?.id) === ownId);
      if (!isWinner) return;
      item.wonSeen = Date.now();
      changed = true;
    });
    if (!changed) return;
    luckyNotifyWriteRecords(records);
    renderLuckyNotifyEntries();
  }

  // 借 NS 自己的开奖页面取名单：同源 iframe，读完即删，不复刻抽奖算法
  function luckyNotifyReadWinners(item, timeout = 14000) {
    return new Promise((resolve) => {
      const frame = document.createElement('iframe');
      // 必须真正移出布局并禁止聚焦，不能只用 visibility:hidden：iframe 加载时
      // 会把编辑器里的焦点抢走一次。
      frame.style.cssText = 'display:none';
      frame.tabIndex = -1;
      frame.setAttribute('inert', '');
      frame.setAttribute('aria-hidden', 'true');
      let done = false;
      let sawHeadingAt = 0;
      const finish = (value) => {
        if (done) return;
        done = true;
        clearInterval(timer);
        clearTimeout(kill);
        frame.remove();
        resolve(value);
      };
      const read = () => {
        let doc = null;
        try { doc = frame.contentDocument; } catch (_) { return null; }
        if (!doc || !doc.body) return null;
        const rows = doc.querySelectorAll('.rank-row');
        if (rows.length) {
          const list = Array.from(rows).map((row) => {
            const link = row.querySelector('.member-name a[href^="/space/"]') || row.querySelector('a[href^="/space/"]');
            const id = String(link?.getAttribute('href') || '').match(/^\/space\/(\d+)/)?.[1] || '';
            const floor = String(row.querySelector('.coins')?.textContent || row.textContent || '').match(/#?(\d+)/)?.[1] || '';
            return { id, name: (link?.textContent || '').trim(), floor };
          }).filter((winner) => winner.id);
          if (list.length) return list;
        }
        // 使用 textContent 替代 innerText，避免在隐藏 iframe 上反复触发全量布局计算；
        // 至少等待文档加载完成且标题出现满 2.2s 仍无 .rank-row 才判定无人中奖，防止异步渲染误判。
        if ((doc.body.textContent || '').includes('中奖名单')) {
          if (!sawHeadingAt) sawHeadingAt = Date.now();
          if (doc.readyState === 'complete' && Date.now() - sawHeadingAt >= 2200) return [];
        }
        return null;
      };
      const probeNow = () => {
        const winners = read();
        if (winners) finish(winners);
      };
      frame.addEventListener('load', probeNow);
      const timer = setInterval(probeNow, 350);
      const kill = setTimeout(() => finish(null), timeout);
      frame.src = luckyNotifyLuckyUrl(item, location.origin);
      (document.body || document.documentElement).append(frame);
    });
  }

  // 只看楼主楼层（#0）的正文里有没有 @ 全部中奖人。
  // 不能扫整页 HTML：评论区和页脚也会出现 @名字，会误判成已公布。
  function luckyNotifyAnnounced(postHtml, winners) {
    const html = String(postHtml || '');
    if (!html || !winners.length) return false;
    let text = '';
    try {
      const doc = new DOMParser().parseFromString(html, 'text/html');
      const floor = doc.querySelector('.content-item[id="0"] .post-content')
        || doc.querySelector('.content-item[id="0"]');
      text = floor?.textContent || '';
    } catch (_) {
      return false;
    }
    if (!text) return false;
    return winners.every((winner) => winner.name && text.includes(`@${winner.name}`));
  }

  async function luckyNotifyFetchPostHtml(postId) {
    return fetchPostHtmlShared(postId);
  }

  async function luckyNotifyCheckItem(item) {
    const winners = await luckyNotifyReadWinners(item);
    if (!winners) return false;
    const records = { ...luckyNotifyRecords() };
    const current = records[String(item.postId)];
    if (!current) return false;
    current.winners = winners;
    current.checkedAt = Date.now();
    const ownId = String(currentNodeSeekUserId() || '');
    const wonNow = Boolean(ownId) && winners.some((winner) => String(winner.id) === ownId);
    current.wonAt = wonNow ? Number(current.wonAt) || Date.now() : 0;
    // 名单里没有我时才清已读：有我时保留，否则复查会反复清掉 unread 状态
    if (!wonNow) current.wonSeen = 0;
    // 已开奖的帖子查一次正文，判断有没有 @ 全部中奖人。
    // 拉不到正文时保留原状态：网络失败不等于楼主没公布。
    if (winners.length) {
      const html = await luckyNotifyFetchPostHtml(current.postId);
      if (html) current.announced = luckyNotifyAnnounced(html, winners) ? winners.length : 0;
    }
    if (current.participated || previousJoinedParticipated(current.postId)) markJoinedChecked(current.postId, wonNow, winners);
    // 参与别人的抽奖且没中奖 → 记录没有用了，直接清掉。
    // 它是"点了评论就记"的推测数据，用户看不到，留着只会占地方。
    // （名单为空说明这帖无人中奖，同样清理）
    if (current.participated && !wonNow) {
      delete records[String(current.postId)];
    }
    luckyNotifyWriteRecords(records);
    return true;
  }

  const luckyCheckFailAt = new Map();
  const LUCKY_CHECK_FAIL_COOLDOWN_MS = 5 * 60 * 1000;
  let luckyNotifyPendingForceCheck = false;

  async function luckyNotifyRecheckSingle(postId) {
    const id = String(postId || '').trim();
    if (!/^\d+$/.test(id) || !luckyNotifyTopFrame()) return;
    const live = luckyNotifyRecords()[id];
    const joined = readJoined()[id];
    const src = live || joined;
    if (!src) return;
    const item = {
      postId: id,
      time: luckyNormalizeTimestamp(live?.time || joined?.time || 0),
      count: Number(live?.count ?? joined?.count) || 1,
      start: Math.max(1, Number.isFinite(Number(live?.start ?? joined?.start)) ? Number(live?.start ?? joined?.start) : 1),
      dedupe: live?.dedupe !== undefined ? live.dedupe !== false : joined?.dedupe !== false,
      title: String(live?.title || joined?.title || '').trim(),
      __joinedOnly: !live,
    };
    luckyCheckFailAt.delete(id);
    if (item.__joinedOnly) {
      const winners = await luckyNotifyReadWinners(item);
      if (!winners) {
        luckyCheckFailAt.set(id, Date.now());
        showLuckyNotice('暂未获取到开奖结果，可稍后重试或点「开奖链接」查看', { tone: 'error' });
        return;
      }
      const ownId = String(currentNodeSeekUserId() || '');
      const wonNow = Boolean(ownId) && winners.some((w) => String(w.id) === ownId);
      markJoinedChecked(id, wonNow, winners);
      if (wonNow) {
        const records = { ...luckyNotifyRecords() };
        if (!records[id]) {
          records[id] = {
            postId: id,
            time: item.time,
            count: item.count,
            start: item.start,
            dedupe: item.dedupe,
            title: item.title || '',
            winners,
            checkedAt: Date.now(),
            wonAt: Date.now(),
            wonSeen: 0,
            announced: 0,
            participated: true,
          };
          luckyNotifyWriteRecords(records);
        }
      }
    } else {
      const ok = await luckyNotifyCheckItem(item);
      if (!ok) {
        luckyCheckFailAt.set(id, Date.now());
        showLuckyNotice('暂未获取到开奖结果，可稍后重试或点「开奖链接」查看', { tone: 'error' });
        return;
      }
    }
    renderLuckyNotifyEntries();
    renderLuckyListBadges();
    refreshOpenLuckyNotifyModals();
    showLuckyNotice('已更新开奖结果');
  }

  async function runLuckyNotifyChecks(force = false) {
    // 里层 iframe（lucky 页）不参与检查，否则会无限套娃
    if (!luckyNotifyTopFrame()) return;
    if (luckyNotifyChecking) {
      if (force) luckyNotifyPendingForceCheck = true;
      return;
    }
    const now = Date.now();
    const isCooledDown = (id) => !force && now - (luckyCheckFailAt.get(String(id)) || 0) < LUCKY_CHECK_FAIL_COOLDOWN_MS;
    const dueLive = luckyNotifyList().filter((item) => {
      if (!luckyNotifyRevealed(item) || isCooledDown(item.postId)) return false;
      if (force) return true;
      // 拿到名单后定期复查一次，捕捉楼主后来才 @ 中奖人的情况
      return now - Number(item.checkedAt || 0) >= LUCKY_NOTIFY_RECHECK_MS;
    });
    const liveIds = new Set(dueLive.map((i) => String(i.postId)));
    const allLive = luckyNotifyRecords();
    const joinedMap = readJoined();
    const dueJoined = Object.entries(joinedMap)
      .filter(([id, entry]) => {
        if (!entry || entry.checked || liveIds.has(id) || allLive[id] || isCooledDown(id)) return false;
        const t = luckyNormalizeTimestamp(entry.time || 0);
        return Boolean(t && t + LUCKY_NOTIFY_REVEAL_SLACK <= now);
      })
      .slice(0, force ? 12 : 4)
      .map(([id, entry]) => ({
        postId: id,
        time: luckyNormalizeTimestamp(entry.time || 0),
        count: Number(entry.count) || 1,
        start: Math.max(1, Number.isFinite(Number(entry.start)) ? Number(entry.start) : 1),
        dedupe: entry.dedupe !== false,
        title: entry.title || '',
        __joinedOnly: true,
      }));
    const due = [...dueLive, ...dueJoined];
    if (!due.length) return;
    luckyNotifyChecking = true;
    let failCount = 0;
    try {
      const ownId = String(currentNodeSeekUserId() || '');
      const checkOne = async (item) => {
        if (item.__joinedOnly) {
          const winners = await luckyNotifyReadWinners(item);
          if (winners) {
            luckyCheckFailAt.delete(String(item.postId));
            const wonNow = Boolean(ownId) && winners.some((w) => String(w.id) === ownId);
            markJoinedChecked(item.postId, wonNow, winners);
            // 从历史回帖补查出中奖时，同步写入实时记录以点亮右侧「中奖」未读红点
            if (wonNow) {
              const records = { ...luckyNotifyRecords() };
              if (!records[item.postId]) {
                records[item.postId] = {
                  postId: String(item.postId),
                  time: item.time,
                  count: item.count,
                  start: item.start,
                  dedupe: item.dedupe,
                  title: item.title || '',
                  winners,
                  checkedAt: Date.now(),
                  wonAt: Date.now(),
                  wonSeen: 0,
                  announced: 0,
                  participated: true,
                };
                luckyNotifyWriteRecords(records);
              }
            }
          } else {
            luckyCheckFailAt.set(String(item.postId), Date.now());
            failCount += 1;
          }
        } else {
          const ok = await luckyNotifyCheckItem(item);
          if (ok) luckyCheckFailAt.delete(String(item.postId));
          else {
            luckyCheckFailAt.set(String(item.postId), Date.now());
            failCount += 1;
          }
        }
        renderLuckyNotifyEntries();
        refreshOpenLuckyNotifyModals();
      };
      // 以并发 2 批量查询，兼顾速度与站点负载
      for (let i = 0; i < due.length; i += 2) {
        await Promise.all(due.slice(i, i + 2).map(checkOne));
      }
      if (force && failCount > 0) {
        showLuckyNotice(`有 ${failCount} 条开奖结果暂未加载到，可稍后点刷新或直接点「开奖链接」查看`, { tone: 'error' });
      }
    } finally {
      luckyNotifyChecking = false;
      renderLuckyNotifyEntries();
      refreshOpenLuckyNotifyModals();
      if (luckyNotifyPendingForceCheck) {
        luckyNotifyPendingForceCheck = false;
        void runLuckyNotifyChecks(true);
      }
    }
  }

  function installLuckyNotifyRuntime() {
    const pageWindow = typeof unsafeWindow === 'undefined' ? window : unsafeWindow;
    if (pageWindow[LUCKY_NOTIFY_RUNTIME_KEY]) return;
    if (!luckyNotifyTopFrame()) return;
    pageWindow[LUCKY_NOTIFY_RUNTIME_KEY] = true;
    document.addEventListener('click', (event) => {
      // 确认弹窗里的按钮
      const confirmAction = event.target.closest('[data-nsx-lucky-notify-confirm-action]')?.dataset.nsxLuckyNotifyConfirmAction;
      if (confirmAction) {
        event.preventDefault();
        event.stopPropagation();
        const confirm = document.querySelector('[data-nsx-lucky-notify-confirm]');
        const postId = confirm?.dataset.nsxLuckyConfirmPost || '';
        closeLuckyNotifyConfirm();
        if (confirmAction === 'confirm' && postId) deleteLuckyNotifyRecord(postId);
        return;
      }
      if (event.target.matches('[data-nsx-lucky-notify-confirm]')) {
        closeLuckyNotifyConfirm();
        return;
      }
      const recheckButton = event.target.closest('[data-nsx-lucky-recheck-post]');
      if (recheckButton) {
        event.preventDefault();
        event.stopPropagation();
        if (recheckButton.disabled) return;
        const postId = recheckButton.getAttribute('data-nsx-lucky-recheck-post');
        recheckButton.disabled = true;
        recheckButton.textContent = '查询中';
        void luckyNotifyRecheckSingle(postId).finally(() => {
          if (recheckButton.isConnected) {
            recheckButton.disabled = false;
            recheckButton.textContent = '重查';
          }
        });
        return;
      }
      const deleteButton = event.target.closest('[data-nsx-lucky-delete-post]');
      if (deleteButton) {
        event.preventDefault();
        event.stopPropagation();
        const postId = deleteButton.getAttribute('data-nsx-lucky-delete-post');
        // 「待公布」删掉就没有提醒入口了，先二次确认
        if (luckyNotifyRecordNeedsConfirm(postId)) openLuckyNotifyConfirm(postId);
        else deleteLuckyNotifyRecord(postId);
        return;
      }
      if (event.target.closest('[data-nsx-lucky-notify-action="clear-lost"]')) {
        event.preventDefault();
        event.stopPropagation();
        clearLostParticipatedRecords();
        return;
      }
      const refreshBtn = event.target.closest('[data-nsx-lucky-notify-action="refresh"]');
      if (refreshBtn) {
        event.preventDefault();
        event.stopPropagation();
        if (refreshBtn.disabled) return;
        refreshBtn.disabled = true;
        refreshBtn.classList.add('is-loading');
        const label = refreshBtn.querySelector('span');
        if (label) label.textContent = '同步中';
        Promise.allSettled([
          syncRepliedPostsHistory(true),
          runLuckyNotifyChecks(true),
        ]).finally(() => {
          refreshBtn.disabled = false;
          refreshBtn.classList.remove('is-loading');
          if (label) label.textContent = '刷新';
          renderLuckyNotifyEntries();
          renderLuckyListBadges();
          refreshOpenLuckyNotifyModals();
          titleBackfillAttempted.clear();
          document.querySelectorAll('[data-nsx-lucky-notify-modal].is-open').forEach((modal) => {
            backfillMissingLuckyTitles(luckyNotifyItemsFor(modal.getAttribute('data-nsx-lucky-notify-modal')));
          });
        });
        return;
      }
      if (event.target.closest('[data-nsx-lucky-notify-action="close"]')) {
        closeLuckyNotifyModals();
        return;
      }
      const entry = event.target.closest('[data-nsx-lucky-notify]');
      if (entry) {
        event.preventDefault();
        event.stopPropagation();
        const kind = entry.getAttribute('data-nsx-lucky-notify');
        if (luckyNotifyModal(kind)?.classList.contains('is-open')) closeLuckyNotifyModals();
        else openLuckyNotifyModal(kind);
        return;
      }
      if (event.target.matches('[data-nsx-lucky-notify-modal]')) closeLuckyNotifyModals();
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && document.querySelector('[data-nsx-lucky-notify-confirm].is-open')) { closeLuckyNotifyConfirm(); return; }
      if (event.key === 'Escape' && document.querySelector('[data-nsx-lucky-notify-modal].is-open')) closeLuckyNotifyModals();
    });
    // 开奖时间可能在这之后才到，到点了自动复查一次（隐藏标签页时跳过）
    setInterval(() => {
      if (document.hidden) return;
      runLuckyNotifyChecks();
    }, LUCKY_NOTIFY_RECHECK_MS);
  }

  /* 开奖公告 ---------------------------------------------------------------
   * 把标题改成【已开奖】并把中奖名单回填到正文，走和「交易状态」「抽奖回写」
   * 一样的静默编辑：借楼主的编辑入口，隐藏浮层再提交。
   * 公告文案沿用 NS 自己的「生成@消息」格式。
   * ------------------------------------------------------------------------- */

  // 标题里写的标记
  const LUCKY_ANNOUNCE_STATUS = '已开奖';
  // 按钮上的文案（动作，不是状态）
  const LUCKY_ANNOUNCE_BUTTON = '公布中奖名单';
  const LUCKY_ANNOUNCE_KEY = 'nsx-lucky-announce-v1';
  const LUCKY_ANNOUNCE_RUNTIME_KEY = '__nsxDuoLuckyAnnounce__';

  let luckyAnnounceRunning = false;

  // 沿用 NS 抽奖页的格式：@名字 [#楼层](/post-xxx-N#楼层)
  function luckyNotifyMentionMarkdown(item, winner) {
    const floor = Number(winner.floor);
    if (!Number.isInteger(floor) || floor < 0) return `@${winner.name}`;
    const page = floor <= 10 ? 1 : Math.floor((floor - 1) / 10) + 1;
    return `@${winner.name} [#${floor}](https://www.nodeseek.com/post-${item.postId}-${page}#${floor})`;
  }

  function luckyAnnounceBlock(item, winners) {
    const mentions = winners.map((winner) => luckyNotifyMentionMarkdown(item, winner)).join(' ');
    return `${mentions} 恭喜中奖🎁`;
  }

  function luckyAnnounceTitle(title) {
    const base = String(title || '').trim()
      .replace(/^[【\[]\s*(?:已开奖|开奖)\s*[】\]]\s*/, '')
      .trim();
    return `【${LUCKY_ANNOUNCE_STATUS}】${base ? ` ${base}` : ''}`;
  }

  function luckyAnnounceTargetTitle() {
    const element = document.querySelector('.post-title');
    return element?.textContent?.trim() || document.title.replace(/\s*[-–]\s*NodeSeek\s*$/i, '').trim();
  }

  // 两次静默编辑开销不小，用一次性记录把结果回传给渲染层
  function luckyAnnounceWriteRecord(payload) {
    try { sessionStorage.setItem(LUCKY_ANNOUNCE_KEY, JSON.stringify(payload)); } catch (_) { /* 存储不可用时忽略 */ }
  }

  function luckyAnnounceReadRecord() {
    try {
      const raw = sessionStorage.getItem(LUCKY_ANNOUNCE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  }

  function luckyAnnounceClearRecord() {
    try { sessionStorage.removeItem(LUCKY_ANNOUNCE_KEY); } catch (_) { /* 存储不可用时忽略 */ }
  }

  // 借楼主的「编辑」入口做一次静默提交；title/insert 二选一
  // 通过编辑接口一次性改标题和正文；返回是否真的提交了
  async function luckyAnnounceEdit({ title = '', append = '' } = {}) {
    const postId = currentPostId();
    if (!postId) throw new Error('未找到帖子 ID');
    const fromConfig = luckyPostMarkdownFromConfig(postId);
    const current = fromConfig || luckyFirstFloor()?.querySelector('.post-content')?.textContent || '';
    if (!current) throw new Error('没有取到正文内容');
    const content = append ? luckyInsertContent(current, append, 'end') : current;
    await luckyEditPostViaApi({ postId, title, content });
    return true;
  }

  async function runLuckyAnnounce(item, winners) {
    if (luckyAnnounceRunning) return;
    if (!winners || !winners.length) return;
    luckyAnnounceRunning = true;
    const postId = String(item.postId);
    try {
      const currentTitle = luckyAnnounceTargetTitle();
      const nextTitle = luckyAnnounceTitle(currentTitle);
      const block = luckyAnnounceBlock(item, winners);
      const html = await luckyNotifyFetchPostHtml(postId);
      const already = html && luckyNotifyAnnounced(html, winners);
      // NS 的 edit-discussion 一次提交同时带上 title + content，
      // 所以标题和正文必须一次改完：提交成功后 NS 会 location.reload()，
      // 拆成两次的话第二次编辑会被页面重载打断、永远执行不到。
      const needTitle = nextTitle !== currentTitle;
      const didEdit = needTitle || !already;
      if (didEdit) {
        await luckyAnnounceEdit({ title: needTitle ? nextTitle : '', append: already ? '' : block });
      }
      // 同步本地状态：右侧「抽奖」徽标要立刻清零，弹窗按钮也要变成已完成
      const records = { ...luckyNotifyRecords() };
      const current = records[postId];
      if (current) {
        current.announced = winners.length;
        current.checkedAt = Date.now();
        luckyNotifyWriteRecords(records);
      }
      luckyAnnounceWriteRecord({ postId, at: Date.now(), ok: true });
      // 只有真的改过才刷新：否则「已公布」时每次进页面都会重载一次
      if (didEdit) luckyRefreshPostView();
      return true;
    } catch (error) {
      console.warn('[NSX-Lucky] 开奖公告失败', error);
      const message = String(error?.message || error);
      luckyAnnounceWriteRecord({ postId, at: Date.now(), ok: false, message });
      showLuckyNotice('开奖公告没有完成，请稍后重试；也可以打开帖子手动编辑标题和正文。', { sticky: true, tone: 'error' });
      return false;
    } finally {
      luckyAnnounceRunning = false;
    }
  }

  // 按钮的有无只看帖子本身，不看本地记录：
  // ① 当前页是抽奖贴（#0 楼有开奖链接）② 楼主是当前用户 ③ 还没公布名单
  function luckyAnnounceContext() {
    const postId = currentPostId();
    if (!postId) return null;
    // 编辑弹窗打开时不显示
    if (document.querySelector('#mde-title')) return null;
    const firstFloor = luckyFirstFloor();
    if (!firstFloor) return null;
    // 只认楼主楼层，避免在别人帖子里误伤
    const ownId = String(currentNodeSeekUserId() || '');
    const authorHref = firstFloor.querySelector('a[href^="/space/"]')?.getAttribute('href') || '';
    const authorId = authorHref.match(/^\/space\/(\d+)/)?.[1] || '';
    if (!ownId || authorId !== ownId) return null;
    // 帖子里必须有指向本贴的开奖链接
    const parsed = luckyCurrentDraw();
    if (!parsed || parsed.postId !== postId) return null;
    // 还没到开奖时间：没有名单可公布，不显示按钮
    if (!luckyNotifyRevealed(parsed)) return null;
    // 标题已经标记过【已开奖】→ 视为已公布
    if (/[【\[]\s*(?:已开奖|开奖)\s*[】\]]/.test(luckyAnnounceTargetTitle())) return null;
    // 本地已记录且正文已 @ 全部中奖人 → 已公布
    const record = luckyNotifyRecords()[postId];
    const winners = luckyNotifyWinners(record);
    if (winners && winners.length && Number(record.announced) === winners.length) return null;
    return { postId, record, winners, parsed, firstFloor };
  }

  // 拿中奖名单：本地有就用本地的，没有就现拉（首次点击时）
  async function resolveLuckyAnnounceWinners(context) {
    const cached = luckyNotifyWinners(context.record);
    if (cached && cached.length) return cached;
    const source = { ...(context.record || context.parsed) };
    if (!Number(source.time)) return null;
    return luckyNotifyReadWinners({ ...source, postId: context.postId });
  }

  function renderLuckyAnnounceButton() {
    if (!luckyNotifyTopFrame()) return;
    const existing = document.querySelector('[data-nsx-lucky-announce]');
    const context = featureEnabled('luckyNotify') ? luckyAnnounceContext() : null;
    if (!context) {
      existing?.remove();
      return;
    }
    const floorLink = context.firstFloor.querySelector('.floor-link[href="#0"]');
    if (!floorLink) return;
    if (existing?.nextElementSibling === floorLink) return;
    existing?.remove();
    ensureLuckyNotifyStyles();
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'nsx-lucky-announce-button';
    button.setAttribute('data-nsx-lucky-announce', '');
    button.textContent = LUCKY_ANNOUNCE_BUTTON;
    button.title = `把标题改成【${LUCKY_ANNOUNCE_STATUS}】并把中奖名单写进正文`;
    floorLink.before(button);
  }

  // 从弹窗跨页面跳过来：URL 带 nsx-lucky-announce=1，落地后自动执行
  function runLuckyAnnounceFromUrl() {
    if (luckyAnnounceRunning) return;
    const params = new URLSearchParams(location.search);
    if (params.get('nsx-lucky-announce') !== '1') return;
    const postId = currentPostId();
    if (!postId) return;
    const record = luckyNotifyRecords()[postId];
    const winners = luckyNotifyWinners(record);
    if (!record || !winners || !winners.length) return;
    // 先把标记从 URL 清掉再执行：成功后 runLuckyAnnounce 会 location.reload()，
    // 若标记还在，重载后会再次触发，形成循环
    params.delete('nsx-lucky-announce');
    const rest = params.toString();
    try {
      history.replaceState(null, '', rest ? `${location.pathname}?${rest}${location.hash}` : `${location.pathname}${location.hash}`);
    } catch (_) { /* 测试环境不支持时忽略 */ }
    // 楼层可能稍后才渲染出来，等一下再执行
    waitForElement(luckyFirstFloor, 8000).then((firstFloor) => {
      if (!firstFloor) {
        showLuckyNotice('页面还没加载完成，开奖公告没有执行；请刷新后重试。', { sticky: true, tone: 'error' });
        return;
      }
      return runLuckyAnnounce(record, winners);
    });
  }

  function installLuckyAnnounceRuntime() {
    const pageWindow = typeof unsafeWindow === 'undefined' ? window : unsafeWindow;
    if (pageWindow[LUCKY_ANNOUNCE_RUNTIME_KEY]) return;
    pageWindow[LUCKY_ANNOUNCE_RUNTIME_KEY] = true;
    document.addEventListener('click', (event) => {
      const modalButton = event.target.closest('[data-nsx-lucky-announce-post]');
      if (modalButton) {
        event.preventDefault();
        event.stopPropagation();
        if (modalButton.disabled) return;
        const postId = modalButton.getAttribute('data-nsx-lucky-announce-post');
        const record = luckyNotifyRecords()[postId];
        const winners = luckyNotifyWinners(record);
        if (!record || !winners || !winners.length) return;
        // 静默编辑依赖当前页面里的楼主编辑入口；跨页面时先带标记跳过去，落地后自动执行
        if (String(record.postId) !== currentPostId()) {
          const target = new URL(`/post-${record.postId}-1`, location.origin);
          target.searchParams.set('nsx-lucky-announce', '1');
          location.assign(target);
          return;
        }
        modalButton.disabled = true;
        const label = modalButton.textContent;
        modalButton.textContent = '处理中…';
        runLuckyAnnounce(record, winners).then((ok) => {
          modalButton.textContent = ok ? '已公布' : label;
          if (!ok) modalButton.disabled = false;
          if (ok) {
            const modal = luckyNotifyModal('own');
            if (modal) modal.querySelector('[data-nsx-lucky-notify-list]').innerHTML = luckyNotifyListMarkup('own');
          }
          renderLuckyNotifyEntries();
        });
        return;
      }
      const button = event.target.closest('[data-nsx-lucky-announce]');
      if (!button) return;
      event.preventDefault();
      event.stopPropagation();
      if (button.dataset.nsxLuckyBusy) return;
      const context = luckyAnnounceContext();
      if (!context) return;
      button.dataset.nsxLuckyBusy = '1';
      button.textContent = '处理中…';
      resolveLuckyAnnounceWinners(context).then((winners) => {
        if (!winners || !winners.length) {
          delete button.dataset.nsxLuckyBusy;
          button.textContent = LUCKY_ANNOUNCE_BUTTON;
          showLuckyNotice('还没拿到中奖名单，请确认已到开奖时间后重试。', { sticky: true, tone: 'error' });
          return null;
        }
        return runLuckyAnnounce({ ...(context.record || context.parsed), postId: context.postId }, winners);
      }).then((ok) => {
        if (ok === null) return;
        delete button.dataset.nsxLuckyBusy;
        renderLuckyNotifyEntries();
        if (ok) renderLuckyAnnounceButton();
        else button.textContent = LUCKY_ANNOUNCE_BUTTON;
      });
    });
  }

  function luckyTriggerMarkup() {
    return '<button type="button" class="nsx-lucky-trigger" data-nsx-lucky-trigger aria-haspopup="dialog" aria-expanded="false"><span aria-hidden="true">🎁</span><b data-nsx-lucky-trigger-label>抽奖配置</b></button>';
  }

  function luckyDialogMarkup() {
    const reply = LUCKY_REPLY_OPTIONS.map(([value, label], index) => `<label class="nsx-lucky-option"><input type="radio" name="luckyReply" value="${value}"${index === 0 ? ' checked' : ''}><span>${escapeHtml(label)}</span></label>`).join('');
    const interactions = LUCKY_INTERACTION_OPTIONS.map(([value, label]) => `<label class="nsx-lucky-option"><input type="checkbox" name="luckyInteraction" value="${value}"><span>${escapeHtml(label)}</span></label>`).join('');
    const positions = LUCKY_POSITION_OPTIONS.map(([value, label], index) => `<label class="nsx-lucky-option"><input type="radio" name="luckyPosition" value="${value}"${index === 0 ? ' checked' : ''}><span>${escapeHtml(label)}</span></label>`).join('');
    return `<div class="nsx-lucky-modal" data-nsx-lucky-modal aria-hidden="true">
      <section class="nsx-lucky-dialog" role="dialog" aria-modal="true" aria-label="抽奖设置">
        <header class="nsx-lucky-head"><div class="nsx-lucky-head-copy"><div class="nsx-lucky-head-title"><h3>抽奖配置</h3></div></div><button type="button" class="nsx-lucky-close" data-nsx-lucky-action="close" aria-label="关闭抽奖配置"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/></svg></button></header>
        <div class="nsx-lucky-body">
          <div class="nsx-lucky-form">
          <section class="nsx-lucky-section">
            <h4>抽奖信息</h4>
            <div class="nsx-lucky-grid nsx-lucky-time-row">
              <label class="nsx-lucky-field"><span class="nsx-lucky-label-row">开奖时间<em class="nsx-lucky-countdown" data-nsx-lucky-countdown></em></span><input type="datetime-local" name="luckyTime" step="60" data-nsx-lucky-time></label>
              <label class="nsx-lucky-field"><span>奖品数量</span><input type="number" name="luckyCount" min="1" step="1" inputmode="numeric" value="1"></label>
              <label class="nsx-lucky-field"><span>起始楼层</span><input type="number" name="luckyStart" min="0" step="1" inputmode="numeric" value="1"></label>
            </div>
            <label class="nsx-lucky-option nsx-lucky-dedupe"><input type="checkbox" name="luckyDedupe" checked><span>楼层去重（同一用户只算一次）</span></label>
          </section>
          <section class="nsx-lucky-section">
            <h4>参与方式</h4>
            <div class="nsx-lucky-group"><span class="nsx-lucky-group-label">回复内容</span><div class="nsx-lucky-options">${reply}</div><input class="nsx-lucky-extra" data-nsx-lucky-reply-text placeholder="回复需要包含的文字" hidden></div>
            <div class="nsx-lucky-group"><span class="nsx-lucky-group-label">互动（与回复是且的关系）</span><div class="nsx-lucky-options">${interactions}<span class="nsx-lucky-interaction-note"><a href="https://www.nodeseek.com/post-815077-1" target="_blank" rel="noopener noreferrer">版规明确允许抽奖贴要点赞，不允许要鸡腿</a></span></div></div>
            <p class="nsx-lucky-hint">NodeSeek 的抽奖工具仅按楼层计算，点赞和回复内容只能写进说明，需要自行核对</p>
            <label class="nsx-lucky-option nsx-lucky-fallback" hidden><input type="checkbox" data-nsx-lucky-fallback checked><span>不满足条件时顺延至下一位</span></label>
          </section>
          </div>
          <aside class="nsx-lucky-preview-panel">
            <section class="nsx-lucky-panel-block">
              <h4>正文回写</h4>
              <div class="nsx-lucky-grid nsx-lucky-writeback-row">
                <div class="nsx-lucky-field"><span>写入位置</span><div class="nsx-lucky-options">${positions}</div></div>
                <div class="nsx-lucky-field"><span>显示信息</span><div class="nsx-lucky-options"><label class="nsx-lucky-option"><input type="checkbox" data-nsx-lucky-show="participation" checked><span>参与方式</span></label><label class="nsx-lucky-option"><input type="checkbox" data-nsx-lucky-show="time" checked><span>开奖时间</span></label><label class="nsx-lucky-option"><input type="checkbox" data-nsx-lucky-show="count" checked><span>中奖人数</span></label></div></div>
                <label class="nsx-lucky-field nsx-lucky-wide"><span>标题</span><input name="luckyHeading" value="${escapeHtml(LUCKY_DEFAULT_HEADING)}" placeholder="支持 Markdown，留空则不写标题"></label>
              </div>
            </section>
            <section class="nsx-lucky-panel-block">
              <h4>写进正文的内容</h4>
              <pre class="nsx-lucky-preview" data-nsx-lucky-preview></pre>
              <p class="nsx-lucky-hint">预览里的 __POST_ID__ 是占位：保存后整块会插入正文，帖子发布时自动换成真实帖子 ID。</p>
            </section>
          </aside>
        </div>
        <footer class="nsx-lucky-foot">
          <span class="nsx-lucky-foot-hint">只对当前页面这一次发布生效；保存即插入正文，发布后自动替换帖子 ID</span>
          <span class="nsx-lucky-status" data-nsx-lucky-status role="status"></span>
          <button type="button" data-nsx-lucky-action="close">取消</button>
          <button type="button" class="nsx-lucky-primary" data-nsx-lucky-action="save">保存本次抽奖</button>
        </footer>
      </section>
    </div>
    <div class="nsx-lucky-confirm" data-nsx-lucky-confirm>
      <section class="nsx-lucky-dialog nsx-lucky-confirm-dialog" role="dialog" aria-modal="true" aria-label="正文里已有抽奖模板">
        <header class="nsx-lucky-head"><div><h3>抽奖配置冲突</h3></div><button type="button" class="nsx-lucky-close" data-nsx-lucky-action="confirm-cancel" aria-label="关闭确认弹窗"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/></svg></button></header>
        <div class="nsx-lucky-confirm-body"><p>原有抽奖配置被手改动过，请确认生成策略</p></div>
        <footer class="nsx-lucky-foot"><span class="nsx-lucky-status"></span><button type="button" data-nsx-lucky-action="confirm-cancel">取消</button><button type="button" data-nsx-lucky-action="confirm-keep">保留编辑器内容</button><button type="button" class="nsx-lucky-primary" data-nsx-lucky-action="confirm-overwrite">强制覆盖</button></footer>
      </section>
    </div>`;
  }

  function luckyStyles() {
    return `
      .nsx-lucky-trigger{display:inline-flex;align-items:center;gap:4px;margin:0 0 0 8px;padding:3px 8px;border:1px solid var(--nsxlk-accent);border-radius:5px;background:var(--nsxlk-accent-soft);color:var(--nsxlk-accent-ink);font:600 13px/1.25 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;white-space:nowrap;vertical-align:middle;cursor:pointer}
      .nsx-lucky-trigger:hover{border-color:var(--nsxlk-accent-hover);background:var(--nsxlk-accent);color:var(--nsxlk-on-accent)}
      .nsx-lucky-trigger[data-nsx-lucky-armed]{border-color:var(--nsxlk-accent);background:var(--nsxlk-accent);color:var(--nsxlk-on-accent)}
      .nsx-lucky-trigger[data-nsx-lucky-armed]:hover{border-color:var(--nsxlk-accent-hover);background:var(--nsxlk-accent-hover)}
      .nsx-lucky-dialog{display:flex;flex-direction:column;width:min(960px,100%);min-width:0;max-width:100%;max-height:min(660px,92vh);overflow:hidden;border-radius:12px;background:var(--nsxlk-surface);color:var(--nsxlk-ink);font:14px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;box-shadow:0 20px 48px var(--nsxlk-shadow-soft-8)}
      .nsx-lucky-dialog input,.nsx-lucky-dialog pre{max-width:100%}
      .nsx-lucky-close{display:grid;place-items:center;width:28px;height:28px;margin:0;padding:0;border:0;border-radius:50%;background:transparent;color:var(--nsxlk-dim);cursor:pointer}
      .nsx-lucky-close:hover{background:var(--nsxlk-hover-bg);color:var(--nsxlk-ink)}
      .nsx-lucky-body{display:grid;flex:1 1 auto;min-height:0;overflow:hidden;grid-template-columns:minmax(0,1fr) minmax(320px,1.05fr)}
      .nsx-lucky-form{min-width:0;overflow-y:auto;overscroll-behavior:contain;padding:4px 18px 12px}
      .nsx-lucky-preview-panel{min-width:0;overflow-y:auto;overscroll-behavior:contain;padding:14px 18px;border-left:1px solid var(--nsxlk-line-soft);background:var(--nsxlk-sunken)}
      .nsx-lucky-panel-block{padding:12px 0;border-bottom:1px solid var(--nsxlk-line-soft)}
      .nsx-lucky-panel-block:first-child{padding-top:0}
      .nsx-lucky-panel-block:last-child{padding-bottom:0;border-bottom:0}
      .nsx-lucky-panel-block h4{margin:0 0 8px;font-size:14px}
      .nsx-lucky-section{padding:12px 0;border-bottom:1px solid var(--nsxlk-line-soft)}
      .nsx-lucky-section:last-of-type{border-bottom:0}
      .nsx-lucky-section h4{margin:0 0 8px;font-size:14px}
      .nsx-lucky-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px 12px}
      .nsx-lucky-time-row{grid-template-columns:1.4fr minmax(0,1fr) minmax(0,1fr)}
      .nsx-lucky-writeback-row{grid-template-columns:2fr 3fr}
      .nsx-lucky-wide{grid-column:1/-1}
      .nsx-lucky-field{display:grid;gap:5px;min-width:0}
      .nsx-lucky-field>span,.nsx-lucky-group-label{color:var(--nsxlk-ink-soft);font-size:14px}
      .nsx-lucky-label-row{display:flex;align-items:baseline;gap:8px;min-width:0}
      /* 剩余时间推到这一行最右边 */
      .nsx-lucky-countdown{margin-left:auto;font-style:normal;color:var(--nsxlk-accent-ink-5);font-size:12px;white-space:nowrap}
      .nsx-lucky-countdown:empty{display:none}
      .nsx-lucky-dialog input[type="datetime-local"],.nsx-lucky-dialog input[type="number"],.nsx-lucky-dialog input[type="text"],.nsx-lucky-dialog input[type="search"],.nsx-lucky-dialog input:not([type]){width:100%;min-width:0;padding:8px 9px;border:1px solid var(--nsxlk-line-strong);border-radius:7px;background:var(--nsxlk-surface);color:var(--nsxlk-ink);font:inherit;outline:none}
      .nsx-lucky-dialog input:focus{border-color:var(--nsxlk-accent);box-shadow:0 0 0 3px var(--nsxlk-accent-ring)}
      .nsx-lucky-options{display:flex;flex-wrap:wrap;gap:8px;margin-top:5px}
      .nsx-lucky-option{display:inline-flex;align-items:center;gap:6px;color:var(--nsxlk-ink-soft-2);cursor:pointer}
      .nsx-lucky-dialog .nsx-lucky-option input{flex:none;width:15px;height:15px;margin:0;padding:0;border:1px solid var(--nsxlk-input-line);border-radius:4px;background:var(--nsxlk-surface);box-shadow:none;outline:none;appearance:none;-webkit-appearance:none;cursor:pointer}
      .nsx-lucky-dialog .nsx-lucky-option input[type="radio"]{border-radius:50%}
      .nsx-lucky-dialog .nsx-lucky-option input:checked{border-color:var(--nsxlk-accent);outline:none;box-shadow:none}
      .nsx-lucky-dialog .nsx-lucky-option input[type="radio"]:checked{border:5px solid var(--nsxlk-accent);background:var(--nsxlk-surface)}
      .nsx-lucky-dialog .nsx-lucky-option input[type="checkbox"]:checked{background:var(--nsxlk-accent) center/11px 11px no-repeat url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M20 6L9 17l-5-5' fill='none' stroke='%23fff' stroke-width='3.6' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E")}
      .nsx-lucky-dialog .nsx-lucky-option input:focus,.nsx-lucky-dialog .nsx-lucky-option input:focus-visible,.nsx-lucky-dialog .nsx-lucky-option input:active{outline:none;box-shadow:none}
      .nsx-lucky-option[hidden],.nsx-lucky-extra[hidden]{display:none}
      .nsx-lucky-group{margin-top:10px}
      .nsx-lucky-extra{margin-top:7px}
      .nsx-lucky-dedupe{margin-top:10px}
      .nsx-lucky-fallback{margin-top:10px}
      .nsx-lucky-interaction-note{align-self:center;color:var(--nsxlk-muted);font-size:12px;line-height:1.5}
      .nsx-lucky-interaction-note a{color:var(--nsxlk-info-ink);text-decoration:underline;text-underline-offset:2px}
      .nsx-lucky-interaction-note a:hover{color:var(--nsxlk-info)}
      .nsx-lucky-hint{margin:8px 0 0;color:var(--nsxlk-muted);font-size:12px;line-height:1.6}
      .nsx-lucky-preview{margin:0;padding:10px 12px;border:1px solid var(--nsxlk-line-soft-4);border-radius:8px;background:var(--nsxlk-surface);color:var(--nsxlk-ink-soft-4);font:12px/1.6 ui-monospace,SFMono-Regular,Menlo,monospace;white-space:pre-wrap;word-break:break-all}
      .nsx-lucky-preview-panel .nsx-lucky-hint{margin-top:8px}
      @media (max-width:760px){.nsx-lucky-dialog{width:min(560px,100%)}.nsx-lucky-body{grid-template-columns:1fr;overflow-y:auto}.nsx-lucky-form,.nsx-lucky-preview-panel{overflow:visible;padding:4px 18px}.nsx-lucky-preview-panel{border-top:1px solid var(--nsxlk-line-soft);border-left:0;background:transparent}}
      .nsx-lucky-foot{display:flex;align-items:center;gap:8px;padding:12px 18px;border-top:1px solid var(--nsxlk-line);background:var(--nsxlk-surface)}
      .nsx-lucky-foot button{margin:0;padding:8px 11px;border:1px solid var(--nsxlk-line-strong);border-radius:7px;background:var(--nsxlk-surface);color:var(--nsxlk-ink-soft-2);font:inherit;cursor:pointer}
      .nsx-lucky-foot button:hover{border-color:var(--nsxlk-accent);color:var(--nsxlk-accent-ink-2)}
      .nsx-lucky-foot button.nsx-lucky-primary{border-color:var(--nsxlk-accent);background:var(--nsxlk-accent);color:var(--nsxlk-on-accent)}
      .nsx-lucky-foot button.nsx-lucky-primary:hover{background:var(--nsxlk-accent-hover-3);border-color:var(--nsxlk-accent-hover-3)}
      .nsx-lucky-foot .nsx-lucky-status{flex:0 0 auto;color:var(--nsxlk-danger-ink);font-size:12px}
      .nsx-lucky-foot-hint{flex:1 1 auto;min-width:0;color:var(--nsxlk-muted);font-size:12px;line-height:1.5}
      .nsx-lucky-notice{position:fixed;z-index:100001;right:18px;bottom:18px;display:none;max-width:min(420px,92vw);padding:12px 14px;border:1px solid var(--nsxlk-line-strong);border-radius:10px;background:var(--nsxlk-surface);color:var(--nsxlk-ink);font:13px/1.6 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;box-shadow:0 12px 30px var(--nsxlk-shadow-soft-9)}
      .nsx-lucky-notice.is-open{display:block}
      .nsx-lucky-notice[data-nsx-lucky-tone="success"]{border-color:var(--nsxlk-notice-ok-line);background:var(--nsxlk-notice-ok-bg)}
      .nsx-lucky-notice[data-nsx-lucky-tone="error"]{border-color:var(--nsxlk-danger-line-3);background:var(--nsxlk-notice-err-bg)}
      .nsx-lucky-notice p{margin:0}
      .nsx-lucky-notice code{display:block;margin-top:6px;padding:6px 8px;border-radius:6px;background:var(--nsxlk-inset);color:var(--nsxlk-ink-soft-4);font:12px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace;word-break:break-all}
      .nsx-lucky-notice-actions{display:flex;justify-content:flex-end;gap:8px;margin-top:8px}
      .nsx-lucky-notice-actions button{margin:0;padding:5px 9px;border:1px solid var(--nsxlk-line-strong);border-radius:6px;background:var(--nsxlk-surface);color:var(--nsxlk-ink-soft-2);font:inherit;font-size:12px;cursor:pointer}
      .nsx-lucky-notice-actions button:hover{border-color:var(--nsxlk-accent);color:var(--nsxlk-accent-ink-2)}
      .nsx-lucky-confirm{position:fixed;z-index:100001;inset:0;display:none;align-items:center;justify-content:center;padding:24px;background:var(--nsxlk-scrim-3)}
      .nsx-lucky-confirm.is-open{display:flex}
      .nsx-lucky-confirm .nsx-lucky-dialog{width:min(460px,100%);max-height:min(440px,84vh)}
      .nsx-lucky-confirm-body{padding:16px 18px 20px;color:var(--nsxlk-ink-soft);font-size:14px;line-height:1.8}
      .nsx-lucky-confirm-body p{margin:0}
    `;
  }

            /* ===== 参与历史持久化 & 列表页标记（带内存缓存） ===== */
            function readJoined() {
                if (joinedCache) return joinedCache;
                try {
                    const raw = JSON.parse(localStorage.getItem(LUCKY_JOINED_KEY) || '{}');
                    joinedCache = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
                } catch { joinedCache = {}; }
                return joinedCache;
            }
            function writeJoined(map) {
                // 最多保留最近 600 条，避免无限膨胀
                const keys = Object.keys(map);
                if (keys.length > 600) {
                    keys.sort((a, b) => Number(map[b]?.at || 0) - Number(map[a]?.at || 0));
                    const keep = new Set(keys.slice(0, 600));
                    for (const k of keys) if (!keep.has(k)) delete map[k];
                }
                joinedCache = map;
                try { localStorage.setItem(LUCKY_JOINED_KEY, JSON.stringify(map)); } catch {}
            }
            function rememberJoined(draw) {
                if (!draw || !/^\d+$/.test(String(draw.postId))) return;
                const id = String(draw.postId);
                const map = readJoined();
                const prev = map[id] || {};
                const nextCount = Number(draw.count);
                const nextStart = Number(draw.start);
                const nextTitle = String(draw.title || '').trim();
                map[id] = {
                    ...prev,
                    time: luckyNormalizeTimestamp(draw.time) || Number(prev.time) || 0,
                    count: Number.isFinite(nextCount) && nextCount > 0 ? nextCount : (Number(prev.count) || 1),
                    start: Number.isFinite(nextStart) && nextStart >= 0 ? nextStart : (Number.isFinite(Number(prev.start)) ? Number(prev.start) : 1),
                    dedupe: draw.dedupe !== undefined ? draw.dedupe !== false : (prev.dedupe !== false),
                    title: nextTitle || prev.title || '',
                    at: Number(prev.at) || Date.now(),
                    won: prev.won === true || draw.won === true,
                    hiddenInModal: false,
                };
                writeJoined(map);
            }
            function markJoinedChecked(postId, won, winners = null) {
                const id = String(postId || '');
                const map = readJoined();
                if (!map[id]) return;
                map[id].checked = true;
                map[id].won = Boolean(won);
                if (Array.isArray(winners)) map[id].wonCount = winners.length;
                map[id].at = map[id].at || Date.now();
                writeJoined(map);
            }
            function previousJoinedParticipated(postId) {
                return Boolean(readJoined()[String(postId || '')]);
            }

            /* ===== 同步我的历史回帖（覆盖升级前回复、多页长帖、快捷回复） ===== */
            function repliedStorageKey() {
                const uid = String(currentNodeSeekUserId() || '');
                return uid ? `${LUCKY_REPLIED_PREFIX}${uid}` : '';
            }
            function repliedSyncKey() {
                const uid = String(currentNodeSeekUserId() || '');
                return uid ? `${LUCKY_REPLIED_SYNC_PREFIX}${uid}` : '';
            }
            function readRepliedPosts() {
                const key = repliedStorageKey();
                if (!key) return {};
                if (repliedCache.key === key && repliedCache.data) return repliedCache.data;
                let data = {};
                try {
                    const raw = JSON.parse(localStorage.getItem(key) || '{}');
                    data = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
                } catch { data = {}; }
                repliedCache = { key, data };
                return data;
            }
            function writeRepliedPosts(map) {
                const key = repliedStorageKey();
                if (!key) return;
                const keys = Object.keys(map);
                if (keys.length > 5000) {
                    keys.sort((a, b) => Number(b) - Number(a));
                    const keep = new Set(keys.slice(0, 5000));
                    for (const k of keys) if (!keep.has(k)) delete map[k];
                }
                repliedCache = { key, data: map };
                try { localStorage.setItem(key, JSON.stringify(map)); } catch {}
            }
            function recordRepliedPostId(postId) {
                const id = String(postId || '').trim();
                if (!/^\d+$/.test(id)) return false;
                const map = readRepliedPosts();
                if (map[id]) return false;
                map[id] = 1;
                writeRepliedPosts(map);
                return true;
            }
            function mergeRepliedFromPayload(payload) {
                if (!payload?.success || !Array.isArray(payload.comments)) return { changed: false, allKnown: true, empty: true };
                if (!payload.comments.length) return { changed: false, allKnown: true, empty: true };
                const map = readRepliedPosts();
                let changed = false;
                let allKnown = true;
                for (const c of payload.comments) {
                    const pid = Number(c?.post_id);
                    if (!Number.isInteger(pid) || pid <= 0) continue;
                    const key = String(pid);
                    if (!map[key]) {
                        map[key] = 1;
                        changed = true;
                        allKnown = false;
                    }
                }
                if (changed) writeRepliedPosts(map);
                return { changed, allKnown, empty: false };
            }
            function readProbeCache() {
                if (probeCacheMem) return probeCacheMem;
                try {
                    const raw = JSON.parse(localStorage.getItem(LUCKY_PROBE_KEY) || '{}');
                    probeCacheMem = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
                } catch { probeCacheMem = {}; }
                return probeCacheMem;
            }
            function writeProbeCache(cache) {
                const keys = Object.keys(cache);
                if (keys.length > 1000) {
                    keys.sort((a, b) => Number(cache[b]?.at || 0) - Number(cache[a]?.at || 0));
                    const keep = new Set(keys.slice(0, 1000));
                    for (const k of keys) if (!keep.has(k)) delete cache[k];
                }
                probeCacheMem = cache;
                try { localStorage.setItem(LUCKY_PROBE_KEY, JSON.stringify(cache)); } catch {}
            }

            let syncingRepliedHistory = false;
            async function syncRepliedPostsHistory(force = false) {
                if (syncingRepliedHistory) return;
                const uid = String(currentNodeSeekUserId() || '');
                const syncKey = repliedSyncKey();
                if (!uid || !syncKey) return;
                const lastSync = Number(localStorage.getItem(syncKey) || 0);
                if (!force && lastSync && Date.now() - lastSync < LUCKY_REPLIED_SYNC_COOLDOWN_MS) return;
                syncingRepliedHistory = true;
                try {
                    const maxPages = lastSync ? 5 : 10;
                    let anyChanged = false;
                    for (let page = 1; page <= maxPages; page += 1) {
                        const res = await fetch(`/api/content/list-comments?uid=${encodeURIComponent(uid)}&page=${page}`, { credentials: 'same-origin' });
                        if (!res.ok) break;
                        const payload = await res.json().catch(() => null);
                        const { changed, allKnown, empty } = mergeRepliedFromPayload(payload);
                        if (changed) anyChanged = true;
                        if (empty || (lastSync && allKnown)) break;
                        await new Promise(r => setTimeout(r, 120));
                    }
                    try { localStorage.setItem(syncKey, String(Date.now())); } catch {}
                    if (anyChanged || !lastSync) {
                        syncParticipationFromDom();
                        renderLuckyListBadges();
                    }
                } catch {} finally {
                    syncingRepliedHistory = false;
                }
            }

            const probeQueue = [];
            const probeQueuedSet = new Set();
            let probeActiveCount = 0;
            function enqueueLuckyDrawProbe(postId) {
                const id = String(postId || '').trim();
                if (!/^\d+$/.test(id) || probeQueuedSet.has(id)) return;
                if (probeQueue.length + probeActiveCount >= 24) return;
                probeQueuedSet.add(id);
                probeQueue.push(id);
                drainLuckyDrawProbes();
            }
            function drainLuckyDrawProbes() {
                while (probeActiveCount < 2 && probeQueue.length > 0) {
                    const id = probeQueue.shift();
                    probeActiveCount += 1;
                    (async () => {
                        try {
                            const result = await luckyFetchDrawFromPostPage(id, true);
                            if (result.ok) {
                                const cache = readProbeCache();
                                const ownId = String(currentNodeSeekUserId() || '');
                                const isOwn = Boolean(ownId && result.opUid && String(result.opUid) === ownId);
                                if (result.draw && !isOwn) {
                                    cache[id] = { hasDraw: true, draw: result.draw, at: Date.now() };
                                    writeProbeCache(cache);
                                    rememberJoined(result.draw);
                                    if (Number(result.draw.time) > Date.now()) recordParticipation(result.draw);
                                    renderLuckyListBadges();
                                } else {
                                    cache[id] = { hasDraw: false, own: isOwn, at: Date.now() };
                                    writeProbeCache(cache);
                                }
                            }
                        } catch {} finally {
                            await new Promise(r => setTimeout(r, 120));
                            probeActiveCount -= 1;
                            drainLuckyDrawProbes();
                        }
                    })();
                }
            }

            // 页面里已经能看到我在本抽奖帖的回帖（或历史回帖 API 已确认）时，自动补记参与
            let syncingDomParticipation = false;
            function syncParticipationFromDom() {
                if (syncingDomParticipation || !currentPostId() || document.querySelector('#mde-title')) return;
                const draw = luckyDrawForReply();
                if (!draw || luckyIsOwnDraw()) return;
                const ownId = String(currentNodeSeekUserId() || '');
                if (!ownId) return;
                let replied = Boolean(readRepliedPosts()[String(currentPostId())]);
                const pd = pageWindow.__config__?.postData;
                if (!replied && pd && String(pd.postId || '') === String(currentPostId()) && Array.isArray(pd.comments)) {
                    replied = pd.comments.some(c => Number(c?.floorIndex) > 0 && String(c?.poster?.uid || '') === ownId);
                }
                if (!replied) {
                    for (const item of document.querySelectorAll('.content-item')) {
                        const fl = item.querySelector('.floor-link')?.getAttribute('href') || '';
                        if (!fl || fl === '#0') continue;
                        const a = item.querySelector('a.author-name[href^="/space/"], a[href^="/space/"]');
                        const uid = (a?.getAttribute('href') || '').match(/\/space\/(\d+)/)?.[1];
                        if (uid === ownId) { replied = true; break; }
                    }
                }
                if (!replied) return;
                const title = currentPostTitle();
                const withTitle = title && !draw.title ? { ...draw, title } : draw;
                recordRepliedPostId(currentPostId());
                if (Number(withTitle.time) > Date.now()) recordParticipation(withTitle);
                rememberJoined(withTitle);
            }

            // 挂钩 fetch（页面上下文 + 脚本沙箱上下文）：捕获 new-comment 成功响应与 list-comments 响应
            (function installNewCommentListener() {
                const wrapFetch = target => {
                    try {
                        const origFetch = target?.fetch;
                        if (typeof origFetch !== 'function' || origFetch.__nsxLuckyWrapped) return;
                        const wrapped = function(...args) {
                            const res = origFetch.apply(this, args);
                            try {
                                const req = args[0];
                                const url = typeof req === 'string' || req instanceof URL ? String(req) : req?.url;
                                const opts = args[1] || {};
                                const method = String(opts.method || (req && req.method) || 'GET').toUpperCase();
                                if (url && String(url).includes('/api/content/new-comment') && method === 'POST') {
                                    Promise.resolve(res).then(r => r.clone().json()).then(j => {
                                        if (j?.success) {
                                            const pid = currentPostId();
                                            let bodyPostId = '';
                                            try {
                                                const body = opts.body;
                                                if (typeof body === 'string') bodyPostId = String(JSON.parse(body)?.postId || '');
                                            } catch {}
                                            const targetPid = bodyPostId || pid;
                                            if (targetPid) recordRepliedPostId(targetPid);
                                            const draw = targetPid && targetPid === pid ? luckyDrawForReply() : null;
                                            if (draw && !luckyIsOwnDraw()) {
                                                if (Number(draw.time) > Date.now()) recordParticipation(draw);
                                                rememberJoined(draw);
                                                renderLuckyListBadges();
                                            } else if (targetPid) {
                                                enqueueLuckyDrawProbe(targetPid);
                                            }
                                        }
                                    }).catch(() => {});
                                } else if (url && String(url).includes('/api/content/list-comments') && method === 'GET') {
                                    const reqUrl = new URL(url, location.href);
                                    const ownId = String(currentNodeSeekUserId() || '');
                                    if (ownId && reqUrl.searchParams.get('uid') === ownId) {
                                        Promise.resolve(res).then(r => r.clone().json()).then(payload => {
                                            const { changed } = mergeRepliedFromPayload(payload);
                                            if (changed) {
                                                syncParticipationFromDom();
                                                renderLuckyListBadges();
                                            }
                                        }).catch(() => {});
                                    }
                                }
                            } catch {}
                            return res;
                        };
                        wrapped.__nsxLuckyWrapped = true;
                        target.fetch = wrapped;
                    } catch {}
                };
                wrapFetch(pageWindow);
                if (typeof window !== 'undefined' && window !== pageWindow) wrapFetch(window);
            })();

            function listBadgeFor(postId, joinedMap = readJoined(), liveMap = luckyNotifyRecords(), ownId = String(currentNodeSeekUserId() || '')) {
                const id = String(postId);
                const joined = joinedMap[id];
                const live = liveMap[id];
                const participated = Boolean(joined) || live?.participated === true;
                if (!participated) return null;
                // 已中奖：结合持久化 won 标记或当前记录里的 winners 名单
                const winners = luckyNotifyWinners(live);
                const wonNow = Boolean(winners) && winners.some(w => String(w.id) === ownId);
                const t = luckyNormalizeTimestamp(joined?.time || live?.time || 0);
                const timeTip = t ? ` · ${luckyTimeText(t).slice(5)}` : '';
                if (joined?.won || wonNow) return { kind: 'won', text: '已中奖', tip: `恭喜！你在此抽奖中已中奖${timeTip ? `（开奖${timeTip}）` : ''}` };
                if (t && t + LUCKY_NOTIFY_REVEAL_SLACK <= Date.now()) return { kind: 'done', text: '已参与', tip: `已参与此抽奖 · 已开奖${timeTip ? `（${timeTip.slice(3)}）` : ''}` };
                return { kind: 'active', text: '已参与', tip: `已参与此抽奖${timeTip ? ` · ${timeTip.slice(3)} 开奖` : ''}` };
            }

            // 两阶段读写（先统一读取尺寸，再统一写样式），避免每行触发强制同步重排
            function positionLuckyListBadgesBatch(pairs) {
                if (!pairs.length) return;
                const writes = [];
                for (let i = 0; i < pairs.length; i += 1) {
                    const { item, badge, cat } = pairs[i];
                    if (!cat || !badge || badge.parentElement !== item) continue;
                    const itemRect = item.getBoundingClientRect();
                    const catRect = cat.getBoundingClientRect();
                    if (!itemRect.width || !catRect.width) continue;
                    writes.push({
                        badge,
                        right: `${Math.max(0, Math.round(itemRect.right - catRect.left + 8))}px`,
                        bottom: `${Math.max(0, Math.round(itemRect.bottom - catRect.bottom))}px`,
                    });
                }
                for (let i = 0; i < writes.length; i += 1) {
                    const { badge, right, bottom } = writes[i];
                    if (badge.style.right !== right) badge.style.right = right;
                    if (badge.style.bottom !== bottom) badge.style.bottom = bottom;
                }
            }

            function renderLuckyListBadges() {
                const enabled = ctx.store.get('lucky_list_mark.enabled', true);
                const items = document.querySelectorAll('.post-list-item, .post-list .list-item');
                if (!items.length) return;
                const repliedMap = enabled ? readRepliedPosts() : null;
                const probeCache = enabled ? readProbeCache() : null;
                const joinedMap = enabled ? readJoined() : null;
                const liveMap = enabled ? luckyNotifyRecords() : null;
                const ownId = enabled ? String(currentNodeSeekUserId() || '') : '';
                let joinedTitleDirty = false;
                const posPairs = [];
                const now = Date.now();
                items.forEach(item => {
                    const a = item.querySelector('.post-title a[href*="/post-"]') || item.querySelector('a[href*="/post-"]');
                    const pid = (a?.getAttribute('href') || '').match(/\/post-(\d+)(?:-|$)/)?.[1];
                    const title = a?.textContent?.trim() || '';
                    if (enabled && pid && title && joinedMap[pid] && !joinedMap[pid].title) {
                        joinedMap[pid].title = title;
                        joinedTitleDirty = true;
                    }
                    let info = enabled && pid ? listBadgeFor(pid, joinedMap, liveMap, ownId) : null;
                    if (!info && enabled && pid && repliedMap[pid] && LUCKY_LIST_TITLE_RE.test(title)) {
                        const cached = probeCache[pid];
                        if (cached?.hasDraw && cached.draw) {
                            rememberJoined(title && !cached.draw.title ? { ...cached.draw, title } : cached.draw);
                            info = listBadgeFor(pid, joinedMap, liveMap, ownId);
                        } else if (!cached || (!cached.hasDraw && !cached.own && now - Number(cached.at || 0) > LUCKY_PROBE_NEG_TTL_MS)) {
                            enqueueLuckyDrawProbe(pid);
                        }
                    }
                    const existing = item.querySelector('[data-nsx-lucky-list-badge]');
                    if (!info) { existing?.remove(); return; }
                    const cat = item.querySelector('.post-category');
                    const host = cat ? item : item.querySelector('.post-title');
                    if (!host) return;
                    if (existing && existing.parentElement === host && existing.dataset.kind === info.kind && existing.textContent === info.text) {
                        if (existing.title !== info.tip) existing.title = info.tip;
                        if (cat) posPairs.push({ item, badge: existing, cat });
                        return;
                    }
                    const badge = document.createElement('span');
                    badge.className = 'nsx-lucky-list-badge';
                    badge.setAttribute('data-nsx-lucky-list-badge', '1');
                    badge.dataset.kind = info.kind;
                    badge.textContent = info.text;
                    badge.title = info.tip;
                    existing?.remove();
                    if (cat && getComputedStyle(item).position === 'static') {
                        item.style.position = 'relative';
                    }
                    host.append(badge);
                    if (cat) posPairs.push({ item, badge, cat });
                });
                if (joinedTitleDirty) writeJoined(joinedMap);
                if (posPairs.length) positionLuckyListBadgesBatch(posPairs);
            }

            /* ===== 启动与渲染 ===== */
            injectBaseStyles();
            installLuckyRuntime();
            installLuckyNotifyRuntime();
            installLuckyAnnounceRuntime();

            const refreshUi = () => {
                const isEditor = luckyEditorPage();
                const isPost = Boolean(currentPostId());
                if (isEditor) {
                    renderLuckyTrigger();
                }
                if (luckyArmedConfig()) {
                    runLuckyWriteback();
                }
                showLuckyWritebackResult();
                renderLuckyNotifyEntries();
                if (isPost) {
                    renderLuckyAnnounceButton();
                }
                renderLuckyListBadges();
            };
            refreshUi();
            if (currentPostId()) {
                void resolveCurrentDraw().then(() => {
                    syncParticipationFromDom();
                    renderLuckyListBadges();
                });
            }
            runLuckyNotifyChecks().then(() => renderLuckyListBadges());
            if (ctx.store.get('lucky_list_mark.enabled', true)) void syncRepliedPostsHistory(false);
            runLuckyAnnounceFromUrl();

            let scheduled = false;
            const scheduleRefresh = () => {
                if (scheduled) return;
                scheduled = true;
                setTimeout(() => {
                    scheduled = false;
                    refreshUi();
                    if (currentPostId()) syncParticipationFromDom();
                }, 140);
            };
            const isIgnoredMutationNode = n => {
                if (!n || n.nodeType !== 1) return true;
                if (n.matches?.('[data-nsx-lucky-list-badge], [data-nsx-lucky-notify-modal], [data-nsx-lucky-notify-confirm], [data-nsx-lucky-modal], [data-nsx-lucky-notice]')) return true;
                if (n.closest?.('[data-nsx-lucky-notify-modal], [data-nsx-lucky-notify-confirm], [data-nsx-lucky-modal]')) return true;
                return Boolean(n.querySelector?.('[data-nsx-lucky-list-badge]')) && !n.querySelector?.('.nsx-lucky-modal, .nsx-lucky-dialog, [data-nsx-lucky-notify], [data-nsx-lucky-announce], .post-list-item');
            };
            new MutationObserver(records => {
                for (let i = 0; i < records.length; i += 1) {
                    const r = records[i];
                    if (r.target?.nodeType === 1 && r.target.closest?.('[data-nsx-lucky-notify-modal], [data-nsx-lucky-notify-confirm], [data-nsx-lucky-modal]')) continue;
                    const added = r.addedNodes;
                    for (let j = 0; j < added.length; j += 1) {
                        if (!isIgnoredMutationNode(added[j])) {
                            scheduleRefresh();
                            return;
                        }
                    }
                }
            }).observe(document.body || document.documentElement, { childList: true, subtree: true });

            setInterval(() => {
                if (document.hidden) return;
                runLuckyNotifyChecks().then(() => renderLuckyListBadges());
                if (currentPostId()) syncParticipationFromDom();
            }, 60 * 1000);
            document.addEventListener('visibilitychange', () => {
                if (document.hidden) return;
                runLuckyNotifyChecks().then(() => {
                    renderLuckyListBadges();
                    refreshOpenLuckyNotifyModals();
                });
            });
            window.addEventListener('storage', e => {
                if (e.key === LUCKY_JOINED_KEY) { joinedCache = null; refreshUi(); refreshOpenLuckyNotifyModals(); }
                else if (e.key === repliedStorageKey()) { repliedCache = { key: '', data: null }; refreshUi(); }
                else if (e.key === LUCKY_PROBE_KEY) { probeCacheMem = null; refreshUi(); }
                else if (e.key === LUCKY_RECORDS_KEY) { luckyNotifyRecordsCache = null; refreshUi(); refreshOpenLuckyNotifyModals(); }
            });
            let resizeRaf = 0;
            window.addEventListener('resize', () => {
                if (resizeRaf) return;
                resizeRaf = requestAnimationFrame(() => {
                    resizeRaf = 0;
                    const pairs = [];
                    document.querySelectorAll('.post-list-item').forEach(item => {
                        const badge = item.querySelector(':scope > [data-nsx-lucky-list-badge]');
                        const cat = item.querySelector('.post-category');
                        if (badge && cat) pairs.push({ item, badge, cat });
                    });
                    positionLuckyListBadgesBatch(pairs);
                });
            }, { passive: true });

    registerMenus();
})();
