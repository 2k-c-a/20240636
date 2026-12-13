// 유한한 학습용 정수 프로그램 계약. 입력은 작은 고정 예제이며 사용자 코드를 eval하지 않는다.
// 같은 연산 정의에서 7개 언어와 trace를 만들고, 별도 정답 계산/실제 실행 테스트로 검증한다.
export const EXTENDED_IDS = Object.freeze(['union-find', 'dijkstra', 'knapsack', 'topological-sort', 'two-pointers', 'selection-sort', 'insertion-sort', 'merge-sort', 'quick-sort', 'kruskal', 'lis', 'lcs', 'kmp', 'euclid', 'bellman-ford', 'floyd-warshall', 'a-star', 'prim', 'topological-sort-dfs', 'segment-tree']);
export const INF = 1000000;
const at = (a, i) => ['at', a, i];
const op = (symbol, a, b) => [symbol, a, b];
const add = (a, b) => op('+', a, b);
const sub = (a, b) => op('-', a, b);
const mul = (a, b) => op('*', a, b);
const lt = (a, b) => op('<', a, b);
const eq = (a, b) => op('==', a, b);
const and = (a, b) => op('&&', a, b);
const set = (target, value, event) => ({ type: 'set', target, value, event });
const branch = (condition, yes, no = []) => ({ type: 'if', condition, yes, no });
const loop = (condition, body) => ({ type: 'while', condition, body });
const range = (counter, end, body, start = 0) => [set(counter, start), loop(lt(counter, end), [...body, set(counter, add(counter, 1))])];
const zeros = (n) => Array(n).fill(0);
const choose = (condition, yes, no) => ['choose', condition, yes, no];
const ne = (a, b) => op('!=', a, b);
const le = (a, b) => op('<=', a, b);
const or = (a, b) => op('||', a, b);
/** 0 이상 정수끼리의 나머지·몫. 모든 언어에서 같은 값이 되도록 음수에는 쓰지 않는다. */
const mod = (a, b) => op('%', a, b);
const div = (a, b) => op('/', a, b);
/** 방향 간선 목록을 출발 노드별로 모은 평탄화 인접 리스트. starts[u]~starts[u+1] 직전이 u의 이웃 범위다. */
function adjacency(n, edges) {
    const flat = [], starts = [0];
    for (let u = 0; u < n; u++) { flat.push(...edges.filter(edge => edge[0] === u).map(edge => edge[1])); starts.push(flat.length); }
    return { starts, edges: flat };
}
/** A*에서 쓰는 격자 칸 번호(행 우선)와 상·하·좌·우 이웃. 벽 칸은 이웃이 없고 다른 칸의 이웃도 되지 않는다. */
export function gridNeighbors(input) {
    const wall = new Set(input.walls.map(([r, c]) => r * input.cols + c)), edges = [];
    for (let r = 0; r < input.rows; r++) for (let c = 0; c < input.cols; c++) {
        if (wall.has(r * input.cols + c)) continue;
        for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
            const nr = r + dr, nc = c + dc;
            if (nr >= 0 && nr < input.rows && nc >= 0 && nc < input.cols && !wall.has(nr * input.cols + nc)) edges.push([r * input.cols + c, nr * input.cols + nc]);
        }
    }
    return adjacency(input.rows * input.cols, edges);
}
/** 음수 사이클이 있는지(플로이드–워셜 입력 검사용). */
function hasNegativeCycle(n, edges) {
    const d = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 0 : Infinity)));
    for (const [a, b, w] of edges) d[a][b] = Math.min(d[a][b], w);
    for (let k = 0; k < n; k++) for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) d[i][j] = Math.min(d[i][j], d[i][k] + d[k][j]);
    return d.some((row, i) => row[i] < 0);
}
/** 배열 두 칸을 tmp로 바꾼다. 마지막 대입에만 event를 단다. */
const swap = (name, i, j, event) => [set('tmp', at(name, i)), set(at(name, i), at(name, j)), set(at(name, j), 'tmp', event)];
/** 문자열을 문자 코드 배열로(예: 'AB' → [65, 66]). 학습 프로그램은 정수만 다루므로 문자를 코드로 넣는다. */
export const charCodes = (text) => Array.from(text, (ch) => ch.charCodeAt(0));

export const EXTENDED_LABELS = Object.freeze({
    'union-find': { initial: '실행 전', 'select-a': '첫 노드 선택', 'select-b': '둘째 노드 선택', 'find-a': '첫 노드의 루트 찾기', 'compress-a': '첫 경로 압축', 'find-b': '둘째 노드의 루트 찾기', 'compress-b': '둘째 경로 압축', union: '집합 합치기', rank: '랭크 갱신', query: '같은 집합 확인', finish: '종료' },
    dijkstra: { initial: '실행 전', start: '시작 거리 설정', settle: '최소 거리 확정', candidate: '후보 거리 계산', relax: '더 짧은 거리 갱신', parent: '이전 노드 기록', finish: '종료' },
    knapsack: { initial: '실행 전', skip: '물건을 선택하지 않기', candidate: '선택한 경우의 가치', take: '더 큰 가치 선택', finish: '종료' },
    'topological-sort': { initial: '실행 전', 'enqueue-start': '시작 가능한 노드 넣기', dequeue: '큐에서 꺼내기', output: '순서에 추가', decrease: '진입 차수 감소', enqueue: '새로 가능한 노드 넣기', finish: '종료·사이클 확인' },
    'two-pointers': { initial: '실행 전', expand: '오른쪽 경계 늘리기', shrink: '왼쪽 경계 줄이기', found: '목표 합 구간 발견', finish: '종료' },
    'selection-sort': { initial: '실행 전', 'start-pass': '이번 자리의 최솟값 후보 정하기', compare: '후보와 비교', 'new-min': '더 작은 값 발견', swap: '최솟값을 앞으로 교환', finish: '종료' },
    'insertion-sort': { initial: '실행 전', pick: '삽입할 값 꺼내기', shift: '큰 값을 한 칸 뒤로 밀기', insert: '빈 자리에 삽입', finish: '종료' },
    'merge-sort': { initial: '실행 전', split: '병합할 두 구간 정하기', 'take-left': '왼쪽 구간 값 가져오기', 'take-right': '오른쪽 구간 값 가져오기', 'rest-left': '왼쪽 남은 값 복사', 'rest-right': '오른쪽 남은 값 복사', 'write-back': '병합 결과를 원래 배열에 쓰기', 'next-width': '구간 크기 두 배로', finish: '종료' },
    'quick-sort': { initial: '실행 전', 'push-all': '전체 구간을 스택에 넣기', pop: '스택에서 구간 꺼내기', pivot: '피벗 정하기', compare: '피벗과 비교', 'swap-small': '작은 값을 왼쪽으로 교환', 'place-pivot': '피벗을 제자리에 두기', 'push-left': '왼쪽 구간 넣기', 'push-right': '오른쪽 구간 넣기', finish: '종료' },
    kruskal: { initial: '실행 전', 'sort-swap': '간선을 가중치 순으로 정렬', consider: '다음 간선 검토', 'find-a': '한쪽 끝의 루트 찾기', 'find-b': '다른 끝의 루트 찾기', union: '두 집합 합치기', take: '간선 선택', reject: '사이클이 생겨 건너뛰기', finish: '종료' },
    lis: { initial: '실행 전', compare: '앞의 작은 값 뒤에 붙여 보기', extend: '더 긴 길이로 갱신', link: '이전 원소 기록', best: '최장 길이 갱신', finish: '종료' },
    lcs: { initial: '실행 전', match: '같은 문자: 대각선 + 1', 'take-left': '다름: 왼쪽 칸 값', 'take-up': '다름: 위쪽 칸 값', finish: '종료' },
    kmp: { initial: '실행 전', 'fail-back': '실패 함수: 더 짧은 접두사로 후퇴', 'fail-extend': '실패 함수: 일치 길이 늘리기', 'fail-set': '실패 함수 값 기록', read: '본문 문자 읽기', jump: '불일치: 실패 함수로 건너뛰기', advance: '일치: 패턴 위치 전진', found: '패턴 발견', resume: '겹친 다음 일치 이어서 찾기', finish: '종료' },
    euclid: { initial: '실행 전', remainder: 'a를 b로 나눈 나머지', shift: '(a, b) ← (b, 나머지)', finish: '종료' },
    'bellman-ford': { initial: '실행 전', start: '시작 거리 설정', 'round-start': '새 라운드 시작', candidate: '간선을 거친 거리 계산', relax: '더 짧은 거리 갱신', detect: '라운드 뒤에도 줄어듦: 음수 사이클', spread: '음수 사이클에서 닿는 노드 표시', 'minus-inf': '거리를 −∞로 표시', finish: '종료' },
    'floyd-warshall': { initial: '실행 전', candidate: 'k를 거치는 거리 계산', update: '더 짧은 거리 갱신', finish: '종료' },
    'a-star': { initial: '실행 전', start: '시작 칸을 열린 목록에 넣기', expand: 'f가 가장 작은 칸 꺼내기', open: '이웃 칸 거리 갱신·열기', reach: '도착 칸에 도달', 'no-path': '열린 목록이 비어 경로 없음', finish: '종료' },
    prim: { initial: '실행 전', start: '0번 노드의 key를 0으로', root: '새 트리의 시작 노드 추가', take: '가장 가까운 노드와 간선 추가', update: '이웃 노드의 key 갱신', finish: '종료' },
    'topological-sort-dfs': { initial: '실행 전', root: '새 시작 노드에서 DFS', check: '다음 간선 확인', visit: '방문하지 않은 노드로 내려가기', cycle: '방문 중인 노드로 돌아옴: 사이클', 'finish-node': '끝난 노드를 순서 앞쪽에 넣기', clear: '사이클이라 결과 지우기', finish: '종료' },
    'segment-tree': { initial: '실행 전', leaf: '잎 노드에 값 넣기', build: '두 자식의 합으로 부모 만들기', 'update-leaf': '값 바꾸기: 잎 노드', 'update-up': '값 바꾸기: 부모 합 다시 계산', 'query-start': '구간 합: 양 끝을 잎 위치로', 'take-left': '왼쪽 끝 노드 더하기', 'take-right': '오른쪽 끝 노드 더하기', climb: '한 층 위로 올라가기', answer: '구간 합 답 기록', finish: '종료' },
});

