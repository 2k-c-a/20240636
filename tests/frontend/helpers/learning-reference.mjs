// 생성기/학습 연산 정의를 가져오지 않는 독립 정답 계산.
export function learningAnswer(id, input) {
    if (id === 'union-find') {
        const groups = Array.from({ length: input.n }, (_, i) => new Set([i]));
        return input.operations.map(([kind, a, b]) => {
            if (kind) return groups[a].has(b) ? 1 : 0;
            const joined = new Set([...groups[a], ...groups[b]]);
            for (const x of joined) groups[x] = joined;
            return -1;
        });
    }
    if (id === 'dijkstra') {
        const d = Array.from({ length: input.n }, (_, i) => Array.from({ length: input.n }, (_, j) => i === j ? 0 : Infinity));
        for (const [a, b, w] of input.edges) d[a][b] = Math.min(d[a][b], w);
        for (let k = 0; k < input.n; k++) for (let i = 0; i < input.n; i++) for (let j = 0; j < input.n; j++) d[i][j] = Math.min(d[i][j], d[i][k] + d[k][j]);
        return d[input.start].map(x => Number.isFinite(x) ? x : 1000000);
    }
    if (id === 'knapsack') {
        let best = 0;
        for (let mask = 0; mask < 2 ** input.weights.length; mask++) {
            let weight = 0, value = 0;
            for (let i = 0; i < input.weights.length; i++) if (mask & (1 << i)) { weight += input.weights[i]; value += input.values[i]; }
            if (weight <= input.capacity) best = Math.max(best, value);
        }
        return [best];
    }
    if (id === 'two-pointers') {
        let count = 0;
        for (let left = 0; left < input.values.length; left++) { let sum = 0; for (let right = left; right < input.values.length; right++) { sum += input.values[right]; if (sum === input.target) count++; } }
        return [count];
    }
    if (['selection-sort', 'insertion-sort', 'merge-sort', 'quick-sort'].includes(id)) return [...input.values].sort((x, y) => x - y);
    if (id === 'kruskal') {
        // 프림 알고리즘으로 연결 요소마다 최소 신장 트리의 가중치를 더한다(최소 신장 숲).
        const seen = new Set();
        let total = 0;
        for (let root = 0; root < input.n; root++) {
            if (seen.has(root)) continue;
            seen.add(root);
            for (;;) {
                let best = null;
                for (const [a, b, w] of input.edges) {
                    if (seen.has(a) !== seen.has(b) && (best === null || w < best[2])) best = [a, b, w];
                }
                if (best === null) break;
                total += best[2];
                seen.add(best[0]); seen.add(best[1]);
            }
        }
        return [total];
    }
    if (id === 'lis') {
        // 모든 부분 수열을 확인한다(원소 10개 이하).
        let best = 0;
        for (let mask = 0; mask < 2 ** input.values.length; mask++) {
            const picked = input.values.filter((_, i) => mask & (1 << i));
            if (picked.every((v, i) => i === 0 || picked[i - 1] < v)) best = Math.max(best, picked.length);
        }
        return [best];
    }
    if (id === 'lcs') {
        const memo = new Map();
        const length = (i, j) => {
            if (i === input.a.length || j === input.b.length) return 0;
            const key = `${i},${j}`;
            if (!memo.has(key)) memo.set(key, input.a[i] === input.b[j] ? 1 + length(i + 1, j + 1) : Math.max(length(i + 1, j), length(i, j + 1)));
            return memo.get(key);
        };
        return [length(0, 0)];
    }
    if (id === 'kmp') {
        // 모든 시작 위치에서 글자를 하나씩 비교한다(겹치는 일치 포함).
        let count = 0;
        for (let i = 0; i + input.pattern.length <= input.text.length; i++) if (input.text.slice(i, i + input.pattern.length) === input.pattern) count++;
        return [count];
    }
    if (id === 'euclid') {
        // 두 수를 모두 나누는 가장 큰 수를 직접 찾는다. gcd(x, 0) = x, gcd(0, 0) = 0.
        if (input.a === 0 || input.b === 0) return [input.a + input.b];
        for (let d = Math.min(input.a, input.b); ; d--) if (input.a % d === 0 && input.b % d === 0) return [d];
    }
    if (id === 'bellman-ford' || id === 'floyd-warshall') {
        // 단순 경로를 모두 펼쳐 최단 거리를 구하고(노드 6개 이하), 음수 단순 사이클을 직접 찾는다.
        const out = Array.from({ length: input.n }, () => []);
        for (const [a, b, w] of input.edges) out[a].push([b, w]);
        const simple = (source) => {
            const best = Array(input.n).fill(Infinity), seen = new Set([source]);
            best[source] = 0;
            const walk = (u, total) => { best[u] = Math.min(best[u], total); for (const [v, w] of out[u]) if (!seen.has(v)) { seen.add(v); walk(v, total + w); seen.delete(v); } };
            walk(source, 0);
            return best;
        };
        const reach = (source) => { const seen = new Set([source]), stack = [source]; while (stack.length) for (const [v] of out[stack.pop()]) if (!seen.has(v)) { seen.add(v); stack.push(v); } return seen; };
        if (id === 'floyd-warshall') return Array.from({ length: input.n }, (_, i) => simple(i).map(x => Number.isFinite(x) ? x : 1000000)).flat();
        const onNegativeCycle = new Set();
        for (let s = 0; s < input.n; s++) {
            const path = [s], seen = new Set([s]);
            const walk = (u, total) => { for (const [v, w] of out[u]) { if (v === s && total + w < 0) path.forEach(x => onNegativeCycle.add(x)); else if (!seen.has(v)) { seen.add(v); path.push(v); walk(v, total + w); path.pop(); seen.delete(v); } } };
            walk(s, 0);
        }
        const fromStart = reach(input.start), minusInf = new Set();
        for (const x of onNegativeCycle) if (fromStart.has(x)) for (const y of reach(x)) minusInf.add(y);
        return simple(input.start).map((x, v) => minusInf.has(v) ? -1000000 : Number.isFinite(x) ? x : 1000000);
    }
    if (id === 'a-star') {
        // 격자 BFS로 최단 이동 횟수를 구한다.
        const wall = new Set(input.walls.map(([r, c]) => `${r},${c}`)), key = ([r, c]) => `${r},${c}`, dist = new Map([[key(input.start), 0]]), queue = [input.start];
        while (queue.length) {
            const [r, c] = queue.shift();
            for (const [nr, nc] of [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]]) {
                if (nr < 0 || nc < 0 || nr >= input.rows || nc >= input.cols || wall.has(`${nr},${nc}`) || dist.has(`${nr},${nc}`)) continue;
                dist.set(`${nr},${nc}`, dist.get(key([r, c])) + 1); queue.push([nr, nc]);
            }
        }
        return [dist.get(key(input.goal)) ?? -1];
    }
    if (id === 'prim') {
        // 크루스칼(가중치 순 정렬 + 집합 합치기)로 최소 신장 숲의 가중치를 구한다.
        const root = Array.from({ length: input.n }, (_, i) => i), find = (x) => (root[x] === x ? x : find(root[x]));
        let total = 0;
        for (const [a, b, w] of [...input.edges].sort((x, y) => x[2] - y[2])) { const ra = find(a), rb = find(b); if (ra !== rb) { root[rb] = ra; total += w; } }
        return [total];
    }
    if (id === 'topological-sort-dfs') {
        // 재귀 DFS: 작은 번호부터 시작하고 이웃은 입력 순서대로 본다. 끝난 순서를 뒤집으면 위상 순서다.
        const state = Array(input.n).fill(0), finished = [];
        let cycle = false;
        const visit = (u) => { state[u] = 1; for (const [a, b] of input.edges) { if (cycle) return; if (a !== u) continue; if (state[b] === 1) cycle = true; else if (state[b] === 0) visit(b); } if (!cycle) { state[u] = 2; finished.push(u); } };
        for (let s = 0; s < input.n && !cycle; s++) if (state[s] === 0) visit(s);
        return cycle ? Array(input.n).fill(-1) : finished.reverse();
    }
    if (id === 'segment-tree') {
        // 배열을 직접 바꾸고 구간을 직접 더한다.
        const values = [...input.values], answers = [];
        for (const [kind, a, b] of input.operations) { if (kind === 0) values[a] = b; else answers.push(values.slice(a, b + 1).reduce((x, y) => x + y, 0)); }
        return answers;
    }
    // 위상 정렬 정답은 여러 개일 수 있다. FIFO·작은 시작 노드 우선 정책의 결과를 별도로 계산한다.
    const remaining = new Set(Array.from({ length: input.n }, (_, i) => i)), ready = [], order = [];
    const enqueueReady = (candidates = [...remaining]) => { for (const v of candidates) if (!ready.includes(v) && input.edges.every(([a,b]) => b !== v || !remaining.has(a))) ready.push(v); };
    enqueueReady();
    while (ready.length) { const u = ready.shift(); remaining.delete(u); order.push(u); enqueueReady(input.edges.filter(([a]) => a === u).map(([,b]) => b)); }
    return [...order, ...Array(input.n - order.length).fill(-1)];
}
