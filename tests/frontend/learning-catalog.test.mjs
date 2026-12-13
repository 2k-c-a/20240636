// 알고리즘 카테고리, 학습 목록 화면(algorithms.html), 안내 문구 자동 요약, 묶음 선택 상자, 메뉴 묶음을 검사한다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { ALGORITHM_CATEGORIES, OTHER_CATEGORY, categoryOf, groupByCategory } from '../../frontend/js/algorithm-categories.js';
import { ALGORITHM_INFO } from '../../frontend/js/algorithm-info.js';
import { mountLearningPage, renderCategoryNav, renderLearningList } from '../../frontend/js/algorithms-page.js';
import { fillCatalogSummary } from '../../frontend/js/catalog-summary.js';
import { buildLearningList, catalogSummary, filterLearningList, visualizerHref } from '../../frontend/js/learning-catalog.js';
import { syncGroupedSelect } from '../../frontend/js/select-options.js';
import { ALGORITHM_IDS, LANGUAGE_LABELS } from '../../frontend/js/trace-contract.js';
import { FakeDocument, byClass, byTag, findAll } from './helpers/fake-dom.mjs';

const WEB_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const catalog = JSON.parse(readFileSync(join(WEB_ROOT, 'frontend/js/data/catalog.json'), 'utf8'));
const page = readFileSync(join(WEB_ROOT, 'frontend/html/algorithms.html'), 'utf8');

// ---------- 카테고리 ----------

test('카테고리: catalog의 모든 알고리즘이 정확히 한 카테고리에 속하고 "기타"로 빠지는 알고리즘이 없다', () => {
    for (const algorithm of catalog.algorithms) {
        const owners = ALGORITHM_CATEGORIES.filter((category) => category.algorithms.includes(algorithm.id));
        assert.equal(owners.length, 1, `${algorithm.id}의 카테고리 수`);
        assert.notEqual(categoryOf(algorithm.id), OTHER_CATEGORY);
    }
    const grouped = groupByCategory(catalog).flatMap((group) => group.algorithms);
    assert.equal(grouped.length, catalog.algorithms.length);
    for (const algorithm of catalog.algorithms) assert.ok(grouped.includes(algorithm), `${algorithm.id}가 같은 객체로 들어 있다`);
});

test('카테고리: ID가 겹치지 않고, 등록한 알고리즘은 계약(ALGORITHM_IDS)에 있는 ID 또는 앞으로 추가할 ID이다', () => {
    const ids = ALGORITHM_CATEGORIES.map((category) => category.id);
    assert.equal(new Set(ids).size, ids.length);
    const listed = ALGORITHM_CATEGORIES.flatMap((category) => category.algorithms);
    assert.equal(new Set(listed).size, listed.length, '한 알고리즘이 두 카테고리에 있다');
    for (const id of ALGORITHM_IDS) assert.ok(listed.includes(id), `${id}가 어느 카테고리에도 없다`);
    for (const category of ALGORITHM_CATEGORIES) {
        assert.ok(category.title.trim() !== '' && category.description.trim() !== '', category.id);
        assert.ok(Object.isFrozen(category) && Object.isFrozen(category.algorithms));
    }
});

test('groupByCategory: 카테고리 순서를 따르고, 없는 알고리즘은 건너뛰며, 모르는 알고리즘은 마지막 "기타"에 모은다', () => {
    const fake = { algorithms: [{ id: 'dfs' }, { id: 'mystery' }, { id: 'binary-search' }, { id: 'bfs' }] };
    const groups = groupByCategory(fake);
    assert.deepEqual(groups.map((group) => [group.category.id, group.algorithms.map((item) => item.id)]), [
        ['search', ['binary-search']],
        ['graph-traversal', ['bfs', 'dfs']],
        ['other', ['mystery']],
    ]);
    assert.equal(groups[1].algorithms[1], fake.algorithms[0], '원래 객체를 그대로 담는다');
    assert.deepEqual(groupByCategory({ algorithms: [] }), []);
});

// ---------- 학습 목록 데이터 ----------

