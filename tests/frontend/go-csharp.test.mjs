// Go·C# 코드 검증. 표시 코드를 실제로 컴파일·실행해 결과를 독립 정답과 비교하고,
// 강조 줄 바로 뒤에 탐침(이벤트 이름 출력)을 넣은 사본으로 실행 순서가 trace의 단계 순서와 같은지 확인한다.
// C#은 Windows에 기본으로 있는 .NET Framework csc(C# 5)나 PATH의 csc를, Go는 PATH의 go를 쓴다. 없으면 이유를 표시하고 건너뛴다(통과로 세지 않는다).
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { EXAMPLES, buildBundle, buildSteps } from '../../scripts/trace-builders.mjs';
import { GO_CSHARP_CODES, GO_CSHARP_EVENT_LINES } from '../../scripts/go-csharp-traces.mjs';
import { EXTRA_EVENT_LINES } from '../../scripts/extra-language-traces.mjs';
import { LEARNING_EXAMPLES, buildLearningBundle } from '../../scripts/learning-traces.mjs';
import { compileLearning, learningProgram } from '../../frontend/js/learning-programs.js';
import { LANGUAGE_IDS, LANGUAGE_LABELS } from '../../frontend/js/trace-contract.js';
import { learningAnswer } from './helpers/learning-reference.mjs';

const run = (cmd, args, options = {}) => spawnSync(cmd, args, { encoding: 'utf8', timeout: 120000, windowsHide: true, maxBuffer: 16 * 1024 * 1024, ...options });
const must = (result, what = '') => { assert.equal(result.status, 0, `${what}\n${result.error ?? ''}\n${result.stdout}\n${result.stderr}`); return result; };
const values = (text) => { const trimmed = text.replace(/[[\]]/g, ' ').trim(); return trimmed ? trimmed.split(/\s+/).map(Number) : []; };

