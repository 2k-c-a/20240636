// Go와 C# 코드, 의미 이벤트별 강조 줄(BFS·DFS·이분 탐색·버블 정렬).
// C#은 Java와 같은 줄 구조로 써서 같은 이벤트가 같은 줄 번호를 가진다. Go는 줄 구조가 다른 곳(BFS의 head 인덱스 큐, 버블 정렬의 다중 대입 교환)만 줄 번호가 다르다.
// 학습 연산 알고리즘(유니온 파인드 등)의 Go·C# 코드는 frontend/js/learning-programs.js의 compileLearning이 만든다.

const NODE_NOTE = '노드 A, B, C, …는 입력 순서의 정수 인덱스 0, 1, 2, …로 나타냅니다. 인접 리스트의 이웃 순서대로 방문합니다. processed와 호출 스택은 학습용 표시입니다.';

export const GO_CSHARP_CODES = {
    go: {
        bfs: {
            lines: [
                'package main',
                'func bfs(graph [][]int, start int) {',
                '    visited := make([]bool, len(graph))',
                '    visited[start] = true',
                '    queue := []int{start}',
                '    head := 0',
                '    for head < len(queue) {',
                '        node := queue[head]',
                '        head++',
                '        for _, nxt := range graph[node] {',
                '            if !visited[nxt] {',
                '                visited[nxt] = true',
                '                queue = append(queue, nxt)',
                '            }',
                '        }',
                '    }',
                '}',
            ],
            notes: `${NODE_NOTE} 슬라이스 queue와 맨 앞을 가리키는 head로 큐를 표현합니다. 꺼낼 때 원소를 지우지 않고 head만 옮겨 O(1)입니다.`,
        },
        dfs: {
            lines: [
                'package main',
                'func dfs(graph [][]int, node int, visited []bool) {',
                '    visited[node] = true',
                '    for _, nxt := range graph[node] {',
                '        if !visited[nxt] {',
                '            dfs(graph, nxt, visited)',
                '        }',
                '    }',
                '}',
            ],
            notes: `${NODE_NOTE} 첫 호출 전 make([]bool, len(graph))를 전달합니다. 슬라이스는 같은 배열을 가리키므로 발견 기록을 공유합니다. 깊은 재귀는 스택 한계에 주의해야 합니다.`,
        },
        'binary-search': {
            lines: [
                'package main',
                'func binarySearch(values []int, target int) int {',
                '    left, right := 0, len(values)-1',
                '    for left <= right {',
                '        mid := left + (right-left)/2',
                '        if values[mid] == target {',
                '            return mid',
                '        } else if values[mid] < target {',
                '            left = mid + 1',
                '        } else {',
                '            right = mid - 1',
                '        }',
                '    }',
                '    return -1',
                '}',
            ],
            notes: '오름차순 int 슬라이스에서 양끝을 포함하는 구간을 탐색합니다. Go에는 while이 없어 조건만 있는 for를 씁니다. 빈 슬라이스면 right는 -1이고 반복하지 않습니다. 같은 값이 여러 개면 그중 하나의 인덱스, 없으면 -1을 반환합니다.',
        },
        'bubble-sort': {
            lines: [
                'package main',
                'func bubbleSort(values []int) {',
                '    n := len(values)',
                '    for i := 0; i < n-1; i++ {',
                '        for j := 0; j < n-1-i; j++ {',
                '            if values[j] > values[j+1] {',
                '                values[j], values[j+1] = values[j+1], values[j]',
                '            }',
                '        }',
                '    }',
                '}',
            ],
            notes: '슬라이스를 받아 원본 배열을 정렬합니다. Go의 다중 대입으로 임시 변수 없이 한 줄에서 교환합니다. 같은 값은 교환하지 않습니다. sortedFrom은 안쪽 반복이 끝날 때 갱신하는 학습용 표시입니다. 조기 종료가 없는 기본형입니다.',
        },
    },
    csharp: {
        bfs: {
            lines: [
                'using System.Collections.Generic;',
                'static class Algorithm {',
                '    public static void Bfs(int[][] graph, int start) {',
                '        bool[] visited = new bool[graph.Length];',
                '        visited[start] = true;',
                '        var queue = new Queue<int>();',
                '        queue.Enqueue(start);',
                '        while (queue.Count > 0) {',
                '            int node = queue.Dequeue();',
                '            foreach (int nxt in graph[node]) {',
                '                if (!visited[nxt]) {',
                '                    visited[nxt] = true;',
                '                    queue.Enqueue(nxt);',
                '                }',
                '            }',
                '        }',
                '    }',
                '}',
            ],
            notes: `${NODE_NOTE} Queue<int>의 Enqueue·Dequeue로 큐의 뒤에 넣고 앞에서 꺼냅니다.`,
        },
        dfs: {
            lines: [
                'static class Algorithm {',
                '    public static void Dfs(int[][] graph, int node, bool[] visited) {',
                '        visited[node] = true;',
                '        foreach (int nxt in graph[node]) {',
                '            if (!visited[nxt]) {',
                '                Dfs(graph, nxt, visited);',
                '            }',
                '        }',
                '    }',
                '}',
            ],
            notes: `${NODE_NOTE} 첫 호출 전 new bool[graph.Length]를 전달합니다. 배열은 참조로 전달되어 발견 기록을 공유합니다. 깊은 재귀는 스택 한계에 주의해야 합니다.`,
        },
        'binary-search': {
            lines: [
                'static class Algorithm {',
                '    public static int BinarySearch(int[] values, int target) {',
                '        int left = 0, right = values.Length - 1;',
                '        while (left <= right) {',
                '            int mid = left + (right - left) / 2;',
                '            if (values[mid] == target) {',
                '                return mid;',
                '            } else if (values[mid] < target) {',
                '                left = mid + 1;',
                '            } else {',
                '                right = mid - 1;',
                '            }',
                '        }',
                '        return -1;',
                '    }',
                '}',
            ],
            notes: '오름차순 int 배열에서 양끝을 포함하는 구간을 탐색합니다. 빈 배열이면 right는 -1이고 반복하지 않습니다. 같은 값이 여러 개면 그중 하나의 인덱스, 없으면 -1을 반환합니다.',
        },
        'bubble-sort': {
            lines: [
                'static class Algorithm {',
                '    public static void BubbleSort(int[] values) {',
                '        int n = values.Length;',
                '        for (int i = 0; i < n - 1; i++) {',
                '            for (int j = 0; j < n - 1 - i; j++) {',
                '                if (values[j] > values[j + 1]) {',
                '                    int temp = values[j];',
                '                    values[j] = values[j + 1];',
                '                    values[j + 1] = temp;',
                '                }',
                '            }',
                '        }',
                '    }',
                '}',
            ],
            notes: '원본 int 배열을 정렬합니다. 임시 변수로 교환하는 세 줄은 한 단계로 표시합니다. 같은 값은 교환하지 않습니다. sortedFrom은 안쪽 반복이 끝날 때 갱신하는 학습용 표시입니다. 조기 종료가 없는 기본형입니다.',
        },
    },
};