function integer(value, low, high) { return Number.isInteger(value) && value >= low && value <= high; }
function exact(value, keys) { return value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).sort().join('|') === [...keys].sort().join('|'); }
export function checkLearningInput(id, input) {
    const fail = (text) => { throw new Error(`input: ${text}`); };
    if (id === 'union-find') {
        if (!exact(input, ['n', 'operations']) || !integer(input.n, 1, 8) || !Array.isArray(input.operations) || input.operations.length > 8) fail('집합 수는 1~8, 연산은 최대 8개여야 합니다.');
        for (const row of input.operations) if (!Array.isArray(row) || row.length !== 3 || !integer(row[0], 0, 1) || !row.slice(1).every(x => integer(x, 0, input.n - 1))) fail('연산은 [0(합치기)/1(조회), 노드, 노드] 형식이어야 합니다.');
    } else if (id === 'dijkstra' || id === 'topological-sort' || id === 'topological-sort-dfs') {
        const weighted = id === 'dijkstra';
        if (!exact(input, weighted ? ['n', 'edges', 'start'] : ['n', 'edges']) || !integer(input.n, 1, 6) || !Array.isArray(input.edges) || input.edges.length > 12) fail('노드 1~6개, 간선 최대 12개여야 합니다.');
        if (weighted && !integer(input.start, 0, input.n - 1)) fail('시작 노드가 범위를 벗어났습니다.');
        const seen = new Set();
        for (const edge of input.edges) {
            if (!Array.isArray(edge) || edge.length !== (weighted ? 3 : 2) || !edge.slice(0, 2).every(x => integer(x, 0, input.n - 1)) || (weighted && !integer(edge[2], 0, 20))) fail('간선 끝점 또는 가중치(0~20)가 잘못되었습니다.');
            const key = `${edge[0]}:${edge[1]}`;
            if (seen.has(key)) fail('같은 방향의 중복 간선은 허용하지 않습니다.');
            seen.add(key);
        }
    } else if (id === 'knapsack') {
        if (!exact(input, ['weights', 'values', 'capacity']) || !Array.isArray(input.weights) || !Array.isArray(input.values) || input.weights.length !== input.values.length || input.weights.length > 5 || !integer(input.capacity, 0, 12) || !input.weights.every(x => integer(x, 1, 12)) || !input.values.every(x => integer(x, 0, 30))) fail('물건 최대 5개, 양의 무게, 가치 0~30, 용량 0~12여야 합니다.');
    } else if (id === 'two-pointers') {
        if (!exact(input, ['values', 'target']) || !Array.isArray(input.values) || input.values.length > 12 || !input.values.every(x => integer(x, 1, 20)) || !integer(input.target, 1, 100)) fail('원소 최대 12개인 양의 정수 배열과 양의 목표 합이 필요합니다.');
    } else if (['selection-sort', 'insertion-sort', 'merge-sort', 'quick-sort', 'lis'].includes(id)) {
        if (!exact(input, ['values']) || !Array.isArray(input.values) || input.values.length > 10 || !input.values.every(x => integer(x, -999, 999))) fail('정수 -999~999로 된 원소 최대 10개 배열이 필요합니다.');
    } else if (id === 'kruskal' || id === 'prim') {
        if (!exact(input, ['n', 'edges']) || !integer(input.n, 1, 6) || !Array.isArray(input.edges) || input.edges.length > 10) fail('노드 1~6개, 간선 최대 10개여야 합니다.');
        const seen = new Set();
        for (const edge of input.edges) {
            if (!Array.isArray(edge) || edge.length !== 3 || !edge.slice(0, 2).every(x => integer(x, 0, input.n - 1)) || !integer(edge[2], 0, 20)) fail('간선은 [노드, 노드, 가중치 0~20] 형식이어야 합니다.');
            if (edge[0] === edge[1]) fail('자기 자신으로 가는 간선은 허용하지 않습니다.');
            const key = `${Math.min(edge[0], edge[1])}:${Math.max(edge[0], edge[1])}`;
            if (seen.has(key)) fail('같은 두 노드 사이의 중복 간선은 허용하지 않습니다(무방향 그래프).');
            seen.add(key);
        }
    } else if (id === 'lcs') {
        if (!exact(input, ['a', 'b']) || typeof input.a !== 'string' || typeof input.b !== 'string' || !/^[A-Z]{0,7}$/.test(input.a) || !/^[A-Z]{0,7}$/.test(input.b)) fail('두 문자열은 영어 대문자 0~7자여야 합니다.');
    } else if (id === 'kmp') {
        if (!exact(input, ['text', 'pattern']) || typeof input.text !== 'string' || typeof input.pattern !== 'string' || !/^[A-Z]{0,12}$/.test(input.text) || !/^[A-Z]{1,6}$/.test(input.pattern)) fail('본문은 영어 대문자 0~12자, 패턴은 1~6자여야 합니다.');
    } else if (id === 'euclid') {
        if (!exact(input, ['a', 'b']) || !integer(input.a, 0, 9999) || !integer(input.b, 0, 9999)) fail('두 수는 0~9999 정수여야 합니다.');
    } else if (id === 'bellman-ford' || id === 'floyd-warshall') {
        const bellman = id === 'bellman-ford', maxNodes = bellman ? 6 : 5, maxEdges = bellman ? 10 : 12;
        if (!exact(input, bellman ? ['n', 'edges', 'start'] : ['n', 'edges']) || !integer(input.n, 1, maxNodes) || !Array.isArray(input.edges) || input.edges.length > maxEdges) fail(`노드 1~${maxNodes}개, 간선 최대 ${maxEdges}개여야 합니다.`);
        if (bellman && !integer(input.start, 0, input.n - 1)) fail('시작 노드가 범위를 벗어났습니다.');
        const seen = new Set();
        for (const edge of input.edges) {
            if (!Array.isArray(edge) || edge.length !== 3 || !edge.slice(0, 2).every(x => integer(x, 0, input.n - 1)) || !integer(edge[2], -9, 20)) fail('간선은 [출발, 도착, 가중치 −9~20] 형식이어야 합니다.');
            if (edge[0] === edge[1]) fail('자기 자신으로 가는 간선은 허용하지 않습니다.');
            const key = `${edge[0]}:${edge[1]}`;
            if (seen.has(key)) fail('같은 방향의 중복 간선은 허용하지 않습니다.');
            seen.add(key);
        }
        if (!bellman && hasNegativeCycle(input.n, input.edges)) fail('음수 사이클이 있으면 최단 거리가 정해지지 않습니다(벨만–포드로 찾아보세요).');
    } else if (id === 'a-star') {
        const cell = (value) => Array.isArray(value) && value.length === 2 && integer(value[0], 0, input.rows - 1) && integer(value[1], 0, input.cols - 1);
        if (!exact(input, ['rows', 'cols', 'walls', 'start', 'goal']) || !integer(input.rows, 1, 4) || !integer(input.cols, 1, 5) || !Array.isArray(input.walls)) fail('격자는 1~4행, 1~5열이어야 합니다.');
        if (!input.walls.every(cell) || !cell(input.start) || !cell(input.goal)) fail('벽·시작·도착은 격자 안의 [행, 열]이어야 합니다.');
        const walls = new Set(input.walls.map(([r, c]) => `${r},${c}`));
        if (walls.size !== input.walls.length) fail('같은 벽을 두 번 적을 수 없습니다.');
        if (walls.has(input.start.join(',')) || walls.has(input.goal.join(','))) fail('시작·도착 칸은 벽이 아니어야 합니다.');
    } else if (id === 'segment-tree') {
        if (!exact(input, ['values', 'operations']) || !Array.isArray(input.values) || input.values.length < 1 || input.values.length > 8 || !input.values.every(x => integer(x, -99, 99)) || !Array.isArray(input.operations) || input.operations.length > 6) fail('정수 −99~99로 된 원소 1~8개 배열과 최대 6개 연산이 필요합니다.');
        const n = input.values.length;
        for (const row of input.operations) {
            const ok = Array.isArray(row) && row.length === 3 && (row[0] === 0 ? integer(row[1], 0, n - 1) && integer(row[2], -99, 99) : row[0] === 1 && integer(row[1], 0, n - 1) && integer(row[2], row[1], n - 1));
            if (!ok) fail('연산은 [0(값 바꾸기), 위치, 새 값] 또는 [1(구간 합), 왼쪽, 오른쪽] 형식이어야 합니다.');
        }
    } else fail('지원하지 않는 학습 알고리즘입니다.');
}

