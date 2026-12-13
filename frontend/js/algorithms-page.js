// 학습 목록 화면(algorithms.html): catalog.json을 읽어 카테고리별 알고리즘 카드와 검색을 그린다.
// 무엇을 보여 줄지는 learning-catalog.js(순수 함수)가 정하고, 이 파일은 DOM만 만든다.

import { buildLearningList, catalogSummary, filterLearningList } from './learning-catalog.js';
import { loadCatalog as defaultLoadCatalog } from './trace-loader.js';
import { clearProgress, defaultStorage, isDoneFrom, readProgress } from './learning-progress.js';

function el(doc, tag, attrs = {}, text) {
    const node = doc.createElement(tag);
    for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
    if (text !== undefined) node.textContent = text;
    return node;
}

/**
 * 학습 목록을 그린다.
 * @param {Document} doc
 * @param {HTMLElement} root
 * @param {ReturnType<typeof buildLearningList>} list
 * @param {{isDone?: (algorithmId: string, exampleId: string) => boolean}} [options]  끝까지 본 예제 표시(학습 진도)
 */
export function renderLearningList(doc, root, list, { isDone = () => false } = {}) {
    root.replaceChildren(...list.map((category) => {
        const section = el(doc, 'section', { class: 'learning-category', id: `category-${category.id}`, 'aria-labelledby': `category-${category.id}-title` });
        section.append(el(doc, 'h3', { id: `category-${category.id}-title` }, category.title));
        section.append(el(doc, 'p', { class: 'learning-category-desc' }, category.description));
        const cards = el(doc, 'ul', { class: 'learning-cards' });
        for (const algorithm of category.algorithms) {
            const done = algorithm.examples.filter((example) => isDone(algorithm.id, example.id)).length;
            const card = el(doc, 'li', { class: 'learning-card', 'data-algorithm': algorithm.id });
            card.append(el(doc, 'h4', {}, algorithm.title));
            if (algorithm.time !== '') card.append(el(doc, 'p', { class: 'learning-time' }, `시간복잡도: ${algorithm.time}`));
            const meta = `예제 ${algorithm.examples.length}개 · ${algorithm.languages.length}개 언어`;
            card.append(el(doc, 'p', { class: 'learning-meta' }, meta));
            const progress = el(doc, 'p', { class: done === algorithm.examples.length ? 'learning-progress learning-progress-done' : 'learning-progress' },
                done === 0 ? '아직 끝까지 본 예제가 없습니다' : `끝까지 본 예제 ${done} / ${algorithm.examples.length}`);
            card.append(progress);
            card.append(el(doc, 'a', { class: 'button', href: algorithm.href }, '시각화로 보기'));

            const details = el(doc, 'details', { class: 'learning-examples' });
            details.append(el(doc, 'summary', {}, '예제 목록'));
            const examples = el(doc, 'ul');
            for (const example of algorithm.examples) {
                const item = el(doc, 'li');
                const link = el(doc, 'a', { href: example.href }, example.title);
                item.append(link);
                if (isDone(algorithm.id, example.id)) item.append(el(doc, 'span', { class: 'learning-done-mark' }, ' ✓ 완료'));
                examples.append(item);
            }
            details.append(examples);
            card.append(details);
            cards.append(card);
        }
        section.append(cards);
        return section;
    }));
}

/** 카테고리로 바로 이동하는 링크 목록. */
export function renderCategoryNav(doc, nav, list) {
    nav.replaceChildren(...list.map((category) => {
        const item = el(doc, 'li');
        item.append(el(doc, 'a', { href: `#category-${category.id}` }, `${category.title} (${category.algorithms.length})`));
        return item;
    }));
}

/**
 * 화면을 연결한다. 테스트에서 가짜 DOM과 가짜 catalog 읽기를 넘길 수 있다.
 * @param {Document} doc
 * @param {{loadCatalog?: () => Promise<object>, isDone?: (a: string, e: string) => boolean}} [options]
 */
/**
 * 학습 목록 화면을 띄운다.
 * @param {Document} doc
 * @param {{loadCatalog?: () => Promise<object>, isDone?: (algorithmId: string, exampleId: string) => boolean, storage?: Storage|null, confirmReset?: () => boolean}} [options]
 *   storage를 주면 학습 진도를 그 저장소에서 읽고 "학습 기록 지우기"로 지울 수 있다. isDone만 주면 그 함수로 표시만 한다.
 */
export async function mountLearningPage(doc, { loadCatalog = defaultLoadCatalog, isDone: fixedIsDone, storage = null, confirmReset = () => true } = {}) {
    const byId = (id) => doc.getElementById(id);
    const status = byId('learning-status');
    const summary = byId('learning-summary');
    const root = byId('learning-root');
    const nav = byId('learning-category-nav');
    const search = byId('learning-search');
    const empty = byId('learning-empty');
    const progressSummary = byId('learning-progress-summary');
    const resetButton = byId('learning-progress-reset');
    let catalog;
    try {
        catalog = await loadCatalog();
    } catch (error) {
        status.textContent = error instanceof Error && error.message ? error.message : '학습 목록을 불러오지 못했습니다.';
        return null;
    }
    const list = buildLearningList(catalog);
    status.textContent = '';
    status.hidden = true;
    summary.textContent = catalogSummary(catalog).text;
    renderCategoryNav(doc, nav, list);
    const allAlgorithms = list.flatMap((category) => category.algorithms);
    const totalExamples = allAlgorithms.reduce((sum, item) => sum + item.examples.length, 0);
    const apply = () => {
        const isDone = storage ? isDoneFrom(readProgress(storage)) : fixedIsDone;
        const shown = filterLearningList(list, search.value);
        renderLearningList(doc, root, shown, { isDone });
        empty.hidden = shown.length > 0;
        if (progressSummary !== null) {
            // catalog에 없는 예제(이름이 바뀌었거나 지워진 예제)의 기록은 세지 않는다.
            const doneCount = isDone ? allAlgorithms.reduce((sum, item) => sum + item.examples.filter((example) => isDone(item.id, example.id)).length, 0) : 0;
            progressSummary.textContent = doneCount > 0
                ? `학습 진도: 끝까지 본 예제 ${doneCount} / ${totalExamples}개 (이 브라우저에만 저장)`
                : '학습 진도: 아직 끝까지 본 예제가 없습니다. 시각화에서 마지막 단계까지 보면 여기에 표시됩니다.';
            if (resetButton !== null) resetButton.hidden = !storage || doneCount === 0;
        }
    };
    search.disabled = false;
    search.addEventListener('input', apply);
    if (resetButton !== null && storage) {
        resetButton.addEventListener('click', () => {
            if (!confirmReset()) return;
            clearProgress(storage);
            apply();
            // 버튼이 숨겨지면 포커스가 사라지므로 검색 칸으로 옮긴다.
            search.focus();
        });
    }
    apply();
    return { list, apply };
}

if (typeof document !== 'undefined' && document.getElementById('learning-root') !== null) {
    mountLearningPage(document, {
        storage: defaultStorage(),
        confirmReset: () => window.confirm('끝까지 본 예제 기록을 모두 지울까요? 이 브라우저에 저장된 학습 진도만 지워집니다.'),
    });
}