// C#은 Java와 줄 구조가 같으므로 같은 표를 쓴다(테스트가 두 표의 일치와 소스 문장을 함께 검사한다).
const CSHARP_EVENT_LINES = {
    bfs: { initial: [], 'mark-start': [4, 5], 'enqueue-start': [6, 7], 'dequeue-node': [8, 9], 'check-neighbor': [10, 11], 'mark-neighbor': [12], 'enqueue-neighbor': [13], 'process-node': [10], finish: [8] },
    dfs: { initial: [], 'call-start': [2], 'call-neighbor': [2, 6], discover: [3], 'check-neighbor': [4, 5], process: [4], 'return-start': [2], 'return-neighbor': [6] },
    'binary-search': { initial: [], 'first-mid': [3, 4, 5], 'compute-mid': [4, 5], 'compare-equal': [6], 'compare-smaller': [6, 8], 'compare-larger': [6, 8], found: [7], 'set-left': [9], 'set-right': [11], 'first-finish': [3, 4, 14], finish: [4, 14] },
    'bubble-sort': { initial: [], 'first-compare': [3, 4, 5, 6], 'pass-compare': [4, 5, 6], compare: [5, 6], swap: [7, 8, 9], 'mark-sorted': [5], finish: [4], 'finish-empty': [3, 4] },
};

export const GO_CSHARP_EVENT_LINES = {
    go: {
        // Go BFS: 꺼내기는 node := queue[head]와 head++ 두 줄이다.
        bfs: { initial: [], 'mark-start': [3, 4], 'enqueue-start': [5, 6], 'dequeue-node': [7, 8, 9], 'check-neighbor': [10, 11], 'mark-neighbor': [12], 'enqueue-neighbor': [13], 'process-node': [10], finish: [7] },
        dfs: CSHARP_EVENT_LINES.dfs,
        'binary-search': CSHARP_EVENT_LINES['binary-search'],
        // Go 버블 정렬: 교환은 다중 대입 한 줄이다.
        'bubble-sort': { initial: [], 'first-compare': [3, 4, 5, 6], 'pass-compare': [4, 5, 6], compare: [5, 6], swap: [7], 'mark-sorted': [5], finish: [4], 'finish-empty': [3, 4] },
    },
    csharp: CSHARP_EVENT_LINES,
};
