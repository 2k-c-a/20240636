import { gridCells } from '../grid-bfs.js';
import { INF } from '../learning-programs.js';
// INF와 −INF(−1000000)는 화면에서 ∞, −∞로 보여 준다.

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
/** 1000000은 ∞(아직 모름·닿지 않음), −1000000은 −∞(음수 사이클로 끝없이 줄어듦). */
const showDistance = (value) => (value === INF ? '∞' : value === -INF ? '−∞' : value);
const letter = (code) => String.fromCharCode(code);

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
        if (distance) { const label = doc.createElementNS(ns, 'text'); label.setAttribute('x', String(x)); label.setAttribute('y', String(y + 36)); label.setAttribute('text-anchor', 'middle'); label.setAttribute('class', 'learning-edge-label'); label.textContent = `거리 ${showDistance(distance[i])}`; svg.append(label); }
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

/** 세그먼트 트리 노드 k가 맡는 원래 배열 구간 [lo, hi]. 루트는 1번이고 잎은 size번부터다. */
function nodeRange(k, size) {
    let depth = 0;
    while ((1 << (depth + 1)) <= k) depth += 1;
    const span = size >> depth, lo = (k - (1 << depth)) * span;
    return [lo, lo + span - 1];
}

/** 2차 추가 알고리즘(KMP, 유클리드, 벨만–포드, 플로이드–워셜, A*, 프림, DFS 위상 정렬, 세그먼트 트리)의 상태 화면. 처리하면 true. */
function renderSecond(root, id, input, s, context) {
    const op = context.operation, finished = op === 'finish', started = op !== 'initial';
    if (id === 'kmp') {
        const failPhase = ['fail-back', 'fail-extend', 'fail-set'].includes(op), searching = started && !failPhase && !finished;
        table(root, '패턴 p와 실패 함수 fail', ['인덱스', ...s.p.map((_, k) => k)], [
            ['글자', ...s.p.map(letter)],
            ['fail', ...s.fail.map((value, k) => (failPhase && k > s.i) || (op === 'initial' && k > 0) ? '·' : value)],
            ['표시', ...s.p.map((_, k) => join([failPhase && k === s.i ? 'i' : '', failPhase && k === s.k ? 'k(접두사 끝)' : '', searching && k < s.q ? '일치' : '', searching && k === s.q && s.q < s.m ? 'q(다음 비교)' : '']) || '·')],
        ], (_r, c) => c > 0 && ((failPhase && (c - 1 === s.i || c - 1 === s.k)) || (searching && c - 1 === s.q)));
        if (s.n === 0) paragraph(root, '본문이 비어 있습니다.');
        else {
            const end = ['read', 'jump'].includes(op) ? s.i - 1 : s.i, found = new Set(s.starts.slice(0, s.count).flatMap((start) => Array.from({ length: s.m }, (_, d) => start + d)));
            table(root, '본문 t (본문 위치 i는 뒤로 가지 않음)', ['인덱스', ...s.t.map((_, k) => k)], [
                ['글자', ...s.t.map(letter)],
                ['표시', ...s.t.map((_, k) => join([searching && k === s.i ? 'i(읽는 중)' : '', searching && k <= end && k > end - s.q ? '일치 구간' : '', found.has(k) ? '찾은 패턴' : '']) || '·')],
            ], (_r, c) => c > 0 && searching && c - 1 === s.i);
        }
        paragraph(root, `찾은 위치: ${s.starts.slice(0, s.count).join(', ') || '아직 없음'} (${s.count}번)`);
        paragraph(root, '불일치가 나도 본문을 되돌리지 않고, 이미 맞춘 앞부분 중 다시 쓸 수 있는 길이(fail 값)부터 이어서 비교합니다.');
    } else if (id === 'euclid') {
        const rows = [];
        for (let a = input.a, b = input.b; b !== 0 && rows.length < s.count;) { rows.push([rows.length + 1, a, b, a % b]); [a, b] = [b, a % b]; }
        if (rows.length) table(root, '나눗셈 기록: gcd(a, b) = gcd(b, a mod b)', ['회차', 'a', 'b', 'a mod b'], rows, (r) => !finished && r === rows.length - 1);
        paragraph(root, `현재 a=${s.a}, b=${s.b}${op === 'remainder' ? `, 나머지 r=${s.r}` : ''}`);
        paragraph(root, finished ? `b가 0이 되었습니다. 최대공약수 gcd(${input.a}, ${input.b}) = ${s.a}` : 'b가 0이 될 때까지 (a, b)를 (b, a mod b)로 바꿉니다. 나머지는 b보다 작아 수가 빠르게 줄어듭니다.');
    } else if (id === 'bellman-ford') {
        const edges = s.ea.map((a, k) => [a, s.eb[k], s.ew[k]]), active = ['candidate', 'relax', 'detect', 'spread'].includes(op);
        graph(root, { n: s.n, edges }, { current: active ? s.y : -1, distance: s.dist, edgeClass: (k) => (active && k === s.e ? 'learning-edge--chosen' : '') });
        table(root, '거리 표', ['노드', '거리', '이전 노드', '음수 사이클 영향'], s.dist.map((d, k) => [k, showDistance(d), s.parent[k] < 0 ? '없음' : s.parent[k], s.bad[k] ? '있음(−∞)' : '—']), (r) => (active && r === s.y) || (op === 'minus-inf' && r === s.v));
        table(root, '간선 (매 라운드 이 순서로 확인)', ['순서', '간선', '가중치'], edges.map(([a, b, w], k) => [k, `${a} → ${b}`, w]), (r) => active && r === s.e);
        const phase = ['detect', 'spread', 'minus-inf'].includes(op) || (finished && s.negative) ? '음수 사이클 확인 단계' : started ? `${Math.min(s.round + 1, s.n - 1)}번째 라운드` : '실행 전';
        paragraph(root, `${phase} · 라운드는 최대 ${s.n - 1}번 · ${s.negative ? '음수 사이클 있음' : '아직 음수 사이클 없음'}`);
        if (finished) paragraph(root, s.negative ? '−∞인 노드는 음수 사이클을 돌수록 거리가 계속 줄어 최단 거리가 없습니다.' : '모든 간선을 한 번 더 확인해도 줄어드는 거리가 없어 위 거리가 최단 거리입니다.');
    } else if (id === 'floyd-warshall') {
        const n = s.n, live = started && !finished;
        graph(root, input, { current: live ? s.k : -1 });
        const rows = Array.from({ length: n }, (_, i) => [`${i}에서`, ...Array.from({ length: n }, (_, j) => showDistance(s.dist[i * n + j]))]);
        table(root, 'dist[i][j]: i에서 j까지 지금까지 찾은 가장 짧은 거리', ['출발 \\ 도착', ...Array.from({ length: n }, (_, j) => j)], rows, (r, c) => live && r === s.i && c === s.j + 1);
        paragraph(root, live ? `거쳐 가도 되는 노드: 0~${s.k}번 · 지금 보는 쌍 ${s.i} → ${s.j}` : finished ? '모든 노드를 거쳐 가는 경우까지 확인했습니다. 표가 모든 쌍의 최단 거리입니다.' : '처음에는 간선 하나로 가는 거리만 압니다.');
    } else if (id === 'a-star') {
        const path = new Set();
        if (finished && s.result >= 0) for (let k = s.goal; k >= 0; k = s.parent[k]) path.add(k);
        const focus = op === 'open' ? s.v : ['expand', 'reach'].includes(op) ? s.cur : -1, wall = new Set(input.walls.map(([r, c]) => r * input.cols + c));
        const start = input.start[0] * input.cols + input.start[1];
        const cell = (k) => wall.has(k) ? '벽' : join([k === start ? '시작' : '', k === s.goal ? '도착' : '', s.g[k] === INF ? `h${s.h[k]}` : `g${s.g[k]}+h${s.h[k]}=f${s.g[k] + s.h[k]}`, path.has(k) ? '경로' : s.inClosed[k] ? '닫힘' : s.inOpen[k] ? '열림' : '']);
        table(root, '격자 (g: 지나온 거리, h: 남은 맨해튼 거리, f = g + h)', ['행 \\ 열', ...Array.from({ length: input.cols }, (_, c) => c)], Array.from({ length: input.rows }, (_, r) => [r, ...Array.from({ length: input.cols }, (_, c) => cell(r * input.cols + c))]), (r, c) => c > 0 && r * input.cols + c - 1 === focus);
        const open = s.inOpen.flatMap((flag, k) => (flag ? [k] : [])).sort((x, y) => (s.g[x] + s.h[x]) - (s.g[y] + s.h[y]) || s.h[x] - s.h[y] || x - y);
        paragraph(root, `열린 목록 (f 작은 순): ${open.map((k) => `(${Math.floor(k / input.cols)},${k % input.cols}) f${s.g[k] + s.h[k]}`).join(', ') || '비어 있음'}`);
        paragraph(root, finished ? (s.result >= 0 ? `최단 이동 ${s.result}번, 꺼낸 칸 ${s.expanded}개 (같은 격자의 BFS는 거리 순으로 모든 칸을 넓게 퍼지며 꺼냅니다).` : `도착할 수 없습니다. 꺼낸 칸 ${s.expanded}개.`) : `꺼낸 칸 ${s.expanded}개. h가 실제 거리보다 크지 않아(맨해튼 거리) 처음 꺼낸 도착 칸의 g가 최단 거리입니다.`);
    } else if (id === 'prim') {
        const edges = input.edges, tree = (a, b) => (s.inTree[b] && s.parent[b] === a) || (s.inTree[a] && s.parent[a] === b);
        graph(root, { n: s.n, edges }, { undirected: true, current: ['root', 'take'].includes(op) ? s.u : op === 'update' ? s.v : -1, done: s.inTree.flatMap((flag, k) => (flag ? [k] : [])), edgeClass: (k) => (tree(edges[k][0], edges[k][1]) ? 'learning-edge--chosen' : '') });
        table(root, 'key: 트리와 잇는 가장 가벼운 간선', ['노드', 'key', '트리에 있음', '이을 노드(parent)'], s.key.map((key, k) => [k, showDistance(key), s.inTree[k] ? '예' : '아니요', s.parent[k] < 0 ? '—' : s.parent[k]]), (r) => (['root', 'take'].includes(op) && r === s.u) || (op === 'update' && r === s.v));
        paragraph(root, `선택한 간선 ${s.count}개 / 필요한 간선 ${Math.max(0, s.n - 1)}개 · 가중치 합 ${s.total}`);
        if (finished && s.count < s.n - 1) paragraph(root, '그래프가 연결되어 있지 않아 연결 요소마다 최소 신장 트리(최소 신장 숲)를 만들었습니다.');
        paragraph(root, '크루스칼은 가벼운 간선부터 고르고, 프림은 지금 트리에서 가장 가까운 노드를 하나씩 붙입니다. 두 방법의 가중치 합은 같습니다.');
    } else if (id === 'topological-sort-dfs') {
        const names = ['처음', '처리 중', '끝남'];
        graph(root, input, { current: op === 'root' ? s.s : ['visit', 'check', 'cycle'].includes(op) ? s.v : op === 'finish-node' ? s.u : -1, done: s.state.flatMap((value, k) => (value === 2 ? [k] : [])) });
        table(root, '노드 상태', ['노드', '상태', '다음에 볼 간선 수'], s.state.map((value, k) => [k, names[value], s.starts[k + 1] - s.nextEdge[k]]), (r) => (op === 'check' && (r === s.u || r === s.v)) || (op === 'finish-node' && r === s.u));
        paragraph(root, `DFS 스택 (아래 → 위): ${s.stack.slice(0, s.top).join(', ') || '비어 있음'}`);
        paragraph(root, `결과 (뒤에서부터 채움): ${s.order.map((value) => (value < 0 ? '_' : value)).join(' → ') || '없음'}`);
        if (s.cycle) paragraph(root, '처리 중인 노드로 다시 돌아오는 간선이 있어 방향 사이클입니다. 위상 순서를 만들 수 없습니다.');
    } else if (id === 'segment-tree') {
        const focus = new Set(op === 'leaf' ? [s.size + s.i] : op === 'build' ? [s.i] : ['update-leaf', 'update-up'].includes(op) ? [s.pos] : op === 'take-left' ? [s.l - 1] : op === 'take-right' ? [s.r] : op === 'query-start' || op === 'climb' ? [s.l, s.r] : []);
        const rows = Array.from({ length: 2 * s.size - 1 }, (_, i) => {
            const k = i + 1, [lo, hi] = nodeRange(k, s.size), empty = lo >= s.n;
            return [k, empty ? '(빈 칸)' : lo === Math.min(hi, s.n - 1) ? `[${lo}]` : `[${lo}, ${Math.min(hi, s.n - 1)}]`, s.tree[k], k === 1 ? '루트' : k >= s.size ? '잎' : ''];
        });
        table(root, 'tree[k]: 노드 k가 맡은 구간의 합 (자식은 2k, 2k+1)', ['노드', '맡은 구간', '합', '종류'], rows, (r) => focus.has(r + 1));
        let q = 0;
        const opRows = input.operations.map(([kind, a, b], k) => {
            if (kind === 0) return [k, `values[${a}] ← ${b}`, '—'];
            const answer = q < s.q || (op === 'answer' && q === s.q) ? s.answers[q] : '…';
            q += 1;
            return [k, `[${a}, ${b}] 구간 합`, answer];
        });
        table(root, '연산과 답', ['순서', '연산', '답'], opRows, (r) =>started && !finished && op !== 'leaf' && op !== 'build' && r === s.k);
        if (['query-start', 'take-left', 'take-right', 'climb'].includes(op)) paragraph(root, `l=${s.l}, r=${s.r} (r은 포함하지 않음), 지금까지 합 ${s.sum}`);
        paragraph(root, '값 하나를 바꾸거나 구간 합을 구할 때 층마다 노드를 몇 개만 보므로 O(log n)입니다.');
    } else {
        return false;
    }
    return true;
}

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
    } else if (!renderSecond(root, id, input, s, context)) {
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
