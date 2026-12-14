const entries = {
    bfs: { time: 'O(V + E)', space: '보조 공간 O(V)', symbols: 'V: 노드 수, E: 방향 간선 수', reason: '시작점에서 닿는 각 노드를 한 번 발견하고 그 노드의 이웃을 한 번씩 검사합니다. 집합 조회는 평균 O(1)을 가정합니다.', caveat: '입력 그래프 저장은 보통 O(V + E)입니다. C 예제는 이웃 저장 배열을 N×N으로 잡아 입력 저장 공간은 O(V²)입니다.' },
    dfs: { time: 'O(V + E)', space: '방문 기록·재귀 스택 O(V)', symbols: 'V: 노드 수, E: 방향 간선 수', reason: '발견한 노드의 함수에 한 번 들어가고 이웃을 한 번씩 검사합니다. 집합 조회는 평균 O(1)을 가정합니다.', caveat: '최악에는 재귀 깊이가 V가 됩니다. C 예제의 고정 입력 배열은 O(V²), 다른 인접 리스트 입력은 O(V + E) 공간입니다.' },
    'binary-search': { time: '최선 O(1), 최악 O(log n)', space: '반복문 방식 보조 공간 O(1)', symbols: 'n: 배열 원소 수', reason: '비교할 때마다 탐색 구간이 대략 절반으로 줄어듭니다.', caveat: '이미 정렬된 배열이 전제입니다. 이 코드에는 정렬 비용이 포함되지 않습니다. 중복 값은 일치하는 인덱스 하나를 반환합니다.' },
    'bubble-sort': { time: '최선·평균·최악 모두 O(n²)', space: '보조 공간 O(1)', symbols: 'n: 배열 원소 수', reason: '현재 코드는 조기 종료가 없어 정렬된 입력도 n(n−1)/2번 비교합니다.', caveat: '교환이 없으면 종료하는 다른 구현은 최선 O(n)이지만 화면의 구현에는 해당하지 않습니다.' },
    'union-find': { time: '초기화 O(n + m), m회 연산 O(m α(n)) (분할 상환)', space: '부모·랭크 O(n), 입력·조회 결과 보관 O(m)', symbols: 'n: 원소 수, m: 합치기·조회 횟수, α: 역 아커만 함수', reason: '랭크 기준 합치기와 경로 반감을 함께 사용해 반복 조회의 경로를 짧게 만듭니다.', caveat: 'α(n)은 매우 느리게 증가합니다. 매 연산이 반드시 O(1)이라는 뜻은 아니며, 여러 연산 전체의 분할 상환 경계입니다.' },
    dijkstra: { time: '현재 배열 기반 구현 O(V²)', space: '인접 행렬 O(V²), 거리·확정·이전 노드 O(V)', symbols: 'V: 노드 수, E: 간선 수', reason: '매 회 미확정 최소 거리를 V개에서 찾고, 선택한 노드의 행 V칸을 검사합니다.', caveat: '음수 가중치는 허용하지 않습니다. 힙·인접 리스트 구현의 O((V + E) log V)와 구분하세요. 작은 예제에서는 최소 선택 원리를 먼저 보여 줍니다.' },
    knapsack: { time: 'O(NW)', space: '현재 2차원 DP 표 O(NW)', symbols: 'N: 물건 수, W: 배낭 용량', reason: '각 물건과 각 용량의 조합을 계산하고, 선택·미선택 결과를 비교합니다. 0행·0열을 포함한 실제 표 크기는 (N+1)×(W+1)입니다.', caveat: 'W의 비트 수가 아니라 값에 비례하는 의사 다항 시간입니다. 한 물건은 최대 한 번 사용합니다. 1차원 최적화는 이 예제에 포함하지 않습니다.' },
    'topological-sort': { time: 'O(V + E)', space: '인접 리스트·큐·진입 차수·결과 O(V + E)', symbols: 'V: 노드 수, E: 선행 관계 수', reason: '각 노드는 큐에서 한 번 나오고 각 방향 간선은 한 번 처리됩니다.', caveat: '방향 사이클이 있으면 전체 순서를 만들 수 없습니다. starts[u]~starts[u+1]은 평탄화한 이웃 배열 edges에서 u의 이웃 범위입니다.' },
    'two-pointers': { time: 'O(n)', space: '배열 입력 제외 보조 공간 O(1)', symbols: 'n: 배열 원소 수', reason: '겹친 while문이어도 left와 right는 각각 최대 n번만 앞으로 움직입니다.', caveat: '양의 정수 배열의 연속 구간 합을 세는 예제입니다. 0·음수를 섞으면 이 이동 규칙으로 모든 구간을 셀 수 없어 입력에서 거부합니다.' },
    'selection-sort': { time: '최선·평균·최악 모두 O(n²)', space: '보조 공간 O(1)', symbols: 'n: 배열 원소 수', reason: '매 회 남은 구간 전체를 훑어 최솟값을 찾으므로 비교는 항상 n(n−1)/2번입니다. 교환은 최대 n−1번으로 적습니다.', caveat: '같은 값의 원래 순서를 보장하지 않는 불안정 정렬입니다. 이미 정렬된 입력도 비교 횟수가 줄지 않습니다.' },
    'insertion-sort': { time: '최선 O(n), 평균·최악 O(n²)', space: '보조 공간 O(1)', symbols: 'n: 배열 원소 수', reason: '이미 정렬된 입력은 값마다 한 번만 비교하고, 거꾸로 된 입력은 매번 앞쪽 전체를 한 칸씩 밉니다.', caveat: '같은 값은 밀지 않으므로 안정 정렬입니다. 거의 정렬된 작은 배열에서 실제로 빠르게 동작합니다.' },
    'merge-sort': { time: '최선·평균·최악 모두 O(n log n)', space: 'temp 배열 O(n)', symbols: 'n: 배열 원소 수', reason: '구간 크기를 1, 2, 4, …로 두 배씩 늘리므로 단계가 약 log n번이고, 단계마다 n개를 한 번씩 옮깁니다.', caveat: '재귀 없는 상향식 구현입니다. 같은 값은 왼쪽을 먼저 가져와 안정 정렬입니다. 제자리 정렬이 아니어서 추가 메모리가 필요합니다.' },
    'quick-sort': { time: '평균 O(n log n), 최악 O(n²)', space: '구간 스택 O(n) (이 구현의 최악)', symbols: 'n: 배열 원소 수', reason: '피벗이 구간을 고르게 나누면 깊이가 약 log n이고, 깊이마다 n번 비교합니다.', caveat: '피벗이 항상 마지막 값이라 이미 정렬된 입력에서 한쪽만 남아 O(n²)이 됩니다. 무작위·중앙값 피벗으로 완화합니다. 불안정 정렬입니다.' },
    kruskal: { time: '이 구현 O(E² + E·V), 일반적 구현 O(E log E)', space: '간선 배열·parent O(V + E)', symbols: 'V: 노드 수, E: 간선 수', reason: '간선을 삽입 정렬(O(E²))로 정렬한 뒤, 간선마다 부모를 따라 루트를 찾습니다(이 구현은 랭크·경로 압축이 없어 최악 O(V)).', caveat: '실무에서는 O(E log E) 정렬과 경로 압축·랭크를 쓴 유니온 파인드로 O(E log E)가 됩니다. 연결되지 않은 그래프에서는 최소 신장 숲을 만듭니다.' },
    lis: { time: 'O(n²)', space: 'dp·prev 배열 O(n)', symbols: 'n: 배열 원소 수', reason: '각 i마다 앞의 모든 j를 확인해 values[j] < values[i]인 경우 dp[j] + 1과 비교합니다.', caveat: '같은 값은 증가로 보지 않습니다(엄격한 증가). 이분 탐색을 쓰는 O(n log n) 방법도 있지만 이 예제는 표를 보기 쉬운 O(n²) DP입니다.' },
    lcs: { time: 'O(nm)', space: 'DP 표 O(nm)', symbols: 'n: 첫 문자열 길이, m: 둘째 문자열 길이', reason: '표의 (n+1)×(m+1) 칸을 한 번씩 채우고, 각 칸은 대각선·위·왼쪽 칸만 봅니다.', caveat: '부분 수열은 연속하지 않아도 됩니다(부분 문자열과 다름). 길이가 같은 LCS가 여러 개일 수 있으며 화면은 그중 하나를 복원합니다.' },
    kmp: { time: 'O(n + m)', space: '실패 함수 O(m), 찾은 위치 O(n)', symbols: 'n: 본문 길이, m: 패턴 길이', reason: '본문 위치 i는 뒤로 가지 않고, 불일치 때 패턴 위치를 줄이는 횟수는 그동안 늘린 횟수를 넘지 못합니다. 실패 함수도 같은 이유로 O(m)에 만듭니다.', caveat: '모든 위치에서 다시 비교하는 단순 검색은 최악 O(nm)입니다. 겹치는 일치도 모두 셉니다.' },
    euclid: { time: 'O(log min(a, b))', space: '보조 공간 O(1)', symbols: 'a, b: 두 정수', reason: '나머지 연산을 두 번 하면 큰 수가 절반 아래로 줄어듭니다. 나눗셈이 가장 많은 경우는 이웃한 피보나치 수입니다.', caveat: '빼기만 반복하는 방식은 최악 O(max(a, b))입니다. gcd(a, 0) = a로 봅니다.' },
    'bellman-ford': { time: 'O(VE)', space: '거리·이전 노드·표시 O(V), 간선 O(E)', symbols: 'V: 노드 수, E: 간선 수', reason: '최단 경로는 간선이 최대 V−1개라 모든 간선을 V−1라운드 확인하면 충분합니다. 한 번 더 확인해 줄어들면 음수 사이클입니다.', caveat: '음수 간선을 다룰 수 있지만 다익스트라보다 느립니다. 음수 사이클이 닿는 노드는 최단 거리가 없어 −∞로 표시합니다. 이 구현은 바뀐 것이 없는 라운드에서 일찍 멈춥니다.' },
    'floyd-warshall': { time: 'O(V³)', space: '거리 표 O(V²)', symbols: 'V: 노드 수', reason: '거쳐 가도 되는 노드 k를 하나씩 늘리며 모든 (i, j) 쌍을 한 번씩 확인합니다.', caveat: '모든 쌍의 거리를 한 번에 구합니다. 음수 간선은 되지만 음수 사이클이 있으면 답이 없어 입력에서 거부합니다.' },
    'a-star': { time: '이 구현 최악 O(V²), 힙 구현 O(E log V)', space: 'g·h·열림/닫힘·이전 칸 O(V)', symbols: 'V: 칸 수, E: 칸 사이 이동 수', reason: '매번 열린 칸 중 f가 가장 작은 칸을 V칸 전체를 훑어 찾습니다. h가 좋을수록 꺼내는 칸 수가 줄어듭니다.', caveat: '맨해튼 거리는 상·하·좌·우 이동에서 실제 거리보다 크지 않아 최단 거리를 보장합니다. h = 0이면 다익스트라(이 격자에서는 BFS)와 같습니다.' },
    prim: { time: '현재 배열 기반 구현 O(V²)', space: '인접 행렬 O(V²), key·parent O(V)', symbols: 'V: 노드 수, E: 간선 수', reason: '노드를 하나 붙일 때마다 key 배열 V칸에서 최솟값을 찾고, 붙인 노드의 행 V칸으로 key를 갱신합니다.', caveat: '힙을 쓰면 O(E log V)입니다. 간선이 많은 그래프에서는 배열 방식이 오히려 단순하고 빠릅니다. 연결되지 않은 그래프는 최소 신장 숲을 만듭니다.' },
    'topological-sort-dfs': { time: 'O(V + E)', space: '상태·스택·결과 O(V), 인접 리스트 O(V + E)', symbols: 'V: 노드 수, E: 선행 관계 수', reason: '각 노드는 스택에 한 번 들어가고, 각 간선은 nextEdge로 한 번만 확인합니다.', caveat: '끝난 순서를 뒤집어 위상 순서를 만듭니다. 처리 중인 노드로 돌아오는 간선이 있으면 사이클이라 결과를 −1로 지웁니다. Kahn 방식과 결과 순서가 다를 수 있습니다.' },
    'segment-tree': { time: '만들기 O(n), 값 바꾸기·구간 합 O(log n)', space: '트리 배열 O(n) (2×size칸)', symbols: 'n: 원소 수, size: n 이상인 가장 작은 2의 거듭제곱', reason: '트리 높이가 log size이고, 값 바꾸기는 층마다 한 노드, 구간 합은 층마다 최대 두 노드만 봅니다.', caveat: '배열을 직접 더하면 구간 합이 O(n)입니다. 이 구현은 합만 다루며, 최솟값·최댓값 트리는 더하기 대신 min·max를 씁니다.' },
};
/** 알고리즘을 실제로 쓰는 상황 (시간복잡도 위에 표시) */
const useCases = {
    bfs: '가중치가 없는 그래프나 미로에서 최소 이동 횟수를 구할 때 씁니다. 예: SNS에서 몇 단계 건너 아는 사이인지, 미로 최단 거리.',
    dfs: '모든 경로·경우를 끝까지 탐색하거나 연결된 영역을 찾을 때 씁니다. 예: 미로 탈출 경로 찾기, 섬 개수 세기, 사이클 검사.',
    'binary-search': '정렬된 데이터에서 값을 빠르게 찾을 때 씁니다. 예: 사전·전화번호부 검색, 조건을 만족하는 최솟값 찾기.',
    'bubble-sort': '정렬의 기본 원리를 배울 때 씁니다. 느려서 실무에서는 거의 쓰지 않습니다.',
    'union-find': '원소들이 같은 그룹인지 빠르게 확인하고 그룹을 합칠 때 씁니다. 예: 네트워크 연결 확인, 친구 관계 묶기, 크루스칼 알고리즘.',
    dijkstra: '간선 가중치가 0 이상인 그래프에서 한 지점부터 다른 곳까지 최단 거리를 구할 때 씁니다. 예: 내비게이션 길 찾기, 네트워크 라우팅.',
    knapsack: '정해진 한도 안에서 가치의 합을 최대로 고를 때 씁니다. 예: 예산 안에서 투자 조합 고르기, 용량 제한이 있는 짐 싸기.',
    'topological-sort': '선행 조건이 있는 작업들의 처리 순서를 정할 때 씁니다. 예: 선수 과목 수강 순서, 빌드 의존성 순서.',
    'two-pointers': '배열에서 조건을 만족하는 연속 구간이나 두 값의 쌍을 한 번 훑어서 찾을 때 씁니다. 예: 합이 목표인 구간 개수 세기.',
    'selection-sort': '교환 횟수를 적게 하고 싶은 작은 배열을 정렬할 때 씁니다. 주로 정렬 원리를 배울 때 씁니다.',
    'insertion-sort': '거의 정렬된 데이터나 작은 배열을 정렬할 때 씁니다. 예: 실시간으로 들어오는 값을 정렬된 상태로 유지하기.',
    'merge-sort': '데이터가 많아도 항상 안정적인 속도로, 같은 값의 순서를 지키며 정렬할 때 씁니다. 예: 대용량 파일 정렬, 연결 리스트 정렬.',
    'quick-sort': '평균적으로 가장 빠르게 메모리를 적게 쓰며 정렬할 때 씁니다. 많은 언어의 기본 정렬 함수가 이 방식을 바탕으로 합니다.',
    kruskal: '모든 지점을 가장 적은 비용으로 연결할 때 씁니다. 간선이 적은 그래프에 알맞습니다. 예: 도시 사이 도로·통신망 설치.',
    lis: '순서를 유지하면서 가장 길게 증가하는 흐름을 찾을 때 씁니다. 예: 주가가 계속 오른 가장 긴 기간, 줄 세우기 최소 이동.',
    lcs: '두 문자열·문서가 얼마나 비슷한지 비교할 때 씁니다. 예: 파일 비교(diff), DNA 서열 비교, 표절 검사.',
    kmp: '긴 본문에서 패턴 문자열을 빠르게 찾을 때 씁니다. 예: 문서의 찾기(Ctrl+F), 로그 검색, DNA 서열 검색.',
    euclid: '두 수의 최대공약수를 빠르게 구할 때 씁니다. 예: 분수 약분, 비율 줄이기, 암호(RSA) 계산.',
    'bellman-ford': '음수 가중치 간선이 있는 그래프에서 최단 거리를 구하거나 음수 사이클을 찾을 때 씁니다. 예: 환율 차익 거래 탐지, 거리 벡터 라우팅.',
    'floyd-warshall': '노드 수가 적은 그래프에서 모든 지점 사이의 최단 거리를 한 번에 구할 때 씁니다. 예: 도시 간 거리표 만들기.',
    'a-star': '목표 지점이 정해진 길 찾기를 빠르게 할 때 씁니다. 예: 게임 캐릭터 이동 경로, 지도 앱 경로 탐색, 로봇 경로 계획.',
    prim: '모든 지점을 가장 적은 비용으로 연결할 때 씁니다. 간선이 많은 그래프에 알맞습니다. 예: 전력망·배관망 설계.',
    'topological-sort-dfs': '선행 조건이 있는 작업 순서를 DFS로 정하고, 순환 의존이 있는지도 함께 검사할 때 씁니다. 예: 패키지 설치 순서, 수식 계산 순서.',
    'segment-tree': '값이 자주 바뀌는 배열에서 구간 합·최솟값을 반복해서 구할 때 씁니다. 예: 실시간 점수 구간 합계, 구간 최저가 조회.',
};
export const ALGORITHM_USE_CASES = Object.freeze({ ...useCases });

