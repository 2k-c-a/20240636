// 5단계: 시각화 화면의 키보드 단축키와 학습 진도(끝까지 본 예제 기록).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { SHORTCUT_HELP, shortcutFor } from '../../frontend/js/keyboard-shortcuts.js';
import { PROGRESS_KEY, clearProgress, isDoneFrom, markDone, progressKey, readProgress } from '../../frontend/js/learning-progress.js';
import { mountLearningPage } from '../../frontend/js/algorithms-page.js';
import { FakeDocument, byClass } from './helpers/fake-dom.mjs';
import { bootPage } from './helpers/fake-page.mjs';
import { memoryStorage } from './helpers/memory-storage.mjs';

const WEB_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const catalog = JSON.parse(readFileSync(join(WEB_ROOT, 'frontend/js/data/catalog.json'), 'utf8'));
const TOTAL = catalog.algorithms.reduce((sum, algorithm) => sum + algorithm.examples.length, 0);
const node = (localName, extra = {}) => ({ localName, ...extra });

// ---------- 단축키 판정 ----------

test('shortcutFor: ← → Space Home을 이전·다음·재생 전환·처음으로 바꾸고 다른 키는 무시한다', () => {
    const body = node('body');
    assert.equal(shortcutFor({ key: 'ArrowLeft', target: body }), 'previous');
    assert.equal(shortcutFor({ key: 'ArrowRight', target: body }), 'next');
    assert.equal(shortcutFor({ key: ' ', target: body }), 'toggle');
    assert.equal(shortcutFor({ key: 'Spacebar', target: body }), 'toggle');
    assert.equal(shortcutFor({ key: 'Home', target: body }), 'reset');
    for (const key of ['Enter', 'ArrowUp', 'ArrowDown', 'End', 'a', 'Escape']) assert.equal(shortcutFor({ key, target: body }), null, key);
    assert.equal(shortcutFor(null), null);
    assert.equal(shortcutFor({ key: 'ArrowRight' }), 'next', '대상이 없으면 문서 전체에서 누른 것으로 본다');
});

test('shortcutFor: 입력란·선택 상자·슬라이더·편집 영역에서는 그 요소의 기본 동작을 빼앗지 않는다', () => {
    for (const name of ['input', 'select', 'textarea']) {
        for (const key of ['ArrowLeft', 'ArrowRight', ' ', 'Home']) assert.equal(shortcutFor({ key, target: node(name) }), null, `${name} ${key}`);
    }
    assert.equal(shortcutFor({ key: 'ArrowRight', target: node('div', { isContentEditable: true }) }), null);
});

test('shortcutFor: Space는 버튼·링크·summary에서 원래 동작(누르기·펼치기)을 하고, 화살표는 버튼 위에서도 단축키다', () => {
    for (const name of ['button', 'a', 'summary']) {
        assert.equal(shortcutFor({ key: ' ', target: node(name) }), null, name);
        assert.equal(shortcutFor({ key: 'ArrowRight', target: node(name) }), 'next', name);
    }
});

test('shortcutFor: 보조 키 조합·이미 처리된 이벤트·한글 조합 중 입력·Space 반복은 무시한다', () => {
    const body = node('body');
    for (const modifier of ['ctrlKey', 'altKey', 'metaKey', 'shiftKey']) assert.equal(shortcutFor({ key: 'ArrowRight', target: body, [modifier]: true }), null, modifier);
    assert.equal(shortcutFor({ key: 'ArrowRight', target: body, defaultPrevented: true }), null);
    assert.equal(shortcutFor({ key: 'ArrowRight', target: body, isComposing: true }), null);
    assert.equal(shortcutFor({ key: ' ', target: body, repeat: true }), null);
    assert.equal(shortcutFor({ key: 'ArrowRight', target: body, repeat: true }), 'next', '화살표는 누르고 있으면 계속 이동한다');
});

