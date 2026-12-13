// 라이트·다크 테마. 모든 페이지의 <head>에서 (모듈이 아닌) 일반 스크립트로 먼저 실행해, 화면을 그리기 전에
// <html data-theme="light|dark">를 정한다. 그래야 다크 모드 사용자가 새 페이지를 열 때 흰 화면이 번쩍이지 않는다.
// - 사용자가 버튼으로 고른 값은 localStorage에 저장하고, 고른 적이 없으면 기기 설정(prefers-color-scheme)을 따른다.
// - 헤더의 [data-theme-toggle] 버튼은 aria-pressed로 다크 모드가 켜져 있는지 알린다.
// - 다른 탭에서 바꾸면(storage 이벤트) 이 탭도 따라간다. 기기 설정이 바뀌면 직접 고른 적이 없을 때만 따라간다.
(function initTheme(global) {
    'use strict';

    var STORAGE_KEY = 'algo-viz-theme';
    var THEMES = ['light', 'dark'];

    function storage() {
        try {
            return global.localStorage || null;
        } catch (error) {
            return null; // 저장소를 막은 브라우저
        }
    }

    /** 저장된 선택. 없거나 알 수 없는 값이면 null. */
    function readStored() {
        var store = storage();
        if (store === null) return null;
        try {
            var value = store.getItem(STORAGE_KEY);
            return THEMES.indexOf(value) >= 0 ? value : null;
        } catch (error) {
            return null;
        }
    }

    function writeStored(theme) {
        var store = storage();
        if (store === null) return false;
        try {
            store.setItem(STORAGE_KEY, theme);
            return true;
        } catch (error) {
            return false; // 저장 공간이 없어도 이 페이지에서는 바뀐 테마를 쓴다
        }
    }

    function systemQuery() {
        return typeof global.matchMedia === 'function' ? global.matchMedia('(prefers-color-scheme: dark)') : null;
    }

    /** 실제로 쓸 테마: 저장한 선택 → 기기 설정 → 라이트 */
    function resolveTheme() {
        var stored = readStored();
        if (stored !== null) return stored;
        var query = systemQuery();
        return query !== null && query.matches ? 'dark' : 'light';
    }

    function currentTheme() {
        return global.document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
    }

    function syncButtons() {
        var pressed = currentTheme() === 'dark' ? 'true' : 'false';
        var buttons = global.document.querySelectorAll('[data-theme-toggle]');
        for (var i = 0; i < buttons.length; i += 1) buttons[i].setAttribute('aria-pressed', pressed);
    }

    function applyTheme(theme) {
        global.document.documentElement.setAttribute('data-theme', theme === 'dark' ? 'dark' : 'light');
        syncButtons();
    }

    function toggleTheme() {
        var next = currentTheme() === 'dark' ? 'light' : 'dark';
        writeStored(next);
        applyTheme(next);
        return next;
    }

    function bindButtons() {
        var buttons = global.document.querySelectorAll('[data-theme-toggle]');
        for (var i = 0; i < buttons.length; i += 1) {
            if (buttons[i].getAttribute('data-theme-bound') === 'true') continue;
            buttons[i].setAttribute('data-theme-bound', 'true');
            buttons[i].addEventListener('click', toggleTheme);
        }
        syncButtons();
    }

    applyTheme(resolveTheme());

    if (global.document.readyState === 'loading') {
        global.document.addEventListener('DOMContentLoaded', bindButtons);
    } else {
        bindButtons();
    }

    var query = systemQuery();
    if (query !== null && typeof query.addEventListener === 'function') {
        query.addEventListener('change', function onSystemChange() {
            if (readStored() === null) applyTheme(resolveTheme());
        });
    }
    if (typeof global.addEventListener === 'function') {
        global.addEventListener('storage', function onStorage(event) {
            if (event.key === STORAGE_KEY || event.key === null) applyTheme(resolveTheme());
        });
    }

    // 테스트와 다른 스크립트가 쓸 수 있게 공개한다.
    global.siteTheme = { STORAGE_KEY: STORAGE_KEY, resolveTheme: resolveTheme, applyTheme: applyTheme, toggleTheme: toggleTheme, currentTheme: currentTheme };
}(typeof window !== 'undefined' ? window : globalThis));
