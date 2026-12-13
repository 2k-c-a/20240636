// 라이트·다크 테마(theme.js)와 테마 색 변수(CSS)를 검사한다. theme.js는 <head>에서 실행하는 일반 스크립트라 vm으로 실행한다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const WEB_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const SOURCE = readFileSync(join(WEB_ROOT, 'frontend/js/theme.js'), 'utf8');
const CSS_DIR = join(WEB_ROOT, 'frontend/css');
const HTML_DIR = join(WEB_ROOT, 'frontend/html');

function listeners() {
    const map = new Map();
    return {
        add(type, fn) { map.set(type, [...(map.get(type) ?? []), fn]); },
        fire(type, event = {}) { for (const fn of map.get(type) ?? []) fn({ type, ...event }); },
        count(type) { return (map.get(type) ?? []).length; },
    };
}

function makeButton() {
    const attrs = new Map([['aria-pressed', 'false']]);
    const events = listeners();
    return {
        attrs, events,
        getAttribute: (name) => (attrs.has(name) ? attrs.get(name) : null),
        setAttribute: (name, value) => attrs.set(name, String(value)),
        addEventListener: (type, fn) => events.add(type, fn),
        click() { events.fire('click'); },
    };
}

/**
 * 가짜 브라우저에서 theme.js를 실행한다.
 * @param {{stored?: string|null, systemDark?: boolean, readyState?: string, storage?: 'ok'|'throws'|'blocked'|'full', buttons?: number}} [options]
 */
function run({ stored = null, systemDark = false, readyState = 'complete', storage = 'ok', buttons = 1 } = {}) {
    const store = new Map(stored === null ? [] : [['algo-viz-theme', stored]]);
    const htmlAttrs = new Map();
    const docEvents = listeners();
    const winEvents = listeners();
    const mediaEvents = listeners();
    const buttonList = Array.from({ length: buttons }, makeButton);
    const media = { matches: systemDark, addEventListener: (type, fn) => mediaEvents.add(type, fn) };
    const localStorage = {
        getItem: (key) => { if (storage === 'throws') throw new Error('denied'); return store.has(key) ? store.get(key) : null; },
        setItem: (key, value) => { if (storage === 'throws' || storage === 'full') throw new Error('quota'); store.set(key, String(value)); },
    };
    const window = {
        document: {
            readyState,
            documentElement: { getAttribute: (name) => htmlAttrs.get(name) ?? null, setAttribute: (name, value) => htmlAttrs.set(name, String(value)) },
            querySelectorAll: (selector) => (selector === '[data-theme-toggle]' ? buttonList : []),
            addEventListener: (type, fn) => docEvents.add(type, fn),
        },
        matchMedia: (query) => { assert.equal(query, '(prefers-color-scheme: dark)'); return media; },
        addEventListener: (type, fn) => winEvents.add(type, fn),
    };
    if (storage === 'blocked') Object.defineProperty(window, 'localStorage', { get() { throw new Error('SecurityError'); } });
    else window.localStorage = localStorage;
    vm.runInNewContext(SOURCE, { window, globalThis: window });
    return {
        window, store, buttons: buttonList, media, docEvents, winEvents, mediaEvents,
        theme: () => htmlAttrs.get('data-theme'),
        pressed: () => buttonList.map((button) => button.getAttribute('aria-pressed')),
    };
}

test('처음 연 페이지: 저장한 선택이 없으면 기기 설정을 따르고, 버튼의 aria-pressed를 맞춘다', () => {
    const light = run({ systemDark: false });
    assert.equal(light.theme(), 'light');
    assert.deepEqual(light.pressed(), ['false']);
    const dark = run({ systemDark: true, buttons: 2 });
    assert.equal(dark.theme(), 'dark');
    assert.deepEqual(dark.pressed(), ['true', 'true']);
});

test('저장한 선택이 기기 설정보다 우선하고, 알 수 없는 값은 무시한다', () => {
    assert.equal(run({ stored: 'light', systemDark: true }).theme(), 'light');
    assert.equal(run({ stored: 'dark', systemDark: false }).theme(), 'dark');
    assert.equal(run({ stored: 'purple', systemDark: true }).theme(), 'dark');
    assert.equal(run({ stored: 'purple', systemDark: false }).theme(), 'light');
});