export function learningProgram(id, input) {
    checkLearningInput(id, input);
    let vars, body, output, message;
    if (id === 'union-find') {
        const operations = input.operations;
        vars = { n: input.n, parent: Array.from({ length: input.n }, (_, i) => i), rank: zeros(input.n), kind: operations.map(x => x[0]), a: operations.map(x => x[1]), b: operations.map(x => x[2]), result: Array(operations.length).fill(-1), k: 0, x: 0, y: 0, tmp: 0 };
        const find = (v, event) => loop(op('!=', at('parent', v), v), [set(at('parent', v), at('parent', at('parent', v)), `compress-${event}`), set(v, at('parent', v), `find-${event}`)]);
        body = range('k', operations.length, [
            set('x', at('a', 'k'), 'select-a'), find('x', 'a'), set('y', at('b', 'k'), 'select-b'), find('y', 'b'),
            branch(eq(at('kind', 'k'), 1), [set(at('result', 'k'), ['choose', eq('x', 'y'), 1, 0], 'query')], [
                branch(op('!=', 'x', 'y'), [branch(lt(at('rank', 'x'), at('rank', 'y')), [set('tmp', 'x'), set('x', 'y'), set('y', 'tmp')]), set(at('parent', 'y'), 'x', 'union'), branch(eq(at('rank', 'x'), at('rank', 'y')), [set(at('rank', 'x'), add(at('rank', 'x'), 1), 'rank')])]),
            ]),
        ]);
        output = 'result';
        message = (event, s) => event === 'query' ? `${s.a[s.k]}번과 ${s.b[s.k]}번은 ${s.result[s.k] === 1 ? '같은' : '서로 다른'} 집합입니다.` : event === 'union' ? `${s.y}번 루트의 부모를 ${s.x}번 루트로 바꿉니다. 랭크가 작은 트리를 큰 쪽에 붙입니다.` : event.startsWith('compress') ? '부모를 조부모로 바꾸는 경로 반감으로 다음 루트 탐색을 짧게 만듭니다.' : event === 'rank' ? '두 루트의 랭크가 같았으므로 새 루트의 랭크를 1 늘립니다.' : '부모 배열을 따라 루트를 찾습니다. 루트는 자기 자신을 부모로 가집니다.';
    } else if (id === 'dijkstra') {
        const weights = Array(input.n * input.n).fill(INF);
        for (const [a, b, w] of input.edges) weights[a * input.n + b] = w;
        vars = { n: input.n, weights, dist: Array(input.n).fill(INF), done: zeros(input.n), parent: Array(input.n).fill(-1), round: 0, v: 0, u: -1, best: INF, candidate: 0 };
        const weight = at('weights', add(mul('u', 'n'), 'v'));
        body = [set(at('dist', input.start), 0, 'start'), ...range('round', 'n', [
            set('u', -1), set('best', INF), ...range('v', 'n', [branch(and(eq(at('done', 'v'), 0), lt(at('dist', 'v'), 'best')), [set('best', at('dist', 'v')), set('u', 'v')])]),
            branch(op('!=', 'u', -1), [set(at('done', 'u'), 1, 'settle'), ...range('v', 'n', [branch(and(lt(weight, INF), eq(at('done', 'v'), 0)), [set('candidate', add(at('dist', 'u'), weight), 'candidate'), branch(lt('candidate', at('dist', 'v')), [set(at('dist', 'v'), 'candidate', 'relax'), set(at('parent', 'v'), 'u', 'parent')])])])]),
        ])];
        output = 'dist';
        message = (event, s) => event === 'start' ? `${input.start}번에서 시작하므로 시작 거리는 0입니다. ∞는 아직 경로를 모른다는 뜻입니다.` : event === 'settle' ? `미확정 노드 중 거리가 가장 작은 ${s.u}번의 거리 ${s.dist[s.u]}를 확정합니다.` : event === 'candidate' ? `${s.u}번을 거쳐 ${s.v}번으로 가면 거리 ${s.candidate}입니다. 현재 거리와 비교합니다.` : event === 'relax' ? `${s.v}번의 거리를 더 짧은 ${s.dist[s.v]}로 바꿉니다.` : `${s.v}번 최단 경로의 이전 노드를 ${s.u}번으로 기록합니다.`;
    } else if (id === 'knapsack') {
        const width = input.capacity + 1;
        vars = { n: input.weights.length, cap: input.capacity, width, weights: [...input.weights], values: [...input.values], dp: zeros((input.weights.length + 1) * width), i: 0, c: 0, pos: 0, previous: 0, candidate: 0, result: 0 };
        body = [...range('i', add('n', 1), [...range('c', 'width', [
            set('pos', add(mul('i', 'width'), 'c')), set('previous', add(mul(sub('i', 1), 'width'), 'c')), set(at('dp', 'pos'), at('dp', 'previous'), 'skip'),
            branch(op('<=', at('weights', sub('i', 1)), 'c'), [set('candidate', add(at('dp', sub('previous', at('weights', sub('i', 1)))), at('values', sub('i', 1))), 'candidate'), branch(lt(at('dp', 'pos'), 'candidate'), [set(at('dp', 'pos'), 'candidate', 'take')])]),
        ])], 1), set('result', at('dp', add(mul('n', 'width'), 'cap')))];
        output = 'result';
        message = (event, s) => event === 'skip' ? `물건 ${s.i}개, 용량 ${s.c}인 칸에 이전 행의 값 ${s.dp[s.pos]}를 먼저 복사합니다. 이번 물건을 고르지 않은 경우입니다.` : event === 'candidate' ? `이번 물건을 고르면 이전 행의 남은 용량 칸에 가치를 더해 ${s.candidate}가 됩니다. 같은 물건을 다시 사용하지 않습니다.` : `선택한 경우가 더 크므로 현재 칸을 ${s.dp[s.pos]}로 바꿉니다.`;
    } else if (id === 'topological-sort') {
        const edges = [], starts = [0], indegree = zeros(input.n);
        for (const [, b] of input.edges) indegree[b]++;
        for (let u = 0; u < input.n; u++) { edges.push(...input.edges.filter(edge => edge[0] === u).map(edge => edge[1])); starts.push(edges.length); }
        vars = { n: input.n, starts, edges, indegree, queue: Array(input.n).fill(-1), head: 0, tail: 0, order: Array(input.n).fill(-1), count: 0, v: 0, current: -1, e: 0 };
        body = [...range('v', 'n', [branch(eq(at('indegree', 'v'), 0), [set(at('queue', 'tail'), 'v'), set('tail', add('tail', 1), 'enqueue-start')])]), loop(lt('head', 'tail'), [
            set('current', at('queue', 'head')), set('head', add('head', 1), 'dequeue'), set(at('order', 'count'), 'current'), set('count', add('count', 1), 'output'),
            set('e', at('starts', 'current')), loop(lt('e', at('starts', add('current', 1))), [set('v', at('edges', 'e')), set(at('indegree', 'v'), sub(at('indegree', 'v'), 1), 'decrease'), branch(eq(at('indegree', 'v'), 0), [set(at('queue', 'tail'), 'v'), set('tail', add('tail', 1), 'enqueue')]), set('e', add('e', 1))]),
        ])];
        output = 'order';
        message = (event, s) => event.startsWith('enqueue') ? `${s.v}번의 진입 차수가 0이므로 처리 가능한 큐 뒤에 넣습니다.` : event === 'dequeue' ? `${s.current}번을 큐 앞에서 꺼냅니다.` : event === 'output' ? `${s.current}번을 결과 순서에 추가했습니다. 현재 ${s.count}개를 처리했습니다.` : `${s.current}번에서 ${s.v}번으로 가는 간선을 제거한 것으로 보고 진입 차수를 ${s.indegree[s.v]}로 줄입니다.`;
    } else if (id === 'selection-sort') {
        vars = { values: [...input.values], n: input.values.length, i: 0, j: 0, minIndex: 0, candidate: 0, tmp: 0 };
        body = range('i', sub('n', 1), [
            set('minIndex', 'i', 'start-pass'),
            ...range('j', 'n', [set('candidate', at('values', 'j'), 'compare'), branch(lt('candidate', at('values', 'minIndex')), [set('minIndex', 'j', 'new-min')])], add('i', 1)),
            branch(ne('minIndex', 'i'), swap('values', 'i', 'minIndex', 'swap')),
        ]);
        output = 'values';
        message = (event, s) => event === 'start-pass' ? `${s.i}번 자리에 올 값을 찾습니다. 우선 values[${s.i}]=${s.values[s.i]}를 최솟값 후보로 둡니다.` : event === 'compare' ? `values[${s.j}]=${s.candidate}와 현재 후보 values[${s.minIndex}]=${s.values[s.minIndex]}를 비교합니다.` : event === 'new-min' ? `${s.values[s.minIndex]}가 더 작아 ${s.minIndex}번을 새 후보로 기억합니다.` : `가장 작은 값을 ${s.i}번 자리와 교환했습니다. 0~${s.i}번은 정렬이 끝났습니다.`;
    } else if (id === 'insertion-sort') {
        vars = { values: [...input.values], n: input.values.length, i: 0, j: 0, key: 0 };
        body = range('i', 'n', [
            set('key', at('values', 'i'), 'pick'), set('j', sub('i', 1)),
            loop(and(le(0, 'j'), lt('key', at('values', 'j'))), [set(at('values', add('j', 1)), at('values', 'j'), 'shift'), set('j', sub('j', 1))]),
            set(at('values', add('j', 1)), 'key', 'insert'),
        ], 1);
        output = 'values';
        message = (event, s) => event === 'pick' ? `values[${s.i}]=${s.key}를 꺼냅니다. 왼쪽 0~${s.i - 1}번은 이미 정렬되어 있습니다.` : event === 'shift' ? `${s.values[s.j + 1]}가 ${s.key}보다 커서 한 칸 뒤(${s.j + 1}번)로 밀었습니다.` : `${s.key}를 ${s.j + 1}번 자리에 넣었습니다. 이제 0~${s.i}번이 정렬되었습니다.`;
    } else if (id === 'merge-sort') {
        vars = { values: [...input.values], n: input.values.length, temp: zeros(input.values.length), width: 1, left: 0, mid: 0, right: 0, i: 0, j: 0, k: 0 };
        const end = (expr) => choose(lt(expr, 'n'), expr, 'n');
        body = [loop(lt('width', 'n'), [
            set('left', 0),
            loop(lt('left', 'n'), [
                set('mid', end(add('left', 'width'))), set('right', end(add('left', mul(2, 'width'))), 'split'),
                set('i', 'left'), set('j', 'mid'), set('k', 'left'),
                loop(and(lt('i', 'mid'), lt('j', 'right')), [
                    branch(le(at('values', 'i'), at('values', 'j')),
                        [set(at('temp', 'k'), at('values', 'i'), 'take-left'), set('i', add('i', 1))],
                        [set(at('temp', 'k'), at('values', 'j'), 'take-right'), set('j', add('j', 1))]),
                    set('k', add('k', 1)),
                ]),
                loop(lt('i', 'mid'), [set(at('temp', 'k'), at('values', 'i'), 'rest-left'), set('i', add('i', 1)), set('k', add('k', 1))]),
                loop(lt('j', 'right'), [set(at('temp', 'k'), at('values', 'j'), 'rest-right'), set('j', add('j', 1)), set('k', add('k', 1))]),
                ...range('k', 'right', [set(at('values', 'k'), at('temp', 'k'), 'write-back')], 'left'),
                set('left', add('left', mul(2, 'width'))),
            ]),
            set('width', mul('width', 2), 'next-width'),
        ])];
        output = 'values';
        message = (event, s) => event === 'split' ? `크기 ${s.width}인 정렬된 두 구간 [${s.left}, ${s.mid})와 [${s.mid}, ${s.right})를 병합합니다.` : event === 'take-left' || event === 'take-right' ? `두 구간의 맨 앞 값 중 작은 ${s.temp[s.k]}를 temp[${s.k}]에 둡니다. 같으면 왼쪽을 먼저 가져와 순서를 지킵니다(안정 정렬).` : event.startsWith('rest') ? `한쪽 구간이 끝나 남은 ${s.temp[s.k]}를 그대로 temp[${s.k}]에 복사합니다.` : event === 'write-back' ? `병합한 값 temp[${s.k}]=${s.temp[s.k]}를 values[${s.k}]에 씁니다.` : `이번 크기의 병합을 모두 마쳤습니다. 다음에는 크기 ${s.width}인 구간끼리 병합합니다.`;
    } else if (id === 'quick-sort') {
        vars = { values: [...input.values], n: input.values.length, stack: zeros(Math.max(2, 2 * input.values.length)), top: 0, low: 0, high: 0, pivot: 0, i: 0, j: 0, candidate: 0, tmp: 0 };
        const push = (low, high, event) => [set(at('stack', 'top'), low), set(at('stack', add('top', 1)), high), set('top', add('top', 2), event)];
        body = [
            branch(lt(1, 'n'), push(0, sub('n', 1), 'push-all')),
            loop(lt(0, 'top'), [
                set('top', sub('top', 2)), set('low', at('stack', 'top')), set('high', at('stack', add('top', 1)), 'pop'),
                set('pivot', at('values', 'high'), 'pivot'), set('i', 'low'),
                ...range('j', 'high', [
                    set('candidate', at('values', 'j'), 'compare'),
                    branch(lt('candidate', 'pivot'), [...swap('values', 'i', 'j', 'swap-small'), set('i', add('i', 1))]),
                ], 'low'),
                ...swap('values', 'i', 'high', 'place-pivot'),
                branch(lt('low', sub('i', 1)), push('low', sub('i', 1), 'push-left')),
                branch(lt(add('i', 1), 'high'), push(add('i', 1), 'high', 'push-right')),
            ]),
        ];
        output = 'values';
        message = (event, s) => event === 'push-all' ? `정렬할 전체 구간 [0, ${s.n - 1}]을 스택에 넣습니다. 재귀 호출 대신 스택에 남은 일을 쌓습니다.` : event === 'pop' ? `스택에서 구간 [${s.low}, ${s.high}]를 꺼내 분할합니다.` : event === 'pivot' ? `구간의 마지막 값 ${s.pivot}을 피벗으로 정합니다(Lomuto 분할).` : event === 'compare' ? `values[${s.j}]=${s.candidate}를 피벗 ${s.pivot}과 비교합니다.` : event === 'swap-small' ? `피벗보다 작은 ${s.values[s.i]}를 왼쪽 묶음 끝(${s.i}번)으로 옮겼습니다.` : event === 'place-pivot' ? `피벗 ${s.pivot}을 ${s.i}번에 두었습니다. 왼쪽은 모두 작고 오른쪽은 크거나 같습니다.` : `원소가 둘 이상인 ${event === 'push-left' ? '왼쪽' : '오른쪽'} 구간 [${s.stack[s.top - 2]}, ${s.stack[s.top - 1]}]을 나중에 정렬하려고 스택에 넣습니다.`;
    } else if (id === 'kruskal') {
        const m = input.edges.length;
        vars = { n: input.n, m, ea: input.edges.map(e => e[0]), eb: input.edges.map(e => e[1]), ew: input.edges.map(e => e[2]), parent: Array.from({ length: input.n }, (_, i) => i), chosen: zeros(m), total: 0, count: 0, i: 0, j: 0, x: 0, y: 0, tmp: 0 };
        const swapEdge = [...swap('ea', 'j', sub('j', 1)), ...swap('eb', 'j', sub('j', 1)), ...swap('ew', 'j', sub('j', 1), 'sort-swap')];
        const find = (v, event) => loop(ne(at('parent', v), v), [set(v, at('parent', v), event)]);
        body = [
            ...range('i', 'm', [set('j', 'i'), loop(and(lt(0, 'j'), lt(at('ew', 'j'), at('ew', sub('j', 1)))), [...swapEdge, set('j', sub('j', 1))])], 1),
            set('i', 0),
            loop(and(lt('i', 'm'), lt('count', sub('n', 1))), [
                set('x', at('ea', 'i'), 'consider'), find('x', 'find-a'), set('y', at('eb', 'i')), find('y', 'find-b'),
                branch(ne('x', 'y'),
                    [set(at('parent', 'y'), 'x', 'union'), set(at('chosen', 'i'), 1), set('total', add('total', at('ew', 'i'))), set('count', add('count', 1), 'take')],
                    [set(at('chosen', 'i'), -1, 'reject')]),
                set('i', add('i', 1)),
            ]),
        ];
        output = 'total';
        message = (event, s) => event === 'sort-swap' ? `가중치가 작은 간선이 앞에 오도록 ${s.j}번과 ${s.j - 1}번 간선을 바꿨습니다(삽입 정렬).` : event === 'consider' ? `${s.i}번째로 가벼운 간선 ${s.ea[s.i]}–${s.eb[s.i]} (가중치 ${s.ew[s.i]})를 검토합니다.` : event.startsWith('find') ? `부모를 따라 올라가 루트 ${event === 'find-a' ? s.x : s.y}번에 도착했습니다.` : event === 'union' ? `두 끝의 루트가 달라 ${s.y}번 루트를 ${s.x}번 아래에 붙입니다.` : event === 'take' ? `간선을 선택했습니다. 선택 ${s.count}개, 가중치 합 ${s.total}입니다.` : `두 끝이 이미 같은 집합이라 이 간선을 고르면 사이클이 생깁니다. 건너뜁니다.`;
    } else if (id === 'lis') {
        const n = input.values.length;
        vars = { values: [...input.values], n, dp: Array(n).fill(1), prev: Array(n).fill(-1), i: 0, j: 0, candidate: 0, best: 0, bestEnd: -1 };
        body = range('i', 'n', [
            ...range('j', 'i', [branch(lt(at('values', 'j'), at('values', 'i')), [
                set('candidate', add(at('dp', 'j'), 1), 'compare'),
                branch(lt(at('dp', 'i'), 'candidate'), [set(at('dp', 'i'), 'candidate', 'extend'), set(at('prev', 'i'), 'j', 'link')]),
            ])]),
            branch(lt('best', at('dp', 'i')), [set('best', at('dp', 'i'), 'best'), set('bestEnd', 'i')]),
        ]);
        output = 'best';
        message = (event, s) => event === 'compare' ? `values[${s.j}]=${s.values[s.j]} < values[${s.i}]=${s.values[s.i]}이므로 ${s.j}번에서 끝나는 수열 뒤에 붙이면 길이 ${s.candidate}입니다.` : event === 'extend' ? `${s.i}번에서 끝나는 가장 긴 증가 수열의 길이를 ${s.dp[s.i]}로 갱신합니다.` : event === 'link' ? `복원용으로 ${s.i}번 앞의 원소가 ${s.j}번임을 기록합니다.` : `지금까지 가장 긴 증가 부분 수열의 길이는 ${s.best}입니다.`;
    } else if (id === 'lcs') {
        const a = charCodes(input.a), b = charCodes(input.b), width = b.length + 1;
        vars = { a, b, n: a.length, m: b.length, width, dp: zeros((a.length + 1) * width), i: 0, j: 0, pos: 0, result: 0 };
        body = [
            ...range('i', add('n', 1), [...range('j', 'width', [
                set('pos', add(mul('i', 'width'), 'j')),
                branch(eq(at('a', sub('i', 1)), at('b', sub('j', 1))),
                    [set(at('dp', 'pos'), add(at('dp', sub(sub('pos', 'width'), 1)), 1), 'match')],
                    [branch(lt(at('dp', sub('pos', 'width')), at('dp', sub('pos', 1))),
                        [set(at('dp', 'pos'), at('dp', sub('pos', 1)), 'take-left')],
                        [set(at('dp', 'pos'), at('dp', sub('pos', 'width')), 'take-up')])]),
            ], 1)], 1),
            set('result', at('dp', add(mul('n', 'width'), 'm'))),
        ];
        output = 'result';
        const ch = (code) => String.fromCharCode(code);
        message = (event, s) => event === 'match' ? `a[${s.i - 1}]=${ch(s.a[s.i - 1])}와 b[${s.j - 1}]=${ch(s.b[s.j - 1])}가 같아 대각선 위 칸에 1을 더한 ${s.dp[s.pos]}입니다.` : `a[${s.i - 1}]=${ch(s.a[s.i - 1])}와 b[${s.j - 1}]=${ch(s.b[s.j - 1])}가 달라 ${event === 'take-left' ? '왼쪽' : '위쪽'} 칸의 더 큰 값 ${s.dp[s.pos]}를 가져옵니다.`;
    } else if (id === 'kmp') {
        const t = charCodes(input.text), p = charCodes(input.pattern);
        vars = { t, p, n: t.length, m: p.length, fail: zeros(p.length), starts: Array(t.length).fill(-1), count: 0, i: 0, k: 0, q: 0, c: 0 };
        body = [
            ...range('i', 'm', [
                loop(and(lt(0, 'k'), ne(at('p', 'i'), at('p', 'k'))), [set('k', at('fail', sub('k', 1)), 'fail-back')]),
                branch(eq(at('p', 'i'), at('p', 'k')), [set('k', add('k', 1), 'fail-extend')]),
                set(at('fail', 'i'), 'k', 'fail-set'),
            ], 1),
            ...range('i', 'n', [
                set('c', at('t', 'i'), 'read'),
                loop(and(lt(0, 'q'), ne('c', at('p', 'q'))), [set('q', at('fail', sub('q', 1)), 'jump')]),
                branch(eq('c', at('p', 'q')), [set('q', add('q', 1), 'advance')]),
                branch(eq('q', 'm'), [set(at('starts', 'count'), add(sub('i', 'm'), 1)), set('count', add('count', 1), 'found'), set('q', at('fail', sub('q', 1)), 'resume')]),
            ]),
        ];
        output = 'count';
        const ch = (code) => String.fromCharCode(code);
        message = (event, s) => event === 'fail-back' ? `p[${s.i}]=${ch(s.p[s.i])}가 이어지지 않아, 길이 ${s.k}인 더 짧은 접두사(fail 값)로 물러나 다시 비교합니다.` : event === 'fail-extend' ? `p[${s.i}]=${ch(s.p[s.i])}가 접두사의 다음 글자와 같아 일치 길이가 ${s.k}로 늘었습니다.` : event === 'fail-set' ? `fail[${s.i}]=${s.k}: 패턴의 앞 ${s.i + 1}글자에서 접두사이면서 접미사인 가장 긴 길이입니다.` : event === 'read' ? `본문 t[${s.i}]=${ch(s.c)}를 읽습니다. 지금까지 패턴의 앞 ${s.q}글자가 일치한 상태입니다.` : event === 'jump' ? `${ch(s.c)}가 이어지지 않아 본문을 되돌리지 않고 패턴 위치만 fail 값 ${s.q}로 옮깁니다.` : event === 'advance' ? `${ch(s.c)}가 패턴의 다음 글자와 같아 일치 길이가 ${s.q}가 되었습니다.` : event === 'found' ? `패턴 전체가 일치했습니다. 본문 ${s.starts[s.count - 1]}번 위치에서 시작하며 지금까지 ${s.count}번 찾았습니다.` : `겹치는 다음 일치를 놓치지 않도록 일치 길이를 fail[${s.m - 1}]=${s.q}로 줄이고 이어서 찾습니다.`;
    } else if (id === 'euclid') {
        vars = { a: input.a, b: input.b, r: 0, count: 0 };
        body = [loop(ne('b', 0), [set('count', add('count', 1)), set('r', mod('a', 'b'), 'remainder'), set('a', 'b'), set('b', 'r', 'shift')])];
        output = 'a';
        message = (event, s) => event === 'remainder' ? `${s.a}를 ${s.b}로 나눈 나머지는 ${s.r}입니다.${s.a < s.b ? ' a가 b보다 작으면 나머지가 a 자신이라 다음 줄에서 두 수가 자리를 바꿉니다.' : ''}` : `gcd(a, b) = gcd(b, a mod b)이므로 두 수를 (${s.a}, ${s.b})로 바꿉니다.${s.b === 0 ? ' b가 0이 되어 a가 최대공약수입니다.' : ''}`;
    } else if (id === 'bellman-ford') {
        const m = input.edges.length;
        vars = { n: input.n, m, ea: input.edges.map(e => e[0]), eb: input.edges.map(e => e[1]), ew: input.edges.map(e => e[2]), dist: Array(input.n).fill(INF), parent: Array(input.n).fill(-1), bad: zeros(input.n), round: 0, changed: 1, e: 0, x: 0, y: 0, candidate: 0, negative: 0, v: 0 };
        const ends = [set('x', at('ea', 'e')), set('y', at('eb', 'e'))];
        body = [
            set(at('dist', input.start), 0, 'start'),
            loop(and(lt('round', sub('n', 1)), eq('changed', 1)), [
                set('changed', 0, 'round-start'),
                ...range('e', 'm', [...ends, branch(lt(at('dist', 'x'), INF), [
                    set('candidate', add(at('dist', 'x'), at('ew', 'e')), 'candidate'),
                    branch(lt('candidate', at('dist', 'y')), [set(at('parent', 'y'), 'x'), set(at('dist', 'y'), 'candidate', 'relax'), set('changed', 1)]),
                ])]),
                set('round', add('round', 1)),
            ]),
            ...range('e', 'm', [...ends, branch(and(lt(at('dist', 'x'), INF), lt(add(at('dist', 'x'), at('ew', 'e')), at('dist', 'y'))), [set('negative', 1), set(at('bad', 'y'), 1, 'detect')])]),
            ...range('round', 'n', [...range('e', 'm', [...ends, branch(and(eq(at('bad', 'x'), 1), eq(at('bad', 'y'), 0)), [set(at('bad', 'y'), 1, 'spread')])])]),
            ...range('v', 'n', [branch(eq(at('bad', 'v'), 1), [set(at('dist', 'v'), -INF, 'minus-inf')])]),
        ];
        output = 'dist';
        message = (event, s) => event === 'start' ? `${input.start}번에서 시작하므로 시작 거리는 0입니다. 1000000(∞)은 아직 경로를 모른다는 뜻입니다.` : event === 'round-start' ? `${s.round + 1}번째 라운드: 모든 간선을 차례로 한 번씩 확인합니다. 최단 경로는 간선이 최대 ${s.n - 1}개라 최대 ${s.n - 1}라운드면 충분합니다.` : event === 'candidate' ? `간선 ${s.x} → ${s.y} (가중치 ${s.ew[s.e]})를 거치면 거리 ${s.candidate}입니다. 현재 ${s.y}번 거리 ${s.dist[s.y] === INF ? '∞' : s.dist[s.y]}와 비교합니다.` : event === 'relax' ? `${s.y}번의 거리를 ${s.dist[s.y]}로 줄이고 이전 노드를 ${s.x}번으로 기록합니다.` : event === 'detect' ? `라운드를 다 돌았는데도 ${s.x} → ${s.y} 간선으로 거리가 더 줄어듭니다. 음수 사이클이 있다는 뜻이라 ${s.y}번을 표시합니다.` : event === 'spread' ? `표시된 ${s.x}번에서 갈 수 있는 ${s.y}번도 음수 사이클을 돌아 거리를 끝없이 줄일 수 있습니다.` : `${s.v}번은 거리가 끝없이 줄어들므로 −∞(-1000000)로 표시합니다.`;
    } else if (id === 'floyd-warshall') {
        const n = input.n, dist = Array.from({ length: n * n }, (_, k) => (k % (n + 1) === 0 ? 0 : INF));
        for (const [a, b, w] of input.edges) dist[a * n + b] = w;
        vars = { n, dist, k: 0, i: 0, j: 0, candidate: 0 };
        const cell = (r, c) => at('dist', add(mul(r, 'n'), c));
        body = range('k', 'n', [...range('i', 'n', [...range('j', 'n', [
            branch(and(lt(cell('i', 'k'), INF), lt(cell('k', 'j'), INF)), [
                set('candidate', add(cell('i', 'k'), cell('k', 'j')), 'candidate'),
                branch(lt('candidate', cell('i', 'j')), [set(cell('i', 'j'), 'candidate', 'update')]),
            ]),
        ])])]);
        output = 'dist';
        const show = (value) => (value === INF ? '∞' : value);
        message = (event, s) => event === 'candidate' ? `${s.i} → ${s.k} → ${s.j}: ${show(s.dist[s.i * s.n + s.k])} + ${show(s.dist[s.k * s.n + s.j])} = ${s.candidate}. 지금 아는 ${s.i} → ${s.j} 거리 ${show(s.dist[s.i * s.n + s.j])}와 비교합니다.` : `${s.k}번을 거쳐 가는 편이 더 짧아 ${s.i} → ${s.j} 거리를 ${s.dist[s.i * s.n + s.j]}로 바꿉니다.`;
    } else if (id === 'a-star') {
        const n = input.rows * input.cols, { starts, edges } = gridNeighbors(input), [gr, gc] = input.goal;
        const start = input.start[0] * input.cols + input.start[1], goal = gr * input.cols + gc;
        vars = { n, goal, starts, edges, h: Array.from({ length: n }, (_, k) => Math.abs(Math.floor(k / input.cols) - gr) + Math.abs((k % input.cols) - gc)), g: Array(n).fill(INF), inOpen: zeros(n), inClosed: zeros(n), parent: Array(n).fill(-1), cur: -1, bestF: INF, bestH: INF, f: 0, v: 0, e: 0, candidate: 0, running: 1, expanded: 0, result: -1 };
        body = [
            set(at('g', start), 0), set(at('inOpen', start), 1, 'start'),
            loop(eq('running', 1), [
                set('cur', -1), set('bestF', INF), set('bestH', INF),
                ...range('v', 'n', [branch(eq(at('inOpen', 'v'), 1), [
                    set('f', add(at('g', 'v'), at('h', 'v'))),
                    branch(or(lt('f', 'bestF'), and(eq('f', 'bestF'), lt(at('h', 'v'), 'bestH'))), [set('bestF', 'f'), set('bestH', at('h', 'v')), set('cur', 'v')]),
                ])]),
                branch(eq('cur', -1), [set('running', 0, 'no-path')], [
                    set(at('inOpen', 'cur'), 0), set(at('inClosed', 'cur'), 1), set('expanded', add('expanded', 1), 'expand'),
                    branch(eq('cur', 'goal'), [set('result', at('g', 'cur')), set('running', 0, 'reach')], [
                        set('e', at('starts', 'cur')),
                        loop(lt('e', at('starts', add('cur', 1))), [
                            set('v', at('edges', 'e')),
                            branch(eq(at('inClosed', 'v'), 0), [
                                set('candidate', add(at('g', 'cur'), 1)),
                                branch(lt('candidate', at('g', 'v')), [set(at('g', 'v'), 'candidate'), set(at('parent', 'v'), 'cur'), set(at('inOpen', 'v'), 1, 'open')]),
                            ]),
                            set('e', add('e', 1)),
                        ]),
                    ]),
                ]),
            ]),
        ];
        output = 'result';
        const name = (k) => `(${Math.floor(k / input.cols)},${k % input.cols})`;
        message = (event, s) => event === 'start' ? `시작 칸 ${name(start)}의 g(지나온 거리)는 0입니다. h는 도착까지의 맨해튼 거리(벽 무시)로, 실제 거리보다 크지 않습니다.` : event === 'expand' ? `열린 목록에서 f = g + h가 가장 작은 칸 ${name(s.cur)} (g ${s.g[s.cur]} + h ${s.h[s.cur]} = ${s.g[s.cur] + s.h[s.cur]})을 꺼내 닫습니다. 지금까지 ${s.expanded}칸을 꺼냈습니다.` : event === 'open' ? `${name(s.v)}로 가는 더 짧은 길(g ${s.g[s.v]})을 찾아 이전 칸을 ${name(s.cur)}로 기록하고 열린 목록에 넣습니다. f = ${s.g[s.v]} + ${s.h[s.v]} = ${s.g[s.v] + s.h[s.v]}.` : event === 'reach' ? `도착 칸을 꺼냈습니다. 최단 이동 횟수는 ${s.result}이고, ${s.expanded}칸만 꺼내 확인했습니다.` : '열린 목록이 비었습니다. 시작 칸에서 도착 칸으로 가는 길이 없습니다.';
    } else if (id === 'prim') {
        const weights = Array(input.n * input.n).fill(INF);
        for (const [a, b, w] of input.edges) { weights[a * input.n + b] = w; weights[b * input.n + a] = w; }
        vars = { n: input.n, weights, key: Array(input.n).fill(INF), inTree: zeros(input.n), parent: Array(input.n).fill(-1), total: 0, count: 0, round: 0, u: -1, best: 0, v: 0 };
        const weight = at('weights', add(mul('u', 'n'), 'v'));
        body = [
            set(at('key', 0), 0, 'start'),
            ...range('round', 'n', [
                set('u', -1), set('best', INF + 1),
                ...range('v', 'n', [branch(and(eq(at('inTree', 'v'), 0), lt(at('key', 'v'), 'best')), [set('best', at('key', 'v')), set('u', 'v')])]),
                branch(eq(at('parent', 'u'), -1), [set(at('inTree', 'u'), 1, 'root')], [set(at('inTree', 'u'), 1), set('total', add('total', at('key', 'u'))), set('count', add('count', 1), 'take')]),
                ...range('v', 'n', [branch(and(eq(at('inTree', 'v'), 0), lt(weight, at('key', 'v'))), [set(at('parent', 'v'), 'u'), set(at('key', 'v'), weight, 'update')])]),
            ]),
        ];
        output = 'total';
        message = (event, s) => event === 'start' ? '0번 노드에서 트리를 키웁니다. key[v]는 지금 트리와 v를 잇는 가장 가벼운 간선의 가중치입니다.' : event === 'root' ? `${s.u}번을 트리에 넣습니다.${s.u === 0 ? '' : ' 지금 트리와 이어진 노드가 없어 이 노드부터 새 트리를 시작합니다(최소 신장 숲).'}` : event === 'take' ? `트리 밖에서 key가 가장 작은 ${s.u}번을 간선 ${s.parent[s.u]}–${s.u} (가중치 ${s.key[s.u]})로 잇습니다. 선택 ${s.count}개, 가중치 합 ${s.total}입니다.` : `${s.u}번이 트리에 들어와 ${s.v}번까지 가중치 ${s.key[s.v]} 간선으로 더 싸게 이을 수 있어 key를 바꿉니다.`;
    } else if (id === 'topological-sort-dfs') {
        const { starts, edges } = adjacency(input.n, input.edges);
        vars = { n: input.n, starts, edges, nextEdge: starts.slice(0, input.n), state: zeros(input.n), stack: zeros(input.n), top: 0, order: Array(input.n).fill(-1), pos: input.n, cycle: 0, s: 0, u: 0, v: 0, i: 0 };
        const push = (node, event) => [set(at('stack', 'top'), node), set('top', add('top', 1)), set(at('state', node), 1, event)];
        body = [
            ...range('s', 'n', [branch(and(eq(at('state', 's'), 0), eq('cycle', 0)), [
                ...push('s', 'root'),
                loop(and(lt(0, 'top'), eq('cycle', 0)), [
                    set('u', at('stack', sub('top', 1))),
                    branch(lt(at('nextEdge', 'u'), at('starts', add('u', 1))), [
                        set('v', at('edges', at('nextEdge', 'u'))), set(at('nextEdge', 'u'), add(at('nextEdge', 'u'), 1), 'check'),
                        branch(eq(at('state', 'v'), 0), push('v', 'visit'), [branch(eq(at('state', 'v'), 1), [set('cycle', 1, 'cycle')])]),
                    ], [
                        set(at('state', 'u'), 2), set('top', sub('top', 1)), set('pos', sub('pos', 1)), set(at('order', 'pos'), 'u', 'finish-node'),
                    ]),
                ]),
            ])]),
            branch(eq('cycle', 1), range('i', 'n', [set(at('order', 'i'), -1, 'clear')])),
        ];
        output = 'order';
        const status = ['처음 보는', '아직 처리 중인(스택에 있는)', '이미 끝난'];
        message = (event, s) => event === 'root' ? `${s.s}번은 아직 방문하지 않았으므로 여기서 DFS를 시작합니다.` : event === 'check' ? `${s.u}번의 다음 간선 ${s.u} → ${s.v}를 확인합니다. ${s.v}번은 ${status[s.state[s.v]]} 노드입니다.` : event === 'visit' ? `${s.v}번으로 내려가 스택에 쌓습니다.` : event === 'cycle' ? `${s.v}번은 아직 처리 중인데 다시 돌아왔습니다. 방향 사이클이 있어 위상 순서를 만들 수 없습니다.` : event === 'finish-node' ? `${s.u}번은 나가는 간선을 모두 확인했습니다. 끝난 순서의 반대가 위상 순서이므로 결과의 ${s.pos}번 자리(뒤에서부터)에 둡니다.` : '사이클이 있어 만든 순서를 쓸 수 없으므로 결과를 −1로 지웁니다.';
    } else if (id === 'segment-tree') {
        const n = input.values.length;
        let size = 1;
        while (size < n) size *= 2;
        const ops = input.operations;
        vars = { n, size, m: ops.length, values: [...input.values], tree: zeros(2 * size), kind: ops.map(x => x[0]), oa: ops.map(x => x[1]), ob: ops.map(x => x[2]), answers: zeros(ops.filter(x => x[0] === 1).length), q: 0, k: 0, i: 0, pos: 0, l: 0, r: 0, sum: 0 };
        const tree = (k) => at('tree', k), children = (k) => add(tree(mul(2, k)), tree(add(mul(2, k), 1)));
        body = [
            ...range('i', 'n', [set(tree(add('size', 'i')), at('values', 'i'), 'leaf')]),
            set('i', sub('size', 1)),
            loop(lt(0, 'i'), [set(tree('i'), children('i'), 'build'), set('i', sub('i', 1))]),
            ...range('k', 'm', [branch(eq(at('kind', 'k'), 0), [
                set('pos', add('size', at('oa', 'k'))), set(tree('pos'), at('ob', 'k'), 'update-leaf'), set('pos', div('pos', 2)),
                loop(lt(0, 'pos'), [set(tree('pos'), children('pos'), 'update-up'), set('pos', div('pos', 2))]),
            ], [
                set('sum', 0), set('l', add('size', at('oa', 'k'))), set('r', add(add('size', at('ob', 'k')), 1), 'query-start'),
                loop(lt('l', 'r'), [
                    branch(eq(mod('l', 2), 1), [set('sum', add('sum', tree('l')), 'take-left'), set('l', add('l', 1))]),
                    branch(eq(mod('r', 2), 1), [set('r', sub('r', 1)), set('sum', add('sum', tree('r')), 'take-right')]),
                    set('l', div('l', 2)), set('r', div('r', 2), 'climb'),
                ]),
                set(at('answers', 'q'), 'sum', 'answer'), set('q', add('q', 1)),
            ])]),
        ];
        output = 'answers';
        message = (event, s) => event === 'leaf' ? `values[${s.i}]=${s.values[s.i]}를 잎 노드 tree[${s.size + s.i}]에 넣습니다. 잎은 size(${s.size})번부터 시작합니다.` : event === 'build' ? `tree[${s.i}] = tree[${2 * s.i}] + tree[${2 * s.i + 1}] = ${s.tree[s.i]}. 부모는 두 자식 구간의 합입니다.` : event === 'update-leaf' ? `values[${s.oa[s.k]}]를 ${s.ob[s.k]}로 바꿉니다. 잎 tree[${s.pos}]부터 고칩니다.` : event === 'update-up' ? `부모 tree[${s.pos}]를 두 자식의 합 ${s.tree[s.pos]}로 다시 계산합니다. 루트까지 한 층에 한 노드씩만 고칩니다.` : event === 'query-start' ? `구간 [${s.oa[s.k]}, ${s.ob[s.k]}]의 합을 구합니다. 잎 위치로 바꾸면 l=${s.l}, r=${s.r} (r은 포함하지 않는 경계)입니다.` : event === 'take-left' ? `l이 오른쪽 자식이라 부모로 올라가면 구간을 벗어납니다. tree[${s.l}]를 더해 합이 ${s.sum}이 되고 l을 한 칸 옮깁니다.` : event === 'take-right' ? `r 바로 왼쪽 tree[${s.r}]는 부모로 묶이지 않으므로 지금 더해 합이 ${s.sum}이 됩니다.` : event === 'climb' ? `l과 r을 2로 나눠 한 층 위(l=${s.l}, r=${s.r})로 올라갑니다.` : `구간 합 ${s.answers[s.q]}을 answers[${s.q}]에 기록합니다.`;
    } else {
        vars = { values: [...input.values], n: input.values.length, target: input.target, left: 0, right: 0, sum: 0, count: 0 };
        body = [loop(lt('right', 'n'), [set('sum', add('sum', at('values', 'right'))), set('right', add('right', 1), 'expand'), loop(and(lt('target', 'sum'), lt('left', 'right')), [set('sum', sub('sum', at('values', 'left'))), set('left', add('left', 1), 'shrink')]), branch(eq('sum', 'target'), [set('count', add('count', 1), 'found')])])];
        output = 'count';
        message = (event, s) => event === 'found' ? `[${s.left}, ${s.right}) 구간의 합이 ${s.target}입니다. 찾은 구간 수는 ${s.count}개입니다.` : event === 'expand' ? `오른쪽 경계를 ${s.right}로 늘려 합이 ${s.sum}이 되었습니다. right는 구간에 포함되지 않는 경계입니다.` : `합이 목표보다 커 왼쪽 값을 빼고 경계를 ${s.left}로 옮겼습니다. 현재 합은 ${s.sum}입니다.`;
    }
    return { id, variables: vars, body, output, message };
}

