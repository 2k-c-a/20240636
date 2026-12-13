// catalog.json으로 학습 목록 화면에 보여 줄 내용을 만든다. DOM을 쓰지 않는 순수 함수라 테스트에서 그대로 부른다.
// 화면의 알고리즘 수·예제 수·언어 목록을 손으로 적지 않고 여기서 계산하므로, 알고리즘을 추가해도 안내 문구가 어긋나지 않는다.

import { ALGORITHM_INFO } from './algorithm-info.js';
import { groupByCategory } from './algorithm-categories.js';
import { LANGUAGE_LABELS, LANGUAGE_ORDER } from './trace-contract.js';

/** 시각화 화면 주소. 알고리즘(과 예제)을 고른 채로 연다. */
export function visualizerHref(algorithmId, exampleId) {
    const params = new URLSearchParams({ algorithm: algorithmId });
    if (exampleId !== undefined) params.set('example', exampleId);
    return `visualizer.html?${params.toString()}`;
}

/** catalog에 쓰인 언어를 화면 순서(LANGUAGE_ORDER)대로. */
function languagesOf(examples) {
    const used = new Set(examples.flatMap((example) => example.languages));
    return LANGUAGE_ORDER.filter((id) => used.has(id));
}

/**
 * 전체 요약: 알고리즘 수, 예제 수, 언어 이름 목록.
 * @param {{algorithms: ReadonlyArray<{examples: ReadonlyArray<{languages: ReadonlyArray<string>}>}>}} catalog
 */
export function catalogSummary(catalog) {
    const examples = catalog.algorithms.flatMap((algorithm) => algorithm.examples);
    const languages = languagesOf(examples).map((id) => LANGUAGE_LABELS[id] ?? id);
    return {
        algorithmCount: catalog.algorithms.length,
        exampleCount: examples.length,
        languages,
        text: `${catalog.algorithms.length}개 알고리즘 · ${examples.length}개 예제 · ${languages.length}개 언어(${languages.join(', ')})`,
    };
}

/**
 * 카테고리별 학습 목록.
 * @param {object} catalog  검증된 catalog
 * @param {(algorithmId: string) => ({time: string} | undefined)} [infoOf]  시간복잡도 정보(기본: algorithm-info.js)
 */
export function buildLearningList(catalog, infoOf = (id) => ALGORITHM_INFO[id]) {
    return groupByCategory(catalog).map(({ category, algorithms }) => ({
        id: category.id,
        title: category.title,
        description: category.description,
        algorithms: algorithms.map((algorithm) => ({
            id: algorithm.id,
            title: algorithm.title,
            time: infoOf(algorithm.id)?.time ?? '',
            href: visualizerHref(algorithm.id),
            languages: languagesOf(algorithm.examples).map((id) => LANGUAGE_LABELS[id] ?? id),
            examples: algorithm.examples.map((example) => ({ id: example.id, title: example.title, href: visualizerHref(algorithm.id, example.id) })),
        })),
    }));
}

/**
 * 검색어로 학습 목록을 거른다. 알고리즘 이름·카테고리 이름·예제 이름에서 대소문자 구분 없이 찾는다.
 * 카테고리 이름이 맞으면 그 카테고리 전체를 보여 준다. 남은 알고리즘이 없는 카테고리는 뺀다.
 */
export function filterLearningList(list, query) {
    const needle = String(query ?? '').trim().toLowerCase();
    if (needle === '') return list;
    const has = (text) => text.toLowerCase().includes(needle);
    return list
        .map((category) => (has(category.title) ? category : {
            ...category,
            algorithms: category.algorithms.filter((algorithm) => has(algorithm.title) || has(algorithm.id) || algorithm.examples.some((example) => has(example.title))),
        }))
        .filter((category) => category.algorithms.length > 0);
}
