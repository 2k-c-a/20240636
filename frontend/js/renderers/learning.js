import { gridCells } from '../grid-bfs.js';
import { INF } from '../learning-programs.js';

function element(doc, tag, text, className) {
    const e = doc.createElement(tag);
    if (text !== undefined) e.textContent = String(text);
    if (className) e.setAttribute('class', className);
    return e;
}
function paragraph(root, text) { root.append(element(root.ownerDocument, 'p', text)); }
function table(root, title, headers, rows, active = () => false) {
    const doc = root.ownerDocument, wrap = element(doc, 'div', undefined, 'learning-scroll'), t = element(doc, 'table', undefined, 'learning-table');
    t.append(element(doc, 'caption', title));
    const head = element(doc, 'tr');
    for (const header of headers) { const th = element(doc, 'th', header); th.setAttribute('scope', 'col'); head.append(th); }
    const thead = element(doc, 'thead'); thead.append(head); t.append(thead);
    const body = element(doc, 'tbody');
    rows.forEach((values, row) => {
        const tr = element(doc, 'tr');
        values.forEach((value, column) => {
            const isActive = active(row, column);
            tr.append(element(doc, column === 0 ? 'th' : 'td', `${isActive ? '▶ ' : ''}${value}`, isActive ? 'learning-active' : undefined));
        });
        body.append(tr);
    });
    t.append(body); wrap.append(t); root.append(wrap);
}

/** 배열을 인덱스별 열로 보여 준다. marks(i)는 그 칸의 표시 글자, active(i)는 강조 여부다. */
function arrayTable(root, title, values, marks, active) {
    table(root, title, ['인덱스', ...values.map((_, i) => i)], [['값', ...values], ['표시', ...values.map((_, i) => marks(i) || '·')]], (_r, c) => c > 0 && active(c - 1));
}
const join = (parts) => parts.filter(Boolean).join(' · ');

function graph(root, input, { current = -1, done = [], distance = null, undirected = false, edgeClass = () => '' } = {}) {
    const doc = root.ownerDocument, ns = 'http://www.w3.org/2000/svg';
    const svg = doc.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 320 250'); svg.setAttribute('class', 'learning-graph'); svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', '방향 그래프. 간선과 노드별 값은 아래 텍스트와 표에도 표시됩니다.');
    const positions = Array.from({ length: input.n }, (_, i) => { const a = -Math.PI / 2 + i * Math.PI * 2 / input.n; return { x: 160 + 108 * Math.cos(a), y: 120 + 88 * Math.sin(a) }; });
    const defs = doc.createElementNS(ns, 'defs'), marker = doc.createElementNS(ns, 'marker'), arrow = doc.createElementNS(ns, 'path');
    for (const [name, value] of Object.entries({ id: 'learning-arrow', viewBox: '0 0 10 10', refX: '8', refY: '5', markerWidth: '6', markerHeight: '6', orient: 'auto-start-reverse' })) marker.setAttribute(name, value);
    arrow.setAttribute('d', 'M 0 0 L 10 5 L 0 10 z'); arrow.setAttribute('fill', '#526476'); arrow.setAttribute('class', 'learning-arrow-head'); marker.append(arrow); defs.append(marker); svg.append(defs);
    input.edges.forEach(([a, b, weight], index) => {
        const from = positions[a], to = positions[b], dx = to.x - from.x, dy = to.y - from.y, len = Math.hypot(dx, dy) || 1;
        const line = doc.createElementNS(ns, 'line');
        const extra = edgeClass(index);
        const attributes = { x1: from.x + dx / len * 21, y1: from.y + dy / len * 21, x2: to.x - dx / len * (undirected ? 21 : 24), y2: to.y - dy / len * (undirected ? 21 : 24), stroke: '#526476', 'stroke-width': '2', class: extra ? `learning-edge ${extra}` : 'learning-edge' };
        if (!undirected) attributes['marker-end'] = 'url(#learning-arrow)';
        for (const [name, value] of Object.entries(attributes)) line.setAttribute(name, String(value));
        svg.append(line);
        if (weight !== undefined) { const text = doc.createElementNS(ns, 'text'); text.setAttribute('x', String((from.x + to.x) / 2)); text.setAttribute('y', String((from.y + to.y) / 2 - 5)); text.setAttribute('class', 'learning-edge-label'); text.textContent = String(weight); svg.append(text); }
    });
    positions.forEach(({ x, y }, i) => {
        const circle = doc.createElementNS(ns, 'circle');
        for (const [name, value] of Object.entries({ cx: x, cy: y, r: 20, fill: i === current ? '#fff0a8' : done.includes(i) ? '#d7e8f5' : '#fff', stroke: '#25435b', 'stroke-width': i === current ? 4 : 2, class: i === current ? 'learning-node learning-node--current' : done.includes(i) ? 'learning-node learning-node--done' : 'learning-node' })) circle.setAttribute(name, String(value));
        svg.append(circle);
        const text = doc.createElementNS(ns, 'text'); text.setAttribute('x', String(x)); text.setAttribute('y', String(y + 5)); text.setAttribute('text-anchor', 'middle'); text.textContent = `${i === current ? '▶' : ''}${i}`; svg.append(text);
        if (distance) { const label = doc.createElementNS(ns, 'text'); label.setAttribute('x', String(x)); label.setAttribute('y', String(y + 36)); label.setAttribute('text-anchor', 'middle'); label.setAttribute('class', 'learning-edge-label'); label.textContent = `거리 ${distance[i] === INF ? '∞' : distance[i]}`; svg.append(label); }
    });
    if (undirected) svg.setAttribute('aria-label', '무방향 그래프. 간선과 선택 여부는 아래 표에도 표시됩니다.');
    root.append(svg);
    if (!undirected) paragraph(root, `방향 간선: ${input.edges.map(([a, b, w]) => `${a} → ${b}${w === undefined ? '' : ` (가중치 ${w})`}`).join(' · ') || '없음'}`);
}