function evaluate(expression, vars) {
    if (typeof expression === 'number') return expression;
    if (typeof expression === 'string') return vars[expression];
    const [symbol, a, b] = expression;
    if (symbol === 'choose') return evaluate(a, vars) ? evaluate(b, vars) : evaluate(expression[3], vars);
    if (symbol === 'at') {
        const index = evaluate(b, vars);
        if (!Number.isInteger(index) || index < 0 || index >= vars[a].length) throw new Error('학습 연산의 배열 범위 오류');
        return vars[a][index];
    }
    const x = evaluate(a, vars);
    if (symbol === '&&') return x && evaluate(b, vars);
    if (symbol === '||') return x || evaluate(b, vars);
    const y = evaluate(b, vars);
    if ((symbol === '%' || symbol === '/') && (y <= 0 || x < 0)) throw new Error('학습 연산의 나눗셈은 0 이상을 양수로 나눌 때만 씁니다.');
    return ({ '+': () => x + y, '-': () => x - y, '*': () => x * y, '%': () => x % y, '/': () => Math.trunc(x / y), '<': () => x < y, '<=': () => x <= y, '==': () => x === y, '!=': () => x !== y })[symbol]();
}

export function executeLearning(program) {
    const vars = structuredClone(program.variables), steps = [];
    let budget = 100000;
    const emit = (event) => {
        if (steps.length >= 2000) throw new Error('학습 단계 한도 초과');
        let message = event === 'initial' ? '예제 데이터와 작업 배열을 준비한 실행 전 상태입니다. 코드의 초기화 선언은 별도 단계로 재생하지 않습니다.' : event === 'finish' ? '모든 학습 연산을 마쳤습니다. 결과와 남은 상태를 확인하세요.' : program.message(event, vars);
        if (event === 'finish' && program.id === 'topological-sort') message = vars.count === vars.n ? '모든 노드를 처리했습니다. 결과는 선행 조건을 만족하는 위상 순서입니다.' : `${vars.n - vars.count}개 노드를 처리하지 못했습니다. 방향 사이클이 있어 전체 위상 순서를 만들 수 없습니다.`;
        steps.push({ operation: event, eventId: event, state: { vars: structuredClone(vars) }, message });
    };
    const run = (nodes) => {
        for (const node of nodes) {
            if (--budget < 0) throw new Error('학습 연산 한도 초과');
            if (node.type === 'set') {
                const value = evaluate(node.value, vars);
                if (Array.isArray(node.target)) {
                    const [, name, expr] = node.target, index = evaluate(expr, vars);
                    if (index < 0 || index >= vars[name].length) throw new Error('학습 대입 범위 오류');
                    vars[name][index] = value;
                } else vars[node.target] = value;
                if (node.event) emit(node.event);
            } else if (node.type === 'if') run(evaluate(node.condition, vars) ? node.yes : node.no);
            else while (evaluate(node.condition, vars)) { if (--budget < 0) throw new Error('학습 반복 한도 초과'); run(node.body); }
        }
    };
    emit('initial'); run(program.body); emit('finish');
    return steps;
}

