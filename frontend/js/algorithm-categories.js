// 알고리즘 카테고리. 학습 목록 화면과 시각화 화면의 알고리즘 선택 상자가 같은 분류를 쓴다.
// 어떤 알고리즘이 있는지는 catalog.json이 정하고, 여기서는 그 알고리즘을 어느 묶음에 보여 줄지만 정한다.
// catalog에 있지만 여기에 없는 알고리즘은 "기타" 묶음에 보여 주어 화면에서 사라지지 않게 한다(테스트는 빠짐없이 분류되었는지 검사한다).

const entries = [
    {
        id: 'search',
        title: '탐색과 투 포인터',
        description: '배열에서 원하는 값이나 구간을 찾을 때, 살펴볼 범위를 줄여 가는 방법입니다.',
        algorithms: ['binary-search', 'two-pointers'],
    },
    {
        id: 'sorting',
        title: '정렬',
        description: '원소를 비교하고 옮기며 순서대로 늘어놓는 방법입니다. 같은 입력으로 방식마다 비교·이동 횟수가 어떻게 다른지 비교해 보세요.',
        algorithms: ['bubble-sort', 'selection-sort', 'insertion-sort', 'merge-sort', 'quick-sort'],
    },
    {
        id: 'graph-traversal',
        title: '그래프 탐색',
        description: '노드와 간선으로 이루어진 그래프를 빠짐없이 돌아보는 기본 방법입니다.',
        algorithms: ['bfs', 'dfs'],
    },
    {
        id: 'shortest-path',
        title: '최단 경로',
        description: '가중치가 있는 그래프나 격자에서 가장 짧은 거리를 구합니다. 음수 간선, 모든 쌍, 목표 방향 탐색처럼 조건에 따라 방법이 달라집니다.',
        algorithms: ['dijkstra', 'bellman-ford', 'floyd-warshall', 'a-star'],
    },
    {
        id: 'graph-applications',
        title: '그래프 응용',
        description: '작업 순서 정하기, 집합 합치기, 최소 비용으로 모두 연결하기처럼 그래프 구조를 활용하는 문제입니다.',
        algorithms: ['topological-sort', 'topological-sort-dfs', 'union-find', 'kruskal', 'prim'],
    },
    {
        id: 'dynamic-programming',
        title: '동적 계획법 (DP)',
        description: '작은 문제의 답을 표에 저장해 두고 큰 문제의 답을 만들어 가는 방법입니다.',
        algorithms: ['knapsack', 'lis', 'lcs'],
    },
    {
        id: 'strings-math',
        title: '문자열과 수학',
        description: '문자열에서 패턴을 빠르게 찾거나, 수의 성질을 이용해 계산을 크게 줄이는 방법입니다.',
        algorithms: ['kmp', 'euclid'],
    },
    {
        id: 'data-structures',
        title: '자료구조',
        description: '값을 미리 정리해 두어 바꾸기와 묻기를 모두 빠르게 처리하는 구조입니다.',
        algorithms: ['segment-tree'],
    },
];

export const OTHER_CATEGORY = Object.freeze({ id: 'other', title: '기타', description: '아직 분류하지 않은 알고리즘입니다.', algorithms: Object.freeze([]) });

export const ALGORITHM_CATEGORIES = Object.freeze(entries.map((entry) => Object.freeze({ ...entry, algorithms: Object.freeze([...entry.algorithms]) })));

/** 알고리즘 ID가 속한 카테고리. 없으면 OTHER_CATEGORY. */
export function categoryOf(algorithmId) {
    return ALGORITHM_CATEGORIES.find((category) => category.algorithms.includes(algorithmId)) ?? OTHER_CATEGORY;
}

/**
 * catalog의 알고리즘을 카테고리 순서로 묶는다. 카테고리 안에서는 이 파일에 적은 순서를 따른다.
 * catalog에 없는 알고리즘(아직 만들지 않은 것)은 건너뛰고, 알고리즘이 하나도 없는 카테고리는 결과에서 뺀다.
 * @template {{id: string}} T
 * @param {{algorithms: ReadonlyArray<T>}} catalog
 * @returns {{category: typeof OTHER_CATEGORY, algorithms: T[]}[]}
 */
export function groupByCategory(catalog) {
    const byId = new Map(catalog.algorithms.map((algorithm) => [algorithm.id, algorithm]));
    const used = new Set();
    const groups = [];
    for (const category of ALGORITHM_CATEGORIES) {
        const algorithms = category.algorithms.filter((id) => byId.has(id)).map((id) => byId.get(id));
        algorithms.forEach((algorithm) => used.add(algorithm.id));
        if (algorithms.length > 0) groups.push({ category, algorithms });
    }
    const rest = catalog.algorithms.filter((algorithm) => !used.has(algorithm.id));
    if (rest.length > 0) groups.push({ category: OTHER_CATEGORY, algorithms: rest });
    return groups;
}