const SORT_NOTES = {
    'selection-sort': '매 회 남은 구간에서 가장 작은 값을 찾아 앞자리와 한 번만 교환합니다. 비교 횟수는 입력과 관계없이 n(n−1)/2번입니다.',
    'insertion-sort': '왼쪽의 정렬된 구간에 새 값을 끼워 넣습니다. 거의 정렬된 입력에서는 밀어내기가 적어 빠릅니다.',
    'merge-sort': '크기 1인 구간부터 두 개씩 병합합니다. 병합에는 원래 배열과 같은 크기의 temp 배열이 필요합니다.',
    'quick-sort': '피벗보다 작은 값은 왼쪽, 크거나 같은 값은 오른쪽으로 모읍니다. 남은 구간은 스택에 쌓아 두고 하나씩 꺼냅니다.',
};

/** 새 알고리즘(정렬 4종, 크루스칼, LIS, LCS)의 상태 화면. 처리하면 true. */
function renderMore(root, id, input, s, context) {
    const finished = context.operation === 'finish';
    if (id === 'selection-sort') {
        arrayTable(root, '배열 (왼쪽부터 정렬이 끝남)', s.values,
            (k) => join([finished || k < s.i ? '정렬됨' : '', !finished && k === s.i ? 'i(채울 자리)' : '', !finished && k === s.minIndex ? '최솟값 후보' : '', !finished && k === s.j && context.operation === 'compare' ? 'j(비교)' : '']),
            (k) => !finished && (k === s.minIndex || (k === s.j && context.operation === 'compare')));
        paragraph(root, finished ? `정렬 완료: ${s.values.join(', ') || '빈 배열'}` : `i=${s.i}, j=${s.j}, 최솟값 후보 minIndex=${s.minIndex} (값 ${s.values[s.minIndex] ?? '없음'})`);
    } else if (id === 'insertion-sort') {
        arrayTable(root, '배열 (0~i-1번은 정렬된 구간)', s.values,
            (k) => join([finished || k < s.i ? '정렬 구간' : '', !finished && k === s.j && context.operation !== 'insert' ? 'j(비교)' : '', !finished && k === s.j + 1 ? (context.operation === 'insert' ? '삽입' : '빈 자리') : '']),
            (k) => !finished && (k === s.j + 1 || (k === s.j && context.operation !== 'insert')));
        paragraph(root, finished ? `정렬 완료: ${s.values.join(', ') || '빈 배열'}` : `꺼낸 값 key=${s.key}, i=${s.i}, j=${s.j}`);
    } else if (id === 'merge-sort') {
        const merging = !finished && context.operation !== 'next-width' && context.operation !== 'initial';
        arrayTable(root, 'values (원래 배열)', s.values,
            (k) => join([merging && k >= s.left && k < s.mid ? '왼쪽 구간' : '', merging && k >= s.mid && k < s.right ? '오른쪽 구간' : '', merging && k === s.i && s.i < s.mid ? 'i' : '', merging && k === s.j && s.j < s.right ? 'j' : '']),
            (k) => merging && ((k === s.i && s.i < s.mid) || (k === s.j && s.j < s.right) || (context.operation === 'write-back' && k === s.k)));
        arrayTable(root, 'temp (병합 결과를 모으는 배열)', s.temp, (k) => (merging && k === s.k ? 'k' : ''), (k) => merging && k === s.k);
        paragraph(root, finished ? `정렬 완료: ${s.values.join(', ') || '빈 배열'}` : `현재 구간 크기 width=${s.width}${merging ? `, 병합 구간 [${s.left}, ${s.mid}) + [${s.mid}, ${s.right})` : ''}`);
    } else if (id === 'quick-sort') {
        const working = !finished && context.operation !== 'initial' && context.operation !== 'push-all';
        arrayTable(root, 'values', s.values,
            (k) => join([working && k >= s.low && k <= s.high ? '구간' : '', working && k === s.high && context.operation !== 'place-pivot' ? '피벗' : '', working && context.operation === 'place-pivot' && k === s.i ? '피벗(제자리)' : '', working && k === s.i && context.operation !== 'place-pivot' ? 'i(작은 값 끝)' : '', working && k === s.j && context.operation === 'compare' ? 'j(비교)' : '']),
            (k) => working && (k === s.i || (k === s.j && context.operation === 'compare')));
        const pending = [];
        for (let k = 0; k + 1 < s.top; k += 2) pending.push(`[${s.stack[k]}, ${s.stack[k + 1]}]`);
        paragraph(root, `남은 구간 스택 (아래 → 위): ${pending.join(', ') || '비어 있음'}`);
        paragraph(root, finished ? `정렬 완료: ${s.values.join(', ') || '빈 배열'}` : working ? `구간 [${s.low}, ${s.high}], 피벗=${s.pivot}, i=${s.i}, j=${s.j}` : '아직 분할을 시작하지 않았습니다.');
    } else if (id === 'kruskal') {
        const edges = s.ea.map((a, k) => [a, s.eb[k], s.ew[k]]);
        graph(root, { n: s.n, edges }, { undirected: true, done: [], edgeClass: (k) => (s.chosen[k] === 1 ? 'learning-edge--chosen' : s.chosen[k] === -1 ? 'learning-edge--rejected' : '') });
        table(root, '간선 (정렬 후 순서)', ['순서', '간선', '가중치', '상태'], edges.map(([a, b, w], k) => [k, `${a} – ${b}`, w, s.chosen[k] === 1 ? '선택(굵은 선)' : s.chosen[k] === -1 ? '건너뜀(점선)' : '대기']), (r) => !finished && r === (context.operation === 'sort-swap' ? s.j : s.i));
        table(root, '부모 포인터 (같은 루트 = 이미 연결됨)', ['노드', '부모'], s.parent.map((p, k) => [k, p === k ? `${p} (루트)` : p]), (r) => !finished && (r === s.x || r === s.y) && ['find-a', 'find-b', 'union', 'consider'].includes(context.operation));
        paragraph(root, `선택한 간선 ${s.count}개 / 필요한 간선 ${Math.max(0, s.n - 1)}개 · 가중치 합 ${s.total}`);
        if (finished && s.count < s.n - 1) paragraph(root, '그래프가 연결되어 있지 않아 모든 노드를 잇는 트리 대신 연결 요소마다 최소 신장 트리(최소 신장 숲)를 만들었습니다.');
    } else if (id === 'lis') {
        table(root, 'dp[i]: i번에서 끝나는 가장 긴 증가 부분 수열의 길이', ['인덱스', '값', 'dp', 'prev'], s.values.map((v, k) => [k, v, s.dp[k], s.prev[k] < 0 ? '—' : s.prev[k]]), (r) => !finished && (r === s.i || (r === s.j && ['compare', 'extend', 'link'].includes(context.operation))));
        const sequence = [];
        for (let k = s.bestEnd; k >= 0 && sequence.length <= s.n; k = s.prev[k]) sequence.unshift(s.values[k]);
        paragraph(root, finished ? `최장 증가 부분 수열의 길이 ${s.best}${sequence.length ? `: ${sequence.join(' → ')} (prev를 따라 복원)` : ''}` : `i=${s.i}, j=${s.j}, 지금까지 최장 길이 best=${s.best}`);
    } else if (id === 'lcs') {
        const ch = (code) => String.fromCharCode(code);
        const rows = Array.from({ length: s.n + 1 }, (_, i) => [i === 0 ? '∅' : `${i}: ${ch(s.a[i - 1])}`, ...s.dp.slice(i * s.width, (i + 1) * s.width)]);
        table(root, 'dp[i][j]: a의 앞 i글자와 b의 앞 j글자의 LCS 길이', ['a \\ b', '∅', ...s.b.map((code, j) => `${j + 1}: ${ch(code)}`)], rows, (r, c) => !finished && context.operation !== 'initial' && r === s.i && c === s.j + 1);
        let i = s.n, j = s.m;
        const common = [];
        if (finished) {
            while (i > 0 && j > 0) {
                if (s.a[i - 1] === s.b[j - 1]) { common.unshift(ch(s.a[i - 1])); i -= 1; j -= 1; }
                else if (s.dp[(i - 1) * s.width + j] >= s.dp[i * s.width + j - 1]) i -= 1;
                else j -= 1;
            }
        }
        paragraph(root, `a = "${s.a.map(ch).join('')}", b = "${s.b.map(ch).join('')}"`);
        paragraph(root, finished ? `LCS 길이 ${s.result}${common.length ? `, 표를 거꾸로 따라가 찾은 예: ${common.join('')}` : ''}` : `현재 칸 i=${s.i}, j=${s.j}`);
    } else {
        return false;
    }
    if (SORT_NOTES[id]) paragraph(root, SORT_NOTES[id]);
    return true;
}