const MORE_DETAILS = Object.freeze({
    kmp: ' 문자열은 문자 코드 배열입니다(A=65, B=66, …). fail[i]는 패턴의 앞 i+1글자에서 접두사이면서 접미사인 가장 긴 길이이고, starts에는 찾은 시작 위치를 차례로 적습니다.',
    euclid: ' 나머지 연산자 %만 사용합니다. b가 0이 되면 반복을 멈추고 a가 최대공약수입니다.',
    'bellman-ford': ' 간선은 (ea[k], eb[k], ew[k]) 세 배열에 담습니다. 1000000은 ∞, −1000000은 음수 사이클 때문에 끝없이 줄어드는 거리(−∞) 표시용 값입니다. 한 라운드에서 바뀐 것이 없으면 일찍 멈춥니다.',
    'floyd-warshall': ' dist[i*n+j]가 i에서 j까지의 거리이며 1000000은 ∞ 표시용 상한입니다. 음수 간선은 되지만 음수 사이클이 있는 입력은 받지 않습니다.',
    'a-star': ' 칸 번호는 행*열 수+열(행 우선)입니다. h는 미리 계산한 맨해튼 거리이고, starts[u]~starts[u+1] 직전이 edges에서 u의 이웃 범위입니다. f가 같으면 h가 작은 칸, 그다음 번호가 작은 칸을 먼저 꺼냅니다.',
    prim: ' weights[u*n+v]는 무방향 간선 가중치이며 1000000은 간선 없음입니다. 힙 대신 key 배열을 매번 훑는 O(V²) 구현입니다.',
    'topological-sort-dfs': ' 재귀 대신 stack 배열을 쓰는 반복문 DFS입니다. state는 0(처음)·1(처리 중)·2(끝남)이고, nextEdge[u]는 u에서 다음에 볼 간선 위치입니다. starts[u]~starts[u+1] 직전이 edges에서 u의 이웃 범위입니다.',
    'segment-tree': ' 재귀 없는 상향식 세그먼트 트리입니다. tree[1]이 루트, tree[k]의 자식은 tree[2k]와 tree[2k+1]이고 잎은 tree[size]부터입니다. 연산은 kind(0 값 바꾸기, 1 구간 합)·oa·ob 배열에 담습니다.',
});