test('버튼을 누르면 테마가 바뀌고 저장되며, 다시 누르면 돌아온다', () => {
    const page = run({ systemDark: false });
    page.buttons[0].click();
    assert.equal(page.theme(), 'dark');
    assert.equal(page.store.get('algo-viz-theme'), 'dark');
    assert.deepEqual(page.pressed(), ['true']);
    page.buttons[0].click();
    assert.equal(page.theme(), 'light');
    assert.equal(page.store.get('algo-viz-theme'), 'light');
    assert.deepEqual(page.pressed(), ['false']);
});

test('문서를 읽는 중이면 DOMContentLoaded 뒤에 버튼을 연결하고, 같은 버튼에 두 번 연결하지 않는다', () => {
    const page = run({ readyState: 'loading' });
    assert.equal(page.theme(), 'light', '테마는 그리기 전에 바로 정한다');
    assert.equal(page.buttons[0].events.count('click'), 0);
    page.docEvents.fire('DOMContentLoaded');
    assert.equal(page.buttons[0].events.count('click'), 1);
    page.docEvents.fire('DOMContentLoaded');
    assert.equal(page.buttons[0].events.count('click'), 1, '다시 불러도 한 번만');
});

test('기기 설정이 바뀌면 직접 고른 적이 없을 때만 따라간다', () => {
    const follow = run({ systemDark: false });
    follow.media.matches = true;
    follow.mediaEvents.fire('change');
    assert.equal(follow.theme(), 'dark');
    assert.deepEqual(follow.pressed(), ['true']);

    const chosen = run({ systemDark: false });
    chosen.buttons[0].click(); // dark를 직접 고름
    chosen.buttons[0].click(); // light를 직접 고름
    chosen.media.matches = true;
    chosen.mediaEvents.fire('change');
    assert.equal(chosen.theme(), 'light');
});

test('다른 탭에서 테마를 바꾸면(storage 이벤트) 따라가고, 다른 키의 변경은 무시한다', () => {
    const page = run({ systemDark: false });
    page.store.set('algo-viz-theme', 'dark');
    page.winEvents.fire('storage', { key: 'other' });
    assert.equal(page.theme(), 'light');
    page.winEvents.fire('storage', { key: 'algo-viz-theme' });
    assert.equal(page.theme(), 'dark');
    page.store.clear();
    page.winEvents.fire('storage', { key: null }); // 저장소 전체 삭제
    assert.equal(page.theme(), 'light');
});

test('저장소를 쓸 수 없어도 오류 없이 동작하고, 이 페이지에서는 바뀐 테마를 쓴다', () => {
    for (const storage of ['throws', 'blocked', 'full']) {
        const page = run({ storage, systemDark: true });
        assert.equal(page.theme(), 'dark', storage);
        page.buttons[0].click();
        assert.equal(page.theme(), 'light', storage);
        assert.deepEqual(page.pressed(), ['false'], storage);
    }
});

test('matchMedia가 없는 브라우저에서는 라이트로 시작한다', () => {
    const window = {
        document: { readyState: 'complete', documentElement: { attrs: new Map(), getAttribute(n) { return this.attrs.get(n) ?? null; }, setAttribute(n, v) { this.attrs.set(n, v); } }, querySelectorAll: () => [], addEventListener() {} },
        localStorage: { getItem: () => null, setItem() {} },
    };
    vm.runInNewContext(SOURCE, { window, globalThis: window });
    assert.equal(window.document.documentElement.getAttribute('data-theme'), 'light');
    assert.equal(typeof window.siteTheme.toggleTheme, 'function');
});

// ---------- HTML과 CSS ----------

