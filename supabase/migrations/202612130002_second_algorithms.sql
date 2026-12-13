-- 알고리즘 2차 추가(KMP, 유클리드 호제법, 벨만–포드, 플로이드–워셜, A*, 프림, DFS 위상 정렬, 세그먼트 트리):
-- 기존 글을 보존하며 연결할 수 있는 알고리즘 ID만 넓힌다. 앞 migration 1~7을 바꾸거나 다시 적용하지 않는다.
-- 이 파일의 목록은 앞 파일들의 목록을 모두 포함한다. 적용 시 이 파일 전체를 한 트랜잭션으로 실행한다.
alter table public.posts drop constraint posts_algorithm_id_allowed;
alter table public.posts add constraint posts_algorithm_id_allowed
    check (algorithm_id is null or algorithm_id in (
        'bfs', 'dfs', 'binary-search', 'bubble-sort',
        'union-find', 'dijkstra', 'knapsack', 'topological-sort', 'two-pointers',
        'selection-sort', 'insertion-sort', 'merge-sort', 'quick-sort', 'kruskal', 'lis', 'lcs',
        'kmp', 'euclid', 'bellman-ford', 'floyd-warshall', 'a-star', 'prim', 'topological-sort-dfs', 'segment-tree'
    ));