function findCsc() {
    const candidates = ['csc', join(process.env.WINDIR ?? 'C:\\Windows', 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe'), join(process.env.WINDIR ?? 'C:\\Windows', 'Microsoft.NET', 'Framework', 'v4.0.30319', 'csc.exe')];
    for (const candidate of candidates) {
        if (candidate !== 'csc' && !existsSync(candidate)) continue;
        if (run(candidate, ['-help']).status === 0) return candidate;
    }
    return null;
}
const CSC = findCsc();
const GO = run('go', ['version']).status === 0 ? 'go' : null;
const SKIP_CS = CSC ? false : 'C# 컴파일러(csc)를 찾지 못해 미실행';
const SKIP_GO = GO ? false : 'go 실행기가 없어 미실행';

// ---------- 계약·콘텐츠 ----------

test('언어 목록: Go와 C#이 마지막에 추가되고 화면 이름은 Go, C#이다', () => {
    assert.deepEqual(LANGUAGE_IDS, ['python', 'cpp', 'java', 'kotlin', 'rust', 'c', 'javascript', 'go', 'csharp']);
    assert.equal(LANGUAGE_LABELS.go, 'Go');
    assert.equal(LANGUAGE_LABELS.csharp, 'C#');
});

test('BFS·DFS·이분 탐색·버블 정렬의 모든 예제가 Go·C# 코드와 모든 단계의 강조 줄을 가진다', () => {
    for (const example of EXAMPLES) {
        const bundle = buildBundle(example);
        for (const language of ['go', 'csharp']) {
            assert.deepEqual(bundle.codes[language].lines, GO_CSHARP_CODES[language][example.algorithmId].lines);
            for (const step of bundle.steps) {
                assert.deepEqual(step.lines[language], GO_CSHARP_EVENT_LINES[language][example.algorithmId][step.eventId], `${example.algorithmId}/${example.id} ${language} ${step.eventId}`);
                assert.ok(step.lines[language].every((n) => n >= 1 && n <= bundle.codes[language].lines.length));
            }
        }
    }
});

test('C#은 Java와 줄 구조가 같아 같은 이벤트에 같은 줄 번호를 쓴다', () => {
    for (const id of ['bfs', 'dfs', 'binary-search', 'bubble-sort']) assert.deepEqual(GO_CSHARP_EVENT_LINES.csharp[id], EXTRA_EVENT_LINES.java[id], id);
});

/** 손으로 적은 표: 강조되는 줄의 소스 문장(앞뒤 공백 제외). 줄 번호가 범위 안인지만 보지 않고 문장 그대로 비교한다. */
const SOURCE = {
    go: {
        bfs: {
            'mark-start': ['visited := make([]bool, len(graph))', 'visited[start] = true'],
            'enqueue-start': ['queue := []int{start}', 'head := 0'],
            'dequeue-node': ['for head < len(queue) {', 'node := queue[head]', 'head++'],
            'check-neighbor': ['for _, nxt := range graph[node] {', 'if !visited[nxt] {'],
            'mark-neighbor': ['visited[nxt] = true'],
            'enqueue-neighbor': ['queue = append(queue, nxt)'],
            'process-node': ['for _, nxt := range graph[node] {'],
            finish: ['for head < len(queue) {'],
        },
        dfs: { 'call-neighbor': ['func dfs(graph [][]int, node int, visited []bool) {', 'dfs(graph, nxt, visited)'], discover: ['visited[node] = true'], 'check-neighbor': ['for _, nxt := range graph[node] {', 'if !visited[nxt] {'] },
        'binary-search': { 'first-mid': ['left, right := 0, len(values)-1', 'for left <= right {', 'mid := left + (right-left)/2'], found: ['return mid'], 'set-left': ['left = mid + 1'], 'set-right': ['right = mid - 1'], finish: ['for left <= right {', 'return -1'] },
        'bubble-sort': { compare: ['for j := 0; j < n-1-i; j++ {', 'if values[j] > values[j+1] {'], swap: ['values[j], values[j+1] = values[j+1], values[j]'], 'mark-sorted': ['for j := 0; j < n-1-i; j++ {'], finish: ['for i := 0; i < n-1; i++ {'] },
    },
    csharp: {
        bfs: {
            'mark-start': ['bool[] visited = new bool[graph.Length];', 'visited[start] = true;'],
            'enqueue-start': ['var queue = new Queue<int>();', 'queue.Enqueue(start);'],
            'dequeue-node': ['while (queue.Count > 0) {', 'int node = queue.Dequeue();'],
            'check-neighbor': ['foreach (int nxt in graph[node]) {', 'if (!visited[nxt]) {'],
            'mark-neighbor': ['visited[nxt] = true;'],
            'enqueue-neighbor': ['queue.Enqueue(nxt);'],
            'process-node': ['foreach (int nxt in graph[node]) {'],
            finish: ['while (queue.Count > 0) {'],
        },
        dfs: { 'call-neighbor': ['public static void Dfs(int[][] graph, int node, bool[] visited) {', 'Dfs(graph, nxt, visited);'], discover: ['visited[node] = true;'], 'check-neighbor': ['foreach (int nxt in graph[node]) {', 'if (!visited[nxt]) {'] },
        'binary-search': { 'first-mid': ['int left = 0, right = values.Length - 1;', 'while (left <= right) {', 'int mid = left + (right - left) / 2;'], found: ['return mid;'], 'set-left': ['left = mid + 1;'], 'set-right': ['right = mid - 1;'], finish: ['while (left <= right) {', 'return -1;'] },
        'bubble-sort': { compare: ['for (int j = 0; j < n - 1 - i; j++) {', 'if (values[j] > values[j + 1]) {'], swap: ['int temp = values[j];', 'values[j] = values[j + 1];', 'values[j + 1] = temp;'], 'mark-sorted': ['for (int j = 0; j < n - 1 - i; j++) {'], finish: ['for (int i = 0; i < n - 1; i++) {'] },
    },
};

test('강조되는 Go·C# 소스 문장이 연산의 의미와 맞다', () => {
    for (const [language, table] of Object.entries(SOURCE)) {
        for (const [id, events] of Object.entries(table)) {
            const code = GO_CSHARP_CODES[language][id].lines;
            for (const [eventId, texts] of Object.entries(events)) {
                assert.deepEqual(GO_CSHARP_EVENT_LINES[language][id][eventId].map((n) => code[n - 1].trim()), texts, `${language} ${id} ${eventId}`);
            }
        }
    }
});

test('학습 연산 코드: Go는 패키지 수준 변수·조건만 있는 for·같은 줄의 } else {를 쓰고, C#은 Main 안에서 int 배열을 쓴다', () => {
    for (const example of LEARNING_EXAMPLES) {
        const program = learningProgram(example.algorithmId, example.input);
        const go = compileLearning(program, 'go').lines, cs = compileLearning(program, 'csharp').lines;
        const label = `${example.algorithmId}/${example.id}`;
        assert.equal(go[0], 'package main', label);
        assert.equal(go[1], 'import "fmt"', label);
        assert.ok(!go.some((line) => /^\s*while\b/.test(line)), `${label}: Go에 while이 없다`);
        assert.ok(!go.some((line) => /^\s*else\b/.test(line)), `${label}: Go의 else는 닫는 중괄호와 같은 줄`);
        assert.ok(!go.some((line) => /[;?]\s*$/.test(line) || / \? /.test(line)), `${label}: Go에 세미콜론·삼항 연산자 없음`);
        const mainAt = go.indexOf('func main() {');
        assert.ok(mainAt > 0 && go.slice(0, mainAt).every((line) => !line.startsWith(' ') || /^ {4}[-\d, ]+,$|^ {4}(if condition \{|return (yes|no)|\})$|^ {8}return yes$/.test(line)), `${label}: main 앞에는 패키지 수준 선언만`);
        assert.equal(go.at(-1), '}');
        assert.deepEqual(cs.slice(0, 3), ['using System;', 'public class Program {', '    public static void Main() {'], label);
        assert.deepEqual(cs.slice(-2), ['    }', '}'], label);
        assert.ok(cs.every((line) => !/\bvar\b|\$"/.test(line)), `${label}: C# 5 컴파일러로도 되는 문법`);
    }
    assert.throws(() => compileLearning({ ...learningProgram('two-pointers', { values: [1], target: 1 }), body: [{ type: 'set', target: 'sum', value: ['choose', ['<', 'sum', 1], ['at', 'values', 0], 0] }] }, 'go'), /배열 접근/);
    assert.throws(() => compileLearning(learningProgram('two-pointers', { values: [1], target: 1 }), 'swift'), /지원하지 않는 언어/);
});

test('학습 연산 코드: Go 본문의 제어 흐름(if·else·반복·닫기)과 대입문이 실제로 실행해 검증한 C# 본문과 같다', () => {
    // Go 실행기가 없는 환경에서도 Go 코드가 C#과 같은 프로그램인지 확인한다(else를 빠뜨리면 컴파일은 되지만 의미가 달라진다).
    const kinds = (line, go) => {
        const text = line.trim();
        if (go && text === '} else {') return ['close', 'else'];
        if (text === 'else {') return ['else'];
        if (text === '}') return ['close'];
        // Go: if COND {  / for COND {    C#: if (COND) {  / while (COND) {
        const condition = (head) => (go ? text.slice(head.length + 1, -2) : text.slice(head.length + 2, -3));
        if (/^if \(/.test(text)) return [`if ${condition('if')}`];
        if (go && /^for \(/.test(text)) return [`loop ${condition('for')}`];
        if (!go && /^while \(/.test(text)) return [`loop ${condition('while')}`];
        return [`stmt ${text.replace(/;$/, '')}`];
    };
    // Go의 choose(조건, 참일 때, 거짓일 때)를 C#의 (조건 ? 참일 때 : 거짓일 때)로 바꿔 글자 그대로 비교한다.
    const normalize = (entry) => {
        let text = entry;
        for (let at = text.lastIndexOf('choose('); at >= 0; at = text.lastIndexOf('choose(')) {
            const args = [];
            let depth = 0, from = at + 7, end = -1;
            for (let i = from; i < text.length && end < 0; i += 1) {
                if (text[i] === '(') depth += 1;
                else if (text[i] === ')' && depth > 0) depth -= 1;
                else if (text[i] === ')') { args.push(text.slice(from, i)); end = i; }
                else if (text[i] === ',' && depth === 0) { args.push(text.slice(from, i)); from = i + 2; }
            }
            assert.equal(args.length, 3, entry);
            text = `${text.slice(0, at)}(${args[0]} ? ${args[1]} : ${args[2]})${text.slice(end + 1)}`;
        }
        return text;
    };
    for (const example of LEARNING_EXAMPLES) {
        const program = learningProgram(example.algorithmId, example.input);
        const go = compileLearning(program, 'go').lines, cs = compileLearning(program, 'csharp').lines;
        const mainAt = go.indexOf('func main() {');
        const declarations = mainAt - go.findIndex((line) => line.startsWith('var '));
        const goBody = go.slice(mainAt + 1, -2).flatMap((line) => kinds(line, true)).map(normalize);
        const csBody = cs.slice(3 + declarations, -3).flatMap((line) => kinds(line, false)).map(normalize);
        assert.deepEqual(goBody, csBody, `${example.algorithmId}/${example.id}`);
        assert.ok(goBody.length > 3);
    }
});

// ---------- 실제 실행: 학습 연산 알고리즘 ----------

const learningBundles = LEARNING_EXAMPLES.map(buildLearningBundle);
const learningOutputs = LEARNING_EXAMPLES.map((example) => learningAnswer(example.algorithmId, example.input));

/** 강조 줄 바로 뒤에 이벤트 이름을 출력하는 줄을 넣은 사본. 줄 하나에 이벤트는 하나다. */
function probeLearning(bundle, language, index) {
    const marks = new Map(bundle.steps.slice(1).map((step) => [step.lines[language][0], step.eventId]));
    return bundle.codes[language].lines.flatMap((line, i) => {
        const event = marks.get(i + 1);
        if (!event) return [line];
        const indent = line.match(/^\s*/)[0];
        return [line, indent + (language === 'go' ? `println("${index}:${event}")` : `Console.Error.WriteLine("${index}:${event}");`)];
    }).join('\n');
}

test('C#: 학습 연산 알고리즘 전체 예제의 원본·탐침 사본을 컴파일·실행하면 결과와 이벤트 순서가 trace와 같다', { skip: SKIP_CS, timeout: 300000 }, () => {
    const dir = mkdtempSync(join(tmpdir(), 'learning-cs-'));
    try {
        for (const instrumented of [false, true]) {
            const cases = learningBundles.map((bundle, i) => (instrumented ? probeLearning(bundle, 'csharp', i) : bundle.codes.csharp.lines.join('\n'))
                .replace('using System;\n', '').replace('public class Program {', `class Case${i} {`));
            const calls = learningBundles.map((_, i) => `Case${i}.Main();`).join('\n');
            const file = join(dir, 'main.cs'), exe = join(dir, 'main.exe');
            writeFileSync(file, `using System;\n${cases.join('\n')}\npublic class Runner { public static void Main() {\n${calls}\n} }\n`);
            must(run(CSC, ['-nologo', '-warn:0', '-main:Runner', `-out:${exe}`, file]), 'C# 컴파일');
            const result = must(run(exe, []), 'C# 실행');
            assert.deepEqual(result.stdout.trim().split(/\r?\n/).map(values), learningOutputs);
            if (instrumented) assert.deepEqual(result.stderr.trim().split(/\r?\n/), learningBundles.flatMap((b, i) => b.steps.slice(1).map((step) => `${i}:${step.eventId}`)));
        }
    } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('Go: 학습 연산 알고리즘 전체 예제의 원본·탐침 사본을 빌드·실행하면 결과와 이벤트 순서가 trace와 같다', { skip: SKIP_GO, timeout: 600000 }, () => {
    const dir = mkdtempSync(join(tmpdir(), 'learning-go-'));
    try {
        learningBundles.forEach((bundle, i) => {
            for (const instrumented of [false, true]) {
                const caseDir = join(dir, `case${i}${instrumented ? 'p' : ''}`);
                mkdirSync(caseDir);
                writeFileSync(join(caseDir, 'main.go'), instrumented ? probeLearning(bundle, 'go', i) : bundle.codes.go.lines.join('\n'));
                const result = must(run(GO, ['run', 'main.go'], { cwd: caseDir }), `Go ${bundle.algorithmId}/${bundle.exampleId}`);
                assert.deepEqual(values(result.stdout), learningOutputs[i], `${bundle.algorithmId}/${bundle.exampleId}`);
                if (instrumented) assert.deepEqual(result.stderr.trim() ? result.stderr.trim().split(/\r?\n/) : [], bundle.steps.slice(1).map((step) => `${i}:${step.eventId}`));
            }
        });
    } finally { rmSync(dir, { recursive: true, force: true }); }
});

// ---------- 실제 실행: BFS·DFS·이분 탐색·버블 정렬 ----------

function inputsOf(id) {
    const inputs = EXAMPLES.filter((example) => example.algorithmId === id && !example.input.grid).map((example) => example.input);
    if (id === 'bfs' || id === 'dfs') inputs.push({ graph: { A: ['A', 'C', 'B'], B: [], C: ['A', 'B'], X: [] }, start: 'A' }, { graph: { A: [] }, start: 'A' });
    else inputs.push({ values: [], target: 3 }, { values: [-3, -1, 0, 2, 9], target: 10 }, { values: [-1, -1, 3, 3], target: 3 });
    if (id === 'bubble-sort') inputs.push({ values: [4, -2, 4, 0, 1] });
    return inputs;
}
function stdinOf(input) {
    if (input.graph) {
        const nodes = Object.keys(input.graph);
        return [nodes.length, nodes.indexOf(input.start), ...nodes.flatMap((node) => [input.graph[node].length, ...input.graph[node].map((v) => nodes.indexOf(v))])].join(' ');
    }
    return [input.values.length, input.target ?? 0, ...input.values].join(' ');
}
function checkResult(id, input, stdout) {
    if (id === 'binary-search') {
        const index = Number(stdout.trim());
        assert.ok(index === -1 ? !input.values.includes(input.target) : input.values[index] === input.target, `${stdout} for ${JSON.stringify(input)}`);
    }
    if (id === 'bubble-sort') assert.deepEqual(values(stdout), [...input.values].sort((a, b) => a - b));
}

/** C#: Java와 같은 줄 번호에 탐침을 넣는다(줄 구조가 같다). */
function instrumentCsharp(id, lines) {
    const emit = (name) => `System.Console.Error.WriteLine("${name}");`;
    const say = (expression) => `System.Console.Error.WriteLine(${expression});`;
    return lines.map((line, i) => {
        const n = i + 1;
        let before = '', after = '';
        if (id === 'bfs') after = { 5: emit('mark-start'), 7: emit('enqueue-start'), 9: emit('dequeue-node'), 10: emit('check-neighbor'), 12: emit('mark-neighbor'), 13: emit('enqueue-neighbor'), 15: emit('process-node'), 16: emit('finish') }[n] ?? '';
        if (id === 'dfs') {
            if (n === 1) after = 'static int depth = 0;';
            if (n === 2) after = say('depth++ == 0 ? "call-start" : "call-neighbor"');
            if (n === 3) after = emit('discover');
            if (n === 4) after = emit('check-neighbor');
            if (n === 8) after = emit('process');
            if (n === 9) before = say('--depth == 0 ? "return-start" : "return-neighbor"');
        }
        if (id === 'binary-search') {
            if (n === 3) after = 'bool first = true;';
            if (n === 5) after = `${say('first ? "first-mid" : "compute-mid"')} first = false; ${say('values[mid] == target ? "compare-equal" : values[mid] < target ? "compare-smaller" : "compare-larger"')}`;
            if (n === 7) before = emit('found');
            if (n === 9) after = emit('set-left');
            if (n === 11) after = emit('set-right');
            if (n === 14) before = say('first ? "first-finish" : "finish"');
        }
        if (id === 'bubble-sort') {
            if (n === 5) after = say('i == 0 && j == 0 ? "first-compare" : j == 0 ? "pass-compare" : "compare"');
            if (n === 9) after = emit('swap');
            if (n === 11) after = emit('mark-sorted');
            if (n === 12) after = say('n <= 1 ? "finish-empty" : "finish"');
        }
        return `${before}\n${line}\n${after}`;
    }).join('\n');
}

function csharpDriver(id) {
    const read = 'string[] t = System.Console.In.ReadToEnd().Split(new char[] { \' \', \'\\n\', \'\\r\', \'\\t\' }, System.StringSplitOptions.RemoveEmptyEntries); int p = 0; int n = int.Parse(t[p++]), s = int.Parse(t[p++]);';
    const body = id === 'bfs' || id === 'dfs'
        ? `int[][] graph = new int[n][]; for (int i = 0; i < n; i++) { graph[i] = new int[int.Parse(t[p++])]; for (int j = 0; j < graph[i].Length; j++) graph[i][j] = int.Parse(t[p++]); } ${id === 'bfs' ? 'Algorithm.Bfs(graph, s);' : 'Algorithm.Dfs(graph, s, new bool[n]);'}`
        : `int[] values = new int[n]; for (int i = 0; i < n; i++) values[i] = int.Parse(t[p++]); ${id === 'binary-search' ? 'System.Console.Write(Algorithm.BinarySearch(values, s));' : 'Algorithm.BubbleSort(values); System.Console.Write(string.Join(" ", values));'}`;
    return `public class Runner { public static void Main() { ${read} ${body} } }`;
}

for (const id of ['bfs', 'dfs', 'binary-search', 'bubble-sort']) {
    test(`C# ${id}: 원본 컴파일·실행 결과와 탐침 사본의 이벤트 순서가 trace와 같다`, { skip: SKIP_CS, timeout: 120000 }, () => {
        const dir = mkdtempSync(join(tmpdir(), 'cs-trace-'));
        try {
            const lines = GO_CSHARP_CODES.csharp[id].lines;
            for (const traced of [false, true]) {
                const source = traced ? instrumentCsharp(id, lines) : lines.join('\n');
                const usings = source.split('\n').filter((line) => line.startsWith('using ')).join('\n');
                const rest = source.split('\n').filter((line) => !line.startsWith('using ')).join('\n');
                const file = join(dir, 'main.cs'), exe = join(dir, 'main.exe');
                writeFileSync(file, `${usings}\n${rest}\n${csharpDriver(id)}\n`);
                must(run(CSC, ['-nologo', '-warn:0', '-main:Runner', `-out:${exe}`, file]), `C# ${id} 컴파일`);
                for (const input of inputsOf(id)) {
                    const result = must(run(exe, [], { input: `${stdinOf(input)}\n` }), `C# ${id} 실행`);
                    checkResult(id, input, result.stdout);
                    if (traced) assert.deepEqual(result.stderr.trim() ? result.stderr.trim().split(/\r?\n/) : [], buildSteps(id, input).slice(1).map((step) => step.eventId), `${id} ${JSON.stringify(input)}`);
                }
            }
        } finally { rmSync(dir, { recursive: true, force: true }); }
    });
}

/** Go: 줄 번호가 C#과 다른 BFS·버블 정렬은 따로 적는다. println은 표준 오류로 출력한다. */
function instrumentGo(id, lines) {
    const emit = (name) => `println("${name}")`;
    return lines.map((line, i) => {
        const n = i + 1;
        let before = '', after = '';
        if (id === 'bfs') after = { 4: emit('mark-start'), 6: emit('enqueue-start'), 9: emit('dequeue-node'), 10: emit('check-neighbor'), 12: emit('mark-neighbor'), 13: emit('enqueue-neighbor'), 15: emit('process-node'), 16: emit('finish') }[n] ?? '';
        if (id === 'dfs') {
            if (n === 1) after = 'var depth = 0';
            if (n === 2) after = 'if depth == 0 { println("call-start") } else { println("call-neighbor") }; depth++';
            if (n === 3) after = emit('discover');
            if (n === 4) after = emit('check-neighbor');
            if (n === 8) after = emit('process');
            if (n === 9) before = 'depth--; if depth == 0 { println("return-start") } else { println("return-neighbor") }';
        }
        if (id === 'binary-search') {
            if (n === 3) after = 'first := true';
            if (n === 5) after = 'if first { println("first-mid") } else { println("compute-mid") }; first = false; if values[mid] == target { println("compare-equal") } else if values[mid] < target { println("compare-smaller") } else { println("compare-larger") }';
            if (n === 7) before = emit('found');
            if (n === 9) after = emit('set-left');
            if (n === 11) after = emit('set-right');
            if (n === 14) before = 'if first { println("first-finish") } else { println("finish") }';
        }
        if (id === 'bubble-sort') {
            if (n === 5) after = 'if i == 0 && j == 0 { println("first-compare") } else if j == 0 { println("pass-compare") } else { println("compare") }';
            if (n === 7) after = emit('swap');
            if (n === 9) after = emit('mark-sorted');
            if (n === 10) after = 'if n <= 1 { println("finish-empty") } else { println("finish") }';
        }
        return `${before}\n${line}\n${after}`;
    }).join('\n');
}

function goDriver(id) {
    const read = 'var n, s int\n    fmt.Scan(&n, &s)';
    const body = id === 'bfs' || id === 'dfs'
        ? `graph := make([][]int, n)\n    for i := range graph { var k int; fmt.Scan(&k); graph[i] = make([]int, k); for j := range graph[i] { fmt.Scan(&graph[i][j]) } }\n    ${id === 'bfs' ? 'bfs(graph, s)' : 'dfs(graph, s, make([]bool, n))'}`
        : `values := make([]int, n)\n    for i := range values { fmt.Scan(&values[i]) }\n    ${id === 'binary-search' ? 'fmt.Print(binarySearch(values, s))' : 'bubbleSort(values); fmt.Print(values)'}`;
    return `import "fmt"\nfunc main() {\n    ${read}\n    ${body}\n    _ = s\n}`;
}

for (const id of ['bfs', 'dfs', 'binary-search', 'bubble-sort']) {
    test(`Go ${id}: 원본 빌드·실행 결과와 탐침 사본의 이벤트 순서가 trace와 같다`, { skip: SKIP_GO, timeout: 300000 }, () => {
        const dir = mkdtempSync(join(tmpdir(), 'go-trace-'));
        try {
            const lines = GO_CSHARP_CODES.go[id].lines;
            for (const traced of [false, true]) {
                const source = traced ? instrumentGo(id, lines) : lines.join('\n');
                const [packageLine, ...rest] = source.replace(/^\n/, '').split('\n');
                writeFileSync(join(dir, 'main.go'), `${packageLine}\n${goDriver(id)}\n${rest.join('\n')}\n`);
                must(run(GO, ['build', '-o', 'main.exe', 'main.go'], { cwd: dir }), `Go ${id} 빌드`);
                for (const input of inputsOf(id)) {
                    const result = must(run(join(dir, 'main.exe'), [], { input: `${stdinOf(input)}\n` }), `Go ${id} 실행`);
                    checkResult(id, input, result.stdout);
                    if (traced) assert.deepEqual(result.stderr.trim() ? result.stderr.trim().split(/\r?\n/) : [], buildSteps(id, input).slice(1).map((step) => step.eventId), `${id} ${JSON.stringify(input)}`);
                }
            }
        } finally { rmSync(dir, { recursive: true, force: true }); }
    });
}