test('HTML: 모든 페이지가 style.css 바로 뒤 <head>에서 theme.js를 일반 스크립트로 읽고, 머리글 계정 영역 앞에 테마 버튼이 있다', () => {
    for (const file of readdirSync(HTML_DIR).filter((name) => name.endsWith('.html'))) {
        const html = readFileSync(join(HTML_DIR, file), 'utf8');
        const head = html.slice(0, html.indexOf('</head>'));
        assert.match(head, /<link rel="stylesheet" href="..\/css\/style.css">\s*<script src="..\/js\/theme.js"><\/script>/, file);
        assert.doesNotMatch(head, /theme.js"[^>]*(defer|async|type="module")/, `${file}: 그리기 전에 실행해야 한다`);
        const header = /<header class="site-header">([\s\S]*?)<\/header>/.exec(html)[1];
        assert.match(header, /<div class="header-tools"><button type="button" class="theme-toggle" data-theme-toggle aria-pressed="false"><span aria-hidden="true">◐<\/span><span class="theme-toggle-text">다크 모드<\/span><\/button><div class="account-area" data-auth-menu>/, file);
    }
});

function cssBlock(css, selector, from = 0) {
    const start = css.indexOf(`${selector} {`, from);
    assert.notEqual(start, -1, selector);
    return css.slice(start, css.indexOf('}', start));
}
const varsIn = (block) => new Set([...block.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]));
const valuesIn = (block) => new Map([...block.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));

/** 라이트 변수: style.css의 :root 블록 두 개(리뉴얼 기본 색 + 화면별 색)를 합친 것 */
function lightVars(style) {
    const first = cssBlock(style, ':root');
    const second = cssBlock(style, ':root', style.indexOf(':root {') + 1);
    return new Map([...valuesIn(first), ...valuesIn(second)]);
}

test('CSS: 라이트와 다크 블록이 같은 색 변수를 정의하고, 모든 CSS 파일이 쓰는 변수는 정의되어 있다', () => {
    const style = readFileSync(join(CSS_DIR, 'style.css'), 'utf8');
    const light = lightVars(style);
    const dark = varsIn(cssBlock(style, ':root[data-theme="dark"]'));
    assert.deepEqual([...dark].sort(), [...light.keys()].sort(), '두 테마의 변수 목록이 같아야 한다');
    for (const file of readdirSync(CSS_DIR).filter((name) => name.endsWith('.css'))) {
        const css = readFileSync(join(CSS_DIR, file), 'utf8');
        for (const [, name] of css.matchAll(/var\((--[\w-]+)/g)) assert.ok(light.has(name), `${file}: ${name}이 정의되지 않았다`);
    }
});

test('CSS: 라이트 값은 리뉴얼 디자인·원래 화면 색과 같고, 바탕은 변수로 정해 다크 모드에서 바뀐다', () => {
    const style = readFileSync(join(CSS_DIR, 'style.css'), 'utf8');
    const light = lightVars(style);
    for (const [name, value] of [['--ink', '#18243b'], ['--muted', '#627086'], ['--accent', '#295de1'], ['--surface', '#f5f7fb'], ['--accent-fill', '#295de1'], ['--accent-fill-hover', '#2049ae'], ['--card', '#fff'], ['--text', '#333'], ['--brand', '#2f6f9f'], ['--viz-canvas', '#fff'], ['--viz-current-fill', '#fde68a']]) {
        assert.equal(light.get(name), value, name);
    }
    assert.match(cssBlock(style, 'body'), /color:var\(--ink\); background:var\(--surface\);/);
    // 흰 바탕을 직접 적은 리뉴얼 규칙(머리글·카드·메뉴·푸터 등)은 다크 모드에서 카드 색으로 덮어쓴다
    const darkCard = /((?::root\[data-theme="dark"\] [^{,]+,\s*)+:root\[data-theme="dark"\] [^{,]+)\{ background:var\(--card\); \}/.exec(style);
    assert.ok(darkCard, '다크 모드 카드 바탕 규칙');
    for (const selector of ['.site-header', '.nav-submenu', '.hero-preview', '.feature-card', '.site-footer', '.practice-box']) assert.ok(darkCard[1].includes(`] ${selector}`), selector);
    for (const file of ['visualizer.css', 'learning.css', 'board.css', 'auth.css']) {
        const css = readFileSync(join(CSS_DIR, file), 'utf8');
        assert.doesNotMatch(css, /background(-color)?:\s*(#fff\b|#ffffff\b|white\b)/i, `${file}: 흰 바탕 고정`);
    }
});