test('catalogSummary: 실제 catalog에서 알고리즘·예제·언어 수를 센다(숫자를 손으로 적지 않는다)', () => {
    const summary = catalogSummary(catalog);
    const exampleCount = catalog.algorithms.reduce((sum, algorithm) => sum + algorithm.examples.length, 0);
    const used = new Set(catalog.algorithms.flatMap((algorithm) => algorithm.examples.flatMap((example) => example.languages)));
    assert.equal(summary.algorithmCount, catalog.algorithms.length);
    assert.equal(summary.exampleCount, exampleCount);
    assert.deepEqual(new Set(summary.languages), new Set([...used].map((id) => LANGUAGE_LABELS[id])));
    assert.equal(summary.text, `${catalog.algorithms.length}개 알고리즘 · ${exampleCount}개 예제 · ${used.size}개 언어(${summary.languages.join(', ')})`);
});

test('catalogSummary: 언어 순서는 화면 순서를 따르고 예제마다 언어가 달라도 합쳐서 센다', () => {
    const fake = { algorithms: [{ examples: [{ languages: ['javascript'] }, { languages: ['python', 'c'] }] }] };
    assert.deepEqual(catalogSummary(fake).languages, ['Python', 'C', 'JavaScript']);
    assert.equal(catalogSummary(fake).exampleCount, 2);
});

test('visualizerHref: 알고리즘(과 예제)을 주소 값으로 안전하게 넣는다', () => {
    assert.equal(visualizerHref('bfs'), 'visualizer.html?algorithm=bfs');
    assert.equal(visualizerHref('bfs', 'grid-maze'), 'visualizer.html?algorithm=bfs&example=grid-maze');
    assert.equal(visualizerHref('a&b', 'x y'), 'visualizer.html?algorithm=a%26b&example=x+y');
});

test('buildLearningList: 카테고리마다 알고리즘 카드 정보(시간복잡도, 언어, 예제 링크)를 만든다', () => {
    const list = buildLearningList(catalog);
    assert.deepEqual(list.map((category) => category.id), groupByCategory(catalog).map((group) => group.category.id));
    const bfs = list.flatMap((category) => category.algorithms).find((algorithm) => algorithm.id === 'bfs');
    assert.equal(bfs.time, ALGORITHM_INFO.bfs.time);
    assert.equal(bfs.href, 'visualizer.html?algorithm=bfs');
    assert.deepEqual(bfs.examples.map((example) => example.href), catalog.algorithms[0].examples.map((example) => `visualizer.html?algorithm=bfs&example=${example.id}`));
    assert.equal(bfs.languages[0], 'Python');
    for (const algorithm of list.flatMap((category) => category.algorithms)) assert.notEqual(algorithm.time, '', `${algorithm.id}의 시간복잡도 없음`);
    const missing = buildLearningList({ algorithms: [{ id: 'bfs', title: 'B', examples: [] }] }, () => undefined);
    assert.equal(missing[0].algorithms[0].time, '', '복잡도 정보가 없으면 빈 문자열');
});

test('filterLearningList: 알고리즘·예제·카테고리 이름으로 대소문자 없이 찾고, 빈 카테고리는 뺀다', () => {
    const list = buildLearningList(catalog);
    assert.equal(filterLearningList(list, ''), list);
    assert.equal(filterLearningList(list, '   '), list);
    const ids = (shown) => shown.flatMap((category) => category.algorithms.map((algorithm) => algorithm.id));
    assert.deepEqual(ids(filterLearningList(list, 'bfs')), ['bfs']);
    assert.deepEqual(ids(filterLearningList(list, 'BFS')), ['bfs']);
    assert.deepEqual(ids(filterLearningList(list, '그래프 탐색')), ['bfs', 'dfs'], '카테고리 이름이면 그 카테고리 전체');
    assert.deepEqual(ids(filterLearningList(list, '미로')), ['bfs', 'a-star'], '예제 이름으로도 찾는다(BFS 격자 미로, A* 미로)');
    assert.deepEqual(filterLearningList(list, '없는알고리즘'), []);
    assert.ok(filterLearningList(list, 'bfs').every((category) => category.algorithms.length > 0));
});

// ---------- 학습 목록 화면 ----------

function learningDoc() {
    const doc = new FakeDocument();
    for (const [id, tag] of [['learning-status', 'p'], ['learning-summary', 'p'], ['learning-root', 'div'], ['learning-category-nav', 'ul'], ['learning-search', 'input'], ['learning-empty', 'p']]) {
        doc.register(id, doc.createElement(tag));
    }
    doc.getElementById('learning-search').value = '';
    doc.getElementById('learning-search').disabled = true;
    doc.getElementById('learning-empty').hidden = true;
    return doc;
}