test('HTML: 단계 버튼에 aria-keyshortcuts가 있고 단축키 안내 문구가 화면에 있다', () => {
    const html = readFileSync(join(WEB_ROOT, 'frontend/html/visualizer.html'), 'utf8');
    assert.match(html, /id="btn-reset"[^>]*aria-keyshortcuts="Home"/);
    assert.match(html, /id="btn-prev"[^>]*aria-keyshortcuts="ArrowLeft"/);
    assert.match(html, /id="btn-play"[^>]*aria-keyshortcuts="Space"/);
    assert.match(html, /id="btn-next"[^>]*aria-keyshortcuts="ArrowRight"/);
    assert.match(html, /<p class="viz-shortcuts">키보드: <kbd>←<\/kbd> 이전/);
    assert.match(SHORTCUT_HELP, /← 이전 · → 다음 · Space 재생\/일시정지 · Home 처음으로/);
    assert.match(html, /<p id="viz-done" class="viz-done" hidden>/);
});

// ---------- 진도 저장소 ----------

test('학습 진도: 기록·중복 무시·읽기·지우기', () => {
    const storage = memoryStorage();
    assert.deepEqual([...readProgress(storage)], []);
    assert.equal(markDone(storage, 'bfs', 'diamond'), true);
    assert.equal(markDone(storage, 'bfs', 'diamond'), false, '이미 있으면 다시 쓰지 않는다');
    assert.equal(markDone(storage, 'lcs', 'basic'), true);
    assert.deepEqual(JSON.parse(storage.data.get(PROGRESS_KEY)), ['bfs/diamond', 'lcs/basic']);
    const isDone = isDoneFrom(readProgress(storage));
    assert.equal(isDone('bfs', 'diamond'), true);
    assert.equal(isDone('bfs', 'cycle'), false);
    assert.equal(clearProgress(storage), true);
    assert.equal(storage.data.has(PROGRESS_KEY), false);
    assert.equal(progressKey('quick-sort', 'basic'), 'quick-sort/basic');
});

test('학습 진도: 망가진 값·이상한 항목·저장소 예외·저장소 없음에도 예외를 던지지 않는다', () => {
    for (const raw of ['not json', '{"a":1}', 'null', '42', '"bfs/diamond"']) assert.deepEqual([...readProgress(memoryStorage({ [PROGRESS_KEY]: raw }))], [], raw);
    const mixed = memoryStorage({ [PROGRESS_KEY]: JSON.stringify(['bfs/diamond', 3, null, 'x', '../etc', 'BFS/Diamond', 'a/b/c', 'lis/basic']) });
    assert.deepEqual([...readProgress(mixed)], ['bfs/diamond', 'lis/basic'], '형식이 맞는 항목만 남긴다');
    const huge = memoryStorage({ [PROGRESS_KEY]: JSON.stringify(Array.from({ length: 900 }, (_, i) => `a${i}/b`)) });
    assert.equal(readProgress(huge).size, 500, '상한을 넘는 항목은 읽지 않는다');
    assert.equal(markDone(huge, 'bfs', 'diamond'), false, '상한에 닿으면 더 쓰지 않는다');
    assert.deepEqual([...readProgress(memoryStorage({}, { failOn: ['getItem'] }))], []);
    assert.equal(markDone(memoryStorage({}, { failOn: ['setItem'] }), 'bfs', 'diamond'), false);
    assert.equal(clearProgress(memoryStorage({}, { failOn: ['removeItem'] })), false);
    assert.deepEqual([...readProgress(null)], []);
    assert.equal(markDone(null, 'bfs', 'diamond'), false);
    assert.equal(clearProgress(null), false);
    assert.equal(markDone(memoryStorage(), 'bfs', '../x'), false, '이상한 id는 기록하지 않는다');
});

// ---------- 시각화 화면 ----------

const progressOf = (page) => page.el('viz-progress').textContent;
const press = (page, key, extra = {}) => {
    let prevented = false;
    page.doc.fire('keydown', { key, target: page.doc.body, preventDefault() { prevented = true; }, ...extra });
    return prevented;
};