export function renderLearning(root, id, input, state, context = {}) {
    const s = state.vars; root.replaceChildren();
    if (renderMore(root, id, input, s, context)) return;
    if (id === 'union-find') {
        paragraph(root, 'parent[x]를 따라가 자기 자신이 부모인 노드가 집합의 루트입니다. result의 1은 같은 집합, 0은 다른 집합입니다.');
        table(root, '부모 포인터와 랭크', ['노드', '부모', '랭크', '표시'], s.parent.map((p, i) => [i, p, s.rank[i], `${p === i ? '루트' : '부모로 연결'}${i === s.x ? ' · x' : ''}${i === s.y ? ' · y' : ''}`]), r => r === s.x || r === s.y);
        table(root, '연산과 조회 결과', ['순서', '종류', '두 노드', '결과'], input.operations.map(([kind, a, b], i) => [i, kind ? '같은 집합?' : '합치기', `${a}, ${b}`, s.result[i] < 0 ? '—' : s.result[i] ? '1: 같음' : '0: 다름']), r => r === s.k);
    } else if (id === 'dijkstra') {
        graph(root, input, { current: s.u, done: s.done.flatMap((value, i) => value ? [i] : []), distance: s.dist });
        table(root, '최단 거리 표', ['노드', '거리', '확정', '이전 노드'], s.dist.map((d, i) => [i, d === INF ? '∞ (도달 전/불가)' : d, s.done[i] ? '확정' : '미확정', s.parent[i] < 0 ? '없음' : s.parent[i]]), r => r === s.u || r === s.v);
        paragraph(root, '작은 그래프의 최소 선택 원리를 보여 주는 배열 기반 구현입니다. 우선순위 큐를 쓰는 구현과 시간복잡도가 다릅니다.');
    } else if (id === 'knapsack') {
        table(root, '물건은 각각 한 번만 선택', ['물건', '무게', '가치'], input.weights.map((w, i) => [i + 1, w, input.values[i]]), r => r + 1 === s.i);
        table(root, 'dp[i][c]: 앞의 i개 물건으로 용량 c에서 얻는 최대 가치', ['물건 수 / 용량', ...Array.from({ length: s.width }, (_, c) => c)], Array.from({ length: s.n + 1 }, (_, i) => [i, ...s.dp.slice(i * s.width, (i + 1) * s.width)]), (r, c) => r === s.i && c === s.c + 1);
        paragraph(root, context.operation === 'finish'
            ? `계산 완료: 최종 최대 가치=${s.dp[s.n * s.width + s.cap]}. 반복 종료 변수 i=${s.i}, c=${s.c}는 마지막 계산 칸 다음의 경계입니다.`
            : `현재 물건 수 i=${s.i}, 용량 c=${s.c}. 선택 후보=${s.candidate}. 마지막 칸의 현재 값=${s.dp[s.n * s.width + s.cap]}.`);
        paragraph(root, '표는 모두 0으로 준비합니다. 현재 칸은 이전 행의 같은 용량(미선택), 남은 용량 칸+현재 가치(선택)를 비교합니다.');
    } else if (id === 'topological-sort') {
        graph(root, input, { current: s.current, done: s.order.slice(0, s.count) });
        table(root, '선행 조건 수', ['노드', '남은 진입 차수'], s.indegree.map((value, i) => [i, value]), r => r === s.v || r === s.current);
        paragraph(root, `처리 가능한 큐 (앞 → 뒤): ${s.queue.slice(s.head, s.tail).join(', ') || '비어 있음'}`);
        paragraph(root, `결과 순서: ${s.order.slice(0, s.count).join(' → ') || '아직 없음'} (${s.count}/${s.n}개)`);
        if (context.operation === 'finish' && s.count !== s.n) paragraph(root, '사이클이 있어 모든 노드를 처리하지 못했습니다. 남은 진입 차수를 확인하세요.');
    } else {
        table(root, '연속 구간 [left, right)', ['인덱스', ...s.values.map((_, i) => i)], [['값', ...s.values], ['구간', ...s.values.map((_, i) => i >= s.left && i < s.right ? '선택됨' : '구간 밖')]], (_r, c) => c > 0 && c - 1 >= s.left && c - 1 < s.right);
        paragraph(root, `left=${s.left}, right=${s.right} (미포함), 현재 합=${s.sum}, 목표=${s.target}, 찾은 구간 수=${s.count}`);
        paragraph(root, '양의 정수 배열만 지원합니다. 오른쪽을 늘리면 합이 증가하고 왼쪽을 빼면 합이 감소하므로 두 포인터가 뒤로 가지 않습니다.');
    }
}