test('HTML: 학습 목록 화면에 스크립트가 찾는 요소가 모두 있고 검색 입력창에 레이블이 있다', () => {
    for (const id of ['learning-status', 'learning-summary', 'learning-root', 'learning-category-nav', 'learning-search', 'learning-empty']) {
        assert.match(page, new RegExp(`id="${id}"`), id);
    }
    assert.match(page, /<label for="learning-search">/);
    assert.match(page, /<script type="module" src="..\/js\/algorithms-page.js"><\/script>/);
    assert.doesNotMatch(page.slice(page.indexOf('<main')), /<nav\b/, '본문의 카테고리 바로가기는 주 메뉴 규칙(nav a)에 걸리지 않게 nav 요소를 쓰지 않는다');
});

test('학습 목록 화면: catalog를 읽어 요약·카테고리 바로가기·카드를 그리고 검색을 켠다', async () => {
    const doc = learningDoc();
    const result = await mountLearningPage(doc, { loadCatalog: async () => catalog });
    const root = doc.getElementById('learning-root');
    assert.equal(doc.getElementById('learning-status').hidden, true);
    assert.equal(doc.getElementById('learning-summary').textContent, catalogSummary(catalog).text);
    assert.equal(doc.getElementById('learning-search').disabled, false);
    const sections = byTag(root, 'section');
    assert.equal(sections.length, result.list.length);
    assert.deepEqual(sections.map((section) => section.getAttribute('id')), result.list.map((category) => `category-${category.id}`));
    const cards = byClass(root, 'learning-card');
    assert.equal(cards.length, catalog.algorithms.length);
    const navLinks = byTag(doc.getElementById('learning-category-nav'), 'a');
    assert.deepEqual(navLinks.map((link) => link.getAttribute('href')), result.list.map((category) => `#category-${category.id}`));
    const firstCard = cards.find((card) => card.getAttribute('data-algorithm') === 'bfs');
    const links = byTag(firstCard, 'a').map((link) => link.getAttribute('href'));
    assert.equal(links[0], 'visualizer.html?algorithm=bfs');
    assert.equal(links.length, 1 + catalog.algorithms[0].examples.length);
});

test('학습 목록 화면: 검색어를 입력하면 맞는 카드만 남고, 없으면 안내 문구를 보여 준다', async () => {
    const doc = learningDoc();
    await mountLearningPage(doc, { loadCatalog: async () => catalog });
    const search = doc.getElementById('learning-search');
    const cards = () => byClass(doc.getElementById('learning-root'), 'learning-card').map((card) => card.getAttribute('data-algorithm'));
    search.value = '다익스트라';
    search.fire('input');
    assert.deepEqual(cards(), ['dijkstra', 'bellman-ford'], '벨만–포드의 예제 이름에도 다익스트라가 있다');
    assert.equal(doc.getElementById('learning-empty').hidden, true);
    search.value = 'zzz';
    search.fire('input');
    assert.deepEqual(cards(), []);
    assert.equal(doc.getElementById('learning-empty').hidden, false);
    search.value = '';
    search.fire('input');
    assert.equal(cards().length, catalog.algorithms.length);
    assert.equal(doc.getElementById('learning-empty').hidden, true);
});

test('학습 목록 화면: catalog를 읽지 못하면 이유를 보여 주고 검색은 꺼 둔다', async () => {
    const doc = learningDoc();
    const result = await mountLearningPage(doc, { loadCatalog: async () => { throw new Error('예제 목록을 불러오지 못했습니다. 네트워크 연결을 확인해 주세요.'); } });
    assert.equal(result, null);
    assert.match(doc.getElementById('learning-status').textContent, /네트워크/);
    assert.equal(doc.getElementById('learning-search').disabled, true);
    assert.equal(byClass(doc.getElementById('learning-root'), 'learning-card').length, 0);
});