// 예제 값이 포함된 완전한 실행 프로그램을 생성한다. 모든 배열 인덱스는 검증된 작은 정수다.
export function compileLearning(program, language) {
    const lines = [], mapping = { initial: [] };
    const python = language === 'python', rust = language === 'rust', kotlin = language === 'kotlin', go = language === 'go', csharp = language === 'csharp';
    const usesChoose = JSON.stringify(program.body).includes('"choose"');
    // Go: 변수를 패키지 수준에 두어 "선언하고 쓰지 않음" 컴파일 오류를 피하고, 삼항 연산자 대신 choose 함수를 쓴다.
    const goHeader = ['package main', 'import "fmt"', ...(usesChoose ? ['func choose(condition bool, yes int, no int) int {', '    if condition {', '        return yes', '    }', '    return no', '}'] : [])];
    const headers = { python: [], javascript: [], cpp: ['#include <iostream>', 'int main() {'], c: ['#include <stdio.h>', 'int main(void) {'], java: ['public class Main {', '    public static void main(String[] args) {'], kotlin: ['fun main() {'], rust: ['fn main() {'], go: goHeader, csharp: ['using System;', 'public class Program {', '    public static void Main() {'] };
    if (!Object.hasOwn(headers, language)) throw new Error(`지원하지 않는 언어입니다: ${language}`);
    lines.push(...headers[language]);
    let base = ['python', 'javascript', 'go'].includes(language) ? 0 : ['java', 'csharp'].includes(language) ? 2 : 1;
    const semicolon = python || kotlin || go ? '' : ';';
    const put = (text, indent = 0) => { lines.push('    '.repeat(base + indent) + text); return lines.length; };
    const expression = (expr) => {
        if (!Array.isArray(expr)) return String(expr);
        const [symbol, a, b] = expr;
        if (symbol === 'choose') {
            const condition = expression(a), yes = expression(b), no = expression(expr[3]);
            if (go && /\["at"/.test(JSON.stringify([b, expr[3]]))) throw new Error('Go의 choose 함수는 두 값을 모두 먼저 계산하므로 배열 접근을 넣을 수 없습니다.');
            return python ? `(${yes} if ${condition} else ${no})` : kotlin ? `(if (${condition}) ${yes} else ${no})` : rust ? `(if ${condition} { ${yes} } else { ${no} })` : go ? `choose(${condition}, ${yes}, ${no})` : `(${condition} ? ${yes} : ${no})`;
        }
        if (symbol === 'at') return `${a}[${rust ? `(${expression(b)}) as usize` : expression(b)}]`;
        // JavaScript의 /는 소수까지 계산하므로 몫만 남기고, Python은 정수 몫 연산자 //를 쓴다.
        if (symbol === '/' && language === 'javascript') return `Math.trunc(${expression(a)} / ${expression(b)})`;
        return `(${expression(a)} ${python ? ({ '&&': 'and', '||': 'or', '/': '//' })[symbol] ?? symbol : symbol} ${expression(b)})`;
    };
    for (const [name, value] of Object.entries(program.variables)) {
        if (Array.isArray(value)) {
            const opens = { python: `${name} = [`, javascript: `let ${name} = [`, c: `int ${name}[${Math.max(1, value.length)}] = {`, cpp: `int ${name}[${Math.max(1, value.length)}] = {`, java: `int[] ${name} = new int[] {`, kotlin: `val ${name} = intArrayOf(`, rust: `let mut ${name}: Vec<i32> = vec![`, go: `var ${name} = []int{`, csharp: `int[] ${name} = new int[] {` };
            put(opens[language]);
            for (let i = 0; i < value.length; i += 12) put(value.slice(i, i + 12).join(', ') + ',', 1);
            if (!value.length && ['c', 'cpp'].includes(language)) put('0,', 1);
            put(python ? ']' : kotlin ? ')' : go ? '}' : ['c', 'cpp', 'java', 'csharp'].includes(language) ? '};' : '];');
        } else put(`${python ? '' : language === 'javascript' ? 'let ' : rust ? 'let mut ' : kotlin || go ? 'var ' : 'int '}${name}${rust ? ': i32' : ''} = ${value}${semicolon}`);
    }
    if (go) { lines.push('func main() {'); base = 1; }
    const nodes = (body, indent = 0) => {
        if (python && body.length === 0) put('pass', indent);
        for (const node of body) {
            if (node.type === 'set') {
                const line = put(`${expression(node.target)} = ${expression(node.value)}${semicolon}`, indent);
                if (node.event) mapping[node.event] = [line];
            } else {
                const condition = expression(node.condition);
                const keyword = node.type === 'while' ? (go ? 'for' : 'while') : 'if';
                put(python ? `${keyword} ${condition}:` : rust || go ? `${keyword} ${condition} {` : `${keyword} (${condition}) {`, indent);
                nodes(node.type === 'while' ? node.body : node.yes, indent + 1);
                const hasElse = node.type === 'if' && node.no.length > 0;
                // Go는 else를 닫는 중괄호와 같은 줄에 써야 한다.
                if (go && hasElse) put('} else {', indent);
                else if (!python) put('}', indent);
                if (hasElse) { if (!go) put(python ? 'else:' : 'else {', indent); nodes(node.no, indent + 1); if (!python) put('}', indent); }
            }
        }
    };
    nodes(program.body);
    const out = program.output, array = Array.isArray(program.variables[out]);
    const print = array ? {
        python: `print(*${out})`, javascript: `console.log(${out}.join(' '));`, kotlin: `println(${out}.joinToString(" "))`, rust: `println!("{}", ${out}.iter().map(|x| x.to_string()).collect::<Vec<_>>().join(" "));`,
        c: `for (int j = 0; j < ${program.variables[out].length}; j++) printf("%d ", ${out}[j]);`, cpp: `for (int j = 0; j < ${program.variables[out].length}; j++) std::cout << ${out}[j] << " ";`, java: `for (int outputValue : ${out}) System.out.print(outputValue + " ");`,
        go: `fmt.Println(${out})`, csharp: `Console.WriteLine(string.Join(" ", ${out}));`,
    } : { python: `print(${out})`, javascript: `console.log(${out});`, kotlin: `println(${out})`, rust: `println!("{}", ${out});`, c: `printf("%d", ${out});`, cpp: `std::cout << ${out};`, java: `System.out.print(${out});`, go: `fmt.Println(${out})`, csharp: `Console.WriteLine(${out});` };
    mapping.finish = [put(print[language])];
    if (language === 'c') put('printf("\\n");');
    if (language === 'cpp') put('std::cout << "\\n";');
    if (language === 'java') put('System.out.println();');
    if (language === 'c' || language === 'cpp') put('return 0;');
    if (language === 'java' || csharp) lines.push('    }', '}');
    else if (!['python', 'javascript'].includes(language)) lines.push('}');
    const languageNote = { python: 'Python 리스트를 사용합니다.', javascript: 'JavaScript 배열을 사용하며 예제 값은 정확히 표현되는 작은 정수입니다.', c: 'C 고정 길이 배열을 사용합니다. 빈 배열은 자리 한 칸을 확보하되 논리적 길이는 0입니다.', cpp: 'C++ 고정 길이 배열을 사용합니다.', java: 'Java int 배열을 사용합니다.', kotlin: 'Kotlin IntArray를 사용합니다.', rust: 'Rust Vec<i32>를 사용하며 배열 인덱스를 usize로 바꿉니다.', go: `Go 슬라이스([]int)를 사용합니다. 변수는 패키지 수준에 선언하고 main에서 바꿉니다. Go에는 while이 없어 조건만 있는 for를 씁니다.${usesChoose ? ' 삼항 연산자가 없어 choose 함수로 두 값 중 하나를 고릅니다.' : ''} 배열 결과는 [1 2 3] 모양으로 출력합니다.`, csharp: 'C# int 배열을 사용합니다.' }[language];
    const detail = program.id === 'topological-sort' ? ' starts[u]부터 starts[u+1] 직전까지가 edges에서 u의 이웃 범위입니다.' : program.id === 'dijkstra' ? ' weights[u*n+v]는 가중치이며 1000000은 ∞ 표시용 상한입니다. 음수 간선은 지원하지 않습니다.' : program.id === 'knapsack' ? ' dp[i*width+c]가 표의 i행 c열이며 이전 행만 참조해 한 물건의 중복 선택을 막습니다.' : program.id === 'merge-sort' ? ' 재귀 대신 크기 1, 2, 4, …인 구간을 차례로 병합하는 상향식(반복문) 병합 정렬입니다.' : program.id === 'quick-sort' ? ' 재귀 호출 대신 stack 배열에 [low, high] 구간을 쌓는 반복문 퀵 정렬이며 피벗은 구간의 마지막 값입니다.' : program.id === 'kruskal' ? ' 간선은 (ea[k], eb[k], ew[k]) 세 배열에 나누어 담고, 먼저 가중치 순으로 정렬한 뒤 parent 배열로 사이클을 확인합니다.' : program.id === 'lcs' ? ' 문자열은 문자 코드 배열입니다(A=65, B=66, …). dp[i*width+j]가 표의 i행 j열입니다.' : program.id === 'lis' ? ' dp[i]는 i번에서 끝나는 가장 긴 증가 부분 수열의 길이이고 prev[i]는 그 앞 원소의 번호입니다.' : (MORE_DETAILS[program.id] ?? '');
    return { lines, mapping, notes: `${languageNote} 현재 예제의 입력을 선언부에 담은 실행 가능한 프로그램입니다. 초기화 선언은 0단계에서 준비하고 강조 연산 뒤의 상태를 보여 줍니다. 인덱스는 0부터 시작하며 마지막 출력은 결과 확인용입니다.${detail}` };
}