export function renderLearningLegend(root) {
    root.replaceChildren();
    paragraph(root, '▶와 굵은 테두리는 현재 검사·변경과 관련된 칸 또는 노드입니다. 색만으로 상태를 구분하지 않습니다.');
    paragraph(root, '노드와 배열 인덱스는 0부터 시작합니다. −1/—는 아직 결과가 없음을, ∞는 아직 경로를 모름을 뜻합니다.');
}

export function renderGrid(root, input, state) {
    root.replaceChildren();
    const doc = root.ownerDocument, { cells, path, goalDistance } = gridCells(input, state), board = element(doc, 'div', undefined, `learning-grid grid-cols-${input.grid.cols}`);
    board.setAttribute('role', 'list'); board.setAttribute('aria-label', '격자 미로, 행 우선 순서');
    for (const cell of cells) {
        const tags = cell.wall ? ['벽'] : [cell.name, cell.start ? '시작' : '', cell.goal ? '도착' : '', cell.current ? '▶현재' : cell.queued ? '큐' : cell.done ? '처리 완료' : '', cell.distance === null ? '미방문' : `거리 ${cell.distance}`].filter(Boolean);
        const div = element(doc, 'div', `(${cell.r},${cell.c}) ${tags.join(' · ')}`, `learning-cell${cell.wall ? ' wall' : cell.current ? ' learning-active' : path.includes(cell.name) ? ' path' : ''}`);
        div.setAttribute('role', 'listitem'); board.append(div);
    }
    root.append(board);
    paragraph(root, `큐 (앞 → 뒤): ${state.queue.join(', ') || '비어 있음'}`);
    paragraph(root, goalDistance === null ? '도착점은 아직 발견되지 않았습니다. 끝까지 발견되지 않으면 경로가 없습니다.' : `최단 이동 횟수 ${goalDistance}: ${path.join(' → ')}`);
    paragraph(root, '격자의 상·하·좌·우 이동을 방향 간선 두 개씩으로 표현한 BFS 응용입니다. 처음 발견한 칸의 거리만 표시합니다.');
}

export function renderGridLegend(root) {
    root.replaceChildren();
    paragraph(root, '점선 회색 칸은 벽입니다. ▶현재와 굵은 테두리는 큐에서 꺼낸 칸, 이중 테두리는 발견된 최단 경로입니다.');
    paragraph(root, '시작·도착·큐·처리 완료를 글자로 구분합니다. 거리 0은 시작점이며 숫자는 최소 이동 횟수입니다. 미방문 칸의 거리는 아직 표시하지 않습니다.');
}