test('renderLearningList: 끝까지 본 예제를 카드에 세어 보여 주고 예제 목록에 완료 표시를 단다', () => {
    const doc = new FakeDocument();
    const root = doc.createElement('div');
    const list = buildLearningList(catalog).filter((category) => category.id === 'graph-traversal');
    const done = new Set(['bfs/diamond', 'bfs/cycle', 'dfs/basic', 'dfs/cycle', 'dfs/disconnected']);
    renderLearningList(doc, root, list, { isDone: (a, e) => done.has(`${a}/${e}`) });
    const card = (id) => byClass(root, 'learning-card').find((node) => node.getAttribute('data-algorithm') === id);
    const bfsTotal = catalog.algorithms.find((a) => a.id === 'bfs').examples.length;
    assert.equal(byClass(card('bfs'), 'learning-progress')[0].textContent, `끝까지 본 예제 2 / ${bfsTotal}`);
    assert.equal(byClass(card('bfs'), 'learning-progress-done').length, 0);
    assert.equal(byClass(card('dfs'), 'learning-progress-done').length, 1, '모두 보면 완료 모양');
    assert.equal(byClass(card('bfs'), 'learning-done-mark').length, 2);
    renderLearningList(doc, root, list);
    assert.equal(byClass(card('bfs'), 'learning-progress')[0].textContent, '아직 끝까지 본 예제가 없습니다');
    const nav = doc.createElement('ul');
    renderCategoryNav(doc, nav, list);
    assert.equal(byTag(nav, 'a')[0].textContent, '그래프 탐색 (2)');
});

// ---------- 안내 문구 자동 요약 ----------

test('fillCatalogSummary: [data-catalog-summary] 자리를 모두 채우고, 실패하면 원래 문구를 그대로 둔다', async () => {
    const targets = [{ textContent: '준비된 예제' }, { textContent: '준비된 예제' }];
    const doc = { querySelectorAll: (selector) => (selector === '[data-catalog-summary]' ? targets : []) };
    const text = await fillCatalogSummary(doc, { loadCatalog: async () => catalog });
    assert.equal(text, catalogSummary(catalog).text);
    assert.deepEqual(targets.map((t) => t.textContent), [text, text]);

    const kept = [{ textContent: '준비된 예제' }];
    const failed = await fillCatalogSummary({ querySelectorAll: () => kept }, { loadCatalog: async () => { throw new Error('x'); } });
    assert.equal(failed, null);
    assert.equal(kept[0].textContent, '준비된 예제');
    let loaded = false;
    assert.equal(await fillCatalogSummary({ querySelectorAll: () => [] }, { loadCatalog: async () => { loaded = true; return catalog; } }), null);
    assert.equal(loaded, false, '채울 자리가 없으면 catalog를 읽지 않는다');
});

test('fillCatalogSummary: [data-catalog-count] 자리에 알고리즘·예제·언어 개수를 넣고, 모르는 종류는 그대로 둔다', async () => {
    const counters = ['algorithms', 'examples', 'languages', 'unknown'].map((kind) => ({ kind, textContent: '?', getAttribute: (name) => (name === 'data-catalog-count' ? kind : null) }));
    const doc = { querySelectorAll: (selector) => (selector === '[data-catalog-count]' ? counters : []) };
    await fillCatalogSummary(doc, { loadCatalog: async () => catalog });
    const summary = catalogSummary(catalog);
    assert.deepEqual(counters.map((c) => c.textContent), [String(summary.algorithmCount), String(summary.exampleCount), String(summary.languages.length), '?']);

    const kept = [{ textContent: '16', getAttribute: () => 'algorithms' }];
    await fillCatalogSummary({ querySelectorAll: (selector) => (selector === '[data-catalog-count]' ? kept : []) }, { loadCatalog: async () => { throw new Error('x'); } });
    assert.equal(kept[0].textContent, '16', '읽기에 실패하면 HTML에 적어 둔 숫자를 그대로 둔다');
});

const mainOf = (html) => html.slice(html.indexOf('<main'), html.indexOf('</main>'));

test('HTML: 홈·소개·시각화 화면은 본문에 개수·목록을 손으로 적지 않고 자동으로 채울 자리와 스크립트를 둔다', () => {
    for (const file of ['index.html', 'info.html', 'visualizer.html']) {
        const html = readFileSync(join(WEB_ROOT, 'frontend/html', file), 'utf8');
        assert.match(html, /data-catalog-(summary|count)/, file);
        assert.match(html, /<script type="module" src="..\/js\/catalog-summary.js"><\/script>/, file);
        assert.doesNotMatch(mainOf(html).replace(/<[^>]*data-catalog-count[^>]*>\d+</g, ''), /\d+개 (알고리즘|예제)|투 포인터를 Python|일곱 언어/, `${file}: 손으로 적은 개수·목록`);
    }
    const home = readFileSync(join(WEB_ROOT, 'frontend/html/index.html'), 'utf8');
    for (const kind of ['algorithms', 'examples', 'languages']) assert.match(home, new RegExp(`<strong data-catalog-count="${kind}">\\d+</strong>`), kind);
    assert.match(home, /<a class="button button-secondary" href="algorithms.html">학습 목록 보기<\/a>/);
});