export const ALGORITHM_INFO = Object.freeze(Object.fromEntries(Object.entries(entries).map(([id, value]) => [id, Object.freeze(value)])));
export function algorithmInfo(bundle) {
    if (bundle.input.grid) return { time: 'O(RC)', space: '방문·큐 등 보조 공간 O(RC)', symbols: 'R: 행 수, C: 열 수', reason: '이동 가능한 칸은 RC개 이하이고, 각 칸의 네 방향만 검사합니다.', caveat: '격자를 인접 리스트로 변환한 BFS 응용입니다. 시작 거리는 0이며 이동 횟수를 셉니다. C의 고정 크기 입력 배열은 별도로 O((RC)²) 공간을 잡습니다. 거리·경로는 발견 상태에서 유도한 학습 표시입니다.' };
    return ALGORITHM_INFO[bundle.algorithmId];
}
export function renderAlgorithmInfo(root, bundle) {
    const info = algorithmInfo(bundle), doc = root.ownerDocument;
    root.replaceChildren();
    const useCase = ALGORITHM_USE_CASES[bundle.algorithmId];
    if (useCase) {
        const useHeading = doc.createElement('h4'); useHeading.textContent = '언제 쓰나요?'; root.append(useHeading);
        const useText = doc.createElement('p'); useText.className = 'algorithm-use'; useText.textContent = useCase; root.append(useText);
    }
    const heading =doc.createElement('h4'); heading.textContent = '시간복잡도와 구현 전제'; root.append(heading);
    const cost = doc.createElement('p'); cost.textContent = `시간: ${info.time} · 공간: ${info.space}`; root.append(cost);
    const details = doc.createElement('details'), summary = doc.createElement('summary');
    summary.textContent = '왜 이 복잡도인가? · 기호와 구현 전제'; details.append(summary);
    for (const text of [info.symbols, info.reason, info.caveat, '알고리즘 자체의 비용입니다. 화면 렌더링·언어 전환·실행 기록 저장 비용이나 재생 속도를 뜻하지 않습니다.']) {
        const p = doc.createElement('p'); p.textContent = text; details.append(p);
    }
    root.append(details);
}
