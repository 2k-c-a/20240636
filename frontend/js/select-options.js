// <select>의 option을 맞춘다. 목록이 같으면 같은 option 요소를 그대로 쓴다. 요소를 다시 만들면 키보드로 값을 바꾸는 중에
// 포커스와 열린 목록을 잃을 수 있기 때문이다. DOM 조작만 하며 무엇을 고를 수 있는지는 호출하는 쪽이 정한다.

/**
 * @param {Document} doc
 * @param {HTMLSelectElement} select
 * @param {{value: string, label: string}[]} items  고를 수 있는 값(순서대로)
 * @param {string} current  지금 선택된 값(items에 있어야 한다)
 * @param {{disabled?: boolean}} [options]  disabled: 선택 상자를 비활성으로 둘지. 생략하면 고를 값이 둘 미만일 때 비활성이다.
 */
export function syncSelect(doc, select, items, current, { disabled = items.length < 2 } = {}) {
    const existing = Array.from(select.children, (option) => [option.value, option.textContent]);
    const same = existing.length === items.length && existing.every(([value, label], i) => value === items[i].value && label === items[i].label);
    if (!same) {
        select.replaceChildren(...items.map(({ value, label }) => {
            const option = doc.createElement('option');
            option.value = value;
            option.textContent = label;
            return option;
        }));
    }
    select.value = current;
    select.disabled = disabled;
}

/**
 * 묶음(<optgroup>)이 있는 선택 상자. 규칙은 syncSelect와 같다(목록이 같으면 요소를 다시 만들지 않는다).
 * @param {Document} doc
 * @param {HTMLSelectElement} select
 * @param {{label: string, items: {value: string, label: string}[]}[]} groups
 * @param {string} current
 * @param {{disabled?: boolean}} [options]  생략하면 전체 값이 둘 미만일 때 비활성이다.
 */
export function syncGroupedSelect(doc, select, groups, current, { disabled = groups.reduce((sum, group) => sum + group.items.length, 0) < 2 } = {}) {
    const signature = (list) => JSON.stringify(list);
    const existing = Array.from(select.children, (group) => ({
        label: group.getAttribute('label'),
        items: Array.from(group.children, (option) => ({ value: option.value, label: option.textContent })),
    }));
    if (signature(existing) !== signature(groups.map(({ label, items }) => ({ label, items: items.map(({ value, label: text }) => ({ value, label: text })) })))) {
        select.replaceChildren(...groups.map(({ label, items }) => {
            const group = doc.createElement('optgroup');
            group.setAttribute('label', label);
            group.append(...items.map(({ value, label: text }) => {
                const option = doc.createElement('option');
                option.value = value;
                option.textContent = text;
                return option;
            }));
            return group;
        }));
    }
    select.value = current;
    select.disabled = disabled;
}