test('홈의 분류 바로가기는 모든 분류를 하나씩 가리키고 없는 분류를 가리키지 않는다', () => {
    const html = readFileSync(join(WEB_ROOT, 'frontend/html/index.html'), 'utf8');
    const linked = [...html.matchAll(/href="algorithms\.html#category-([a-z-]+)"/g)].map((match) => match[1]);
    assert.deepEqual(linked, ALGORITHM_CATEGORIES.map((category) => category.id));
});

test('HTML: 자동으로 채우기 전 숫자(홈 숫자·메뉴 설명)가 지금 catalog와 같다', () => {
    const real = JSON.parse(readFileSync(join(WEB_ROOT, 'frontend/js/data/catalog.json'), 'utf8'));
    const { algorithmCount, exampleCount, languages } = catalogSummary(real);
    const expected = { algorithms: algorithmCount, examples: exampleCount, languages: languages.length };
    for (const file of readdirSync(join(WEB_ROOT, 'frontend/html')).filter((name) => name.endsWith('.html'))) {
        const html = readFileSync(join(WEB_ROOT, 'frontend/html', file), 'utf8');
        for (const [, kind, value] of html.matchAll(/data-catalog-count="(\w+)">(\d+)</g)) assert.equal(Number(value), expected[kind], `${file}: ${kind}`);
        const menu = /실행 시각화<span>(\d+)개 알고리즘 · (\d+)개 예제<\/span>/.exec(html);
        assert.ok(menu, `${file}: 메뉴의 실행 시각화 설명`);
        assert.deepEqual([Number(menu[1]), Number(menu[2])], [algorithmCount, exampleCount], `${file}: 메뉴 개수`);
    }
});

// ---------- 묶음 선택 상자 ----------

test('syncGroupedSelect: <optgroup>으로 묶고, 목록이 같으면 요소를 다시 만들지 않으며, 값이 둘 미만이면 비활성이다', () => {
    const doc = new FakeDocument();
    const select = doc.createElement('select');
    const groups = [{ label: '가', items: [{ value: 'a', label: 'A' }] }, { label: '나', items: [{ value: 'b', label: 'B' }, { value: 'c', label: 'C' }] }];
    syncGroupedSelect(doc, select, groups, 'b');
    assert.deepEqual(select.children.map((group) => [group.localName, group.getAttribute('label'), group.children.map((o) => [o.localName, o.value, o.textContent])]), [
        ['optgroup', '가', [['option', 'a', 'A']]],
        ['optgroup', '나', [['option', 'b', 'B'], ['option', 'c', 'C']]],
    ]);
    assert.equal(select.value, 'b');
    assert.equal(select.disabled, false);
    const firstGroup = select.children[0];
    const firstOption = firstGroup.children[0];
    syncGroupedSelect(doc, select, structuredClone(groups), 'c');
    assert.equal(select.children[0], firstGroup, '같은 목록이면 optgroup을 그대로 쓴다');
    assert.equal(select.children[0].children[0], firstOption);
    assert.equal(select.value, 'c');
    syncGroupedSelect(doc, select, [{ label: '가', items: [{ value: 'a', label: 'A2' }] }], 'a');
    assert.notEqual(select.children[0], firstGroup, '이름이 바뀌면 다시 만든다');
    assert.equal(select.disabled, true, '값이 하나면 비활성');
    syncGroupedSelect(doc, select, groups, 'a', { disabled: true });
    assert.equal(select.disabled, true);
    const relabeled = [{ label: '다', items: groups[0].items }, groups[1]];
    const before = select.children[0];
    syncGroupedSelect(doc, select, relabeled, 'a');
    assert.notEqual(select.children[0], before, '묶음 이름이 바뀌어도 다시 만든다');
});

// ---------- 메뉴 묶음 ----------

test('학습 목록 카드 수 = catalog 알고리즘 수, 카드마다 예제 링크 수 = 예제 수', () => {
    const doc = new FakeDocument();
    const root = doc.createElement('div');
    renderLearningList(doc, root, buildLearningList(catalog));
    for (const algorithm of catalog.algorithms) {
        const card = findAll(root, (node) => node.getAttribute?.('data-algorithm') === algorithm.id)[0];
        assert.ok(card, algorithm.id);
        assert.equal(byTag(byClass(card, 'learning-examples')[0], 'a').length, algorithm.examples.length, algorithm.id);
    }
});
