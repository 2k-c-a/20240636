// 안내 문구의 [data-catalog-summary] 자리에 catalog.json 기준 요약("N개 알고리즘 · M개 예제 · K개 언어(…)")을 넣고,
// [data-catalog-count="algorithms|examples|languages"] 자리(홈의 숫자 등)에는 해당 개수만 넣는다.
// 알고리즘·언어를 추가해도 HTML 문구를 손으로 고치지 않아도 된다. 읽기에 실패하면 HTML에 적어 둔 문구·숫자가 그대로 남는다.

import { catalogSummary } from './learning-catalog.js';
import { loadCatalog as defaultLoadCatalog } from './trace-loader.js';

/**
 * @param {{querySelectorAll: (selector: string) => Iterable<{textContent: string}>}} doc
 * @param {{loadCatalog?: () => Promise<object>}} [options]
 * @returns {Promise<string|null>} 넣은 문구(실패하면 null)
 */
export async function fillCatalogSummary(doc, { loadCatalog = defaultLoadCatalog } = {}) {
    const targets = [...doc.querySelectorAll('[data-catalog-summary]')];
    const counters = [...doc.querySelectorAll('[data-catalog-count]')];
    if (targets.length === 0 && counters.length === 0) return null;
    try {
        const summary = catalogSummary(await loadCatalog());
        const counts = { algorithms: summary.algorithmCount, examples: summary.exampleCount, languages: summary.languages.length };
        for (const target of targets) target.textContent = summary.text;
        for (const counter of counters) {
            const value = counts[counter.getAttribute('data-catalog-count')];
            if (value !== undefined) counter.textContent = String(value);
        }
        return summary.text;
    } catch {
        return null;
    }
}

if (typeof document !== 'undefined' && typeof document.querySelectorAll === 'function') {
    fillCatalogSummary(document);
}