test('시각화 화면: 화살표·Home 단축키로 단계를 옮기고, 처리한 키만 기본 동작을 막는다', async () => {
    const page = await bootPage({ search: '?algorithm=bfs&example=diamond' });
    assert.equal(page.errors.length, 0);
    assert.match(progressOf(page), /^단계 0 \//);
    assert.equal(press(page, 'ArrowRight'), true);
    assert.equal(press(page, 'ArrowRight'), true);
    assert.match(progressOf(page), /^단계 2 \//);
    assert.equal(press(page, 'ArrowLeft'), true);
    assert.match(progressOf(page), /^단계 1 \//);
    assert.equal(press(page, 'Home'), true);
    assert.match(progressOf(page), /^단계 0 \//);
    assert.equal(press(page, 'Enter'), false, '단축키가 아닌 키는 막지 않는다');
    assert.equal(press(page, 'ArrowRight', { target: page.el('viz-slider') }), false, '슬라이더의 화살표는 슬라이더가 쓴다');
    assert.match(progressOf(page), /^단계 0 \//);
    assert.equal(press(page, 'ArrowRight', { ctrlKey: true }), false);
    assert.match(progressOf(page), /^단계 0 \//);
});

test('시각화 화면: Space로 재생과 일시정지를 번갈아 하고, 버튼 위의 Space는 버튼에 맡긴다', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const page = await bootPage({ search: '?algorithm=bfs&example=diamond' });
    assert.equal(press(page, ' '), true);
    assert.equal(page.el('btn-play').textContent, '일시정지');
    t.mock.timers.tick(1000);
    assert.match(progressOf(page), /^단계 1 \//);
    assert.equal(press(page, ' '), true);
    assert.equal(page.el('btn-play').textContent, '재생');
    t.mock.timers.tick(3000);
    assert.match(progressOf(page), /^단계 1 \//, '멈춘 뒤에는 나아가지 않는다');
    assert.equal(press(page, ' ', { target: page.el('btn-next') }), false);
    assert.equal(page.el('btn-play').textContent, '재생');
});

test('시각화 화면: 마지막 단계에 닿으면 끝까지 본 예제로 저장하고 완료 문구와 예제 목록의 ✓를 보여 준다', async () => {
    const storage = memoryStorage();
    const page = await bootPage({ search: '?algorithm=binary-search&example=basic', storage });
    const exampleTitle = catalog.algorithms.find((a) => a.id === 'binary-search').examples[0].title;
    const optionLabel = () => page.el('example-select').children.find((option) => option.value === 'basic').textContent;
    assert.equal(page.el('viz-done').hidden, true);
    assert.equal(optionLabel(), exampleTitle);
    const slider = page.el('viz-slider');
    slider.value = String(Number(slider.max) - 1);
    slider.fire('input');
    assert.equal(storage.data.has(PROGRESS_KEY), false, '마지막 바로 앞 단계까지는 기록하지 않는다');
    press(page, 'ArrowRight');
    assert.deepEqual(JSON.parse(storage.data.get(PROGRESS_KEY)), ['binary-search/basic']);
    assert.equal(page.el('viz-done').hidden, false);
    assert.equal(optionLabel(), `${exampleTitle} ✓`);
    assert.equal(page.el('example-select').value, 'basic');
    press(page, 'Home');
    assert.equal(page.el('viz-done').hidden, false, '처음으로 돌아가도 완료 표시는 남는다');
    assert.deepEqual(JSON.parse(storage.data.get(PROGRESS_KEY)), ['binary-search/basic'], '다시 끝까지 가도 한 번만 기록한다');
});

test('시각화 화면: 저장된 진도를 읽어 처음부터 ✓와 완료 문구를 보여 주고, 저장소가 망가져 있어도 화면은 열린다', async () => {
    const page = await bootPage({ search: '?algorithm=lcs', storage: memoryStorage({ [PROGRESS_KEY]: JSON.stringify(['lcs/basic']) }) });
    const lcs = catalog.algorithms.find((a) => a.id === 'lcs');
    assert.equal(page.el('example-select').value, lcs.examples[0].id);
    assert.equal(page.el('viz-done').hidden, lcs.examples[0].id !== 'basic');
    assert.deepEqual(page.el('example-select').children.map((option) => option.textContent.endsWith(' ✓')), lcs.examples.map((example) => example.id === 'basic'));
    const broken = await bootPage({ search: '?algorithm=lcs', storage: memoryStorage({}, { failOn: ['getItem', 'setItem'] }) });
    assert.equal(broken.errors.length, 0);
    assert.equal(broken.el('viz-body').hidden, false);
    const slider = broken.el('viz-slider');
    slider.value = String(Number(slider.max) - 1);
    slider.fire('input');
    press(broken, 'ArrowRight');
    assert.equal(broken.el('viz-done').hidden, false, '저장하지 못해도 이번 화면에서는 완료를 보여 준다');
});

// ---------- 학습 목록 화면의 진도 ----------

function learningDoc() {
    const doc = new FakeDocument();
    for (const [id, tag] of [['learning-status', 'p'], ['learning-summary', 'p'], ['learning-root', 'div'], ['learning-category-nav', 'ul'], ['learning-search', 'input'], ['learning-empty', 'p'], ['learning-progress-summary', 'p'], ['learning-progress-reset', 'button']]) {
        doc.register(id, doc.createElement(tag));
    }
    doc.getElementById('learning-search').value = '';
    doc.getElementById('learning-progress-reset').hidden = true;
    return doc;
}

test('학습 목록 화면: 저장된 진도를 세어 요약하고 카드에 표시하며, catalog에 없는 기록은 세지 않는다', async () => {
    const storage = memoryStorage({ [PROGRESS_KEY]: JSON.stringify(['bfs/diamond', 'lcs/basic', 'old-algo/gone']) });
    const doc = learningDoc();
    await mountLearningPage(doc, { loadCatalog: async () => catalog, storage });
    assert.equal(doc.getElementById('learning-progress-summary').textContent, `학습 진도: 끝까지 본 예제 2 / ${TOTAL}개 (이 브라우저에만 저장)`);
    assert.equal(doc.getElementById('learning-progress-reset').hidden, false);
    const card = byClass(doc.getElementById('learning-root'), 'learning-card').find((item) => item.getAttribute('data-algorithm') === 'lcs');
    const lcsCount = catalog.algorithms.find((a) => a.id === 'lcs').examples.length;
    assert.equal(byClass(card, 'learning-progress')[0].textContent, `끝까지 본 예제 1 / ${lcsCount}`);
    assert.equal(byClass(card, 'learning-progress-done').length, 0, '예제를 모두 본 카드에만 완료 색을 쓴다');
    assert.equal(byClass(card, 'learning-done-mark').length, 1);
});

test('학습 목록 화면: "학습 기록 지우기"는 확인을 받은 뒤에만 지우고, 지운 뒤 버튼을 숨기고 검색 칸으로 포커스를 옮긴다', async () => {
    const storage = memoryStorage({ [PROGRESS_KEY]: JSON.stringify(['bfs/diamond']) });
    let answer = false;
    let asked = 0;
    const doc = learningDoc();
    await mountLearningPage(doc, { loadCatalog: async () => catalog, storage, confirmReset: () => { asked += 1; return answer; } });
    const button = doc.getElementById('learning-progress-reset');
    button.click();
    assert.equal(asked, 1);
    assert.equal(storage.data.has(PROGRESS_KEY), true, '취소하면 지우지 않는다');
    answer = true;
    button.click();
    assert.equal(storage.data.has(PROGRESS_KEY), false);
    assert.equal(button.hidden, true);
    assert.match(doc.getElementById('learning-progress-summary').textContent, /아직 끝까지 본 예제가 없습니다/);
    assert.equal(byClass(doc.getElementById('learning-root'), 'learning-progress-done').length, 0);
    assert.equal(doc.activeElement, doc.getElementById('learning-search'));
});

test('학습 목록 화면: 저장소 없이 isDone만 주면 표시만 하고 지우기 버튼은 숨긴다', async () => {
    const doc = learningDoc();
    await mountLearningPage(doc, { loadCatalog: async () => catalog, isDone: (a, e) => a === 'bfs' && e === 'diamond' });
    assert.match(doc.getElementById('learning-progress-summary').textContent, /1 \//);
    assert.equal(doc.getElementById('learning-progress-reset').hidden, true);
});

test('HTML: 학습 목록 화면에 진도 요약과 지우기 버튼이 있다', () => {
    const html = readFileSync(join(WEB_ROOT, 'frontend/html/algorithms.html'), 'utf8');
    assert.match(html, /<p id="learning-progress-summary" role="status"><\/p>/);
    assert.match(html, /<button type="button" id="learning-progress-reset" class="learning-progress-reset button-secondary" hidden>학습 기록 지우기<\/button>/);
});
