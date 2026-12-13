// 학습 진도: 마지막 단계까지 본 예제를 이 브라우저(localStorage)에만 기록한다. 서버·계정과는 관계없다.
// 저장소를 쓸 수 없거나(사생활 보호 모드, 용량 초과) 값이 망가져 있어도 예외를 던지지 않고 "기록 없음"으로 다룬다.

export const PROGRESS_KEY = 'algo-viz-progress';
const MAX_ENTRIES = 500; // 망가진 값이 아주 길어도 화면이 느려지지 않게 상한을 둔다
const ENTRY = /^[a-z0-9-]{1,40}\/[a-z0-9-]{1,40}$/;

export const progressKey = (algorithmId, exampleId) => `${algorithmId}/${exampleId}`;

/** 브라우저의 localStorage. 접근만 해도 예외가 나는 환경이 있어 감싼다. */
export function defaultStorage() {
    try {
        return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null;
    } catch {
        return null;
    }
}

/**
 * 끝까지 본 예제 목록을 읽는다.
 * @param {Storage|null} storage
 * @returns {Set<string>} "algorithmId/exampleId" 모음
 */
export function readProgress(storage) {
    if (!storage) return new Set();
    try {
        const parsed = JSON.parse(storage.getItem(PROGRESS_KEY) ?? '[]');
        if (!Array.isArray(parsed)) return new Set();
        return new Set(parsed.filter((item) => typeof item === 'string' && ENTRY.test(item)).slice(0, MAX_ENTRIES));
    } catch {
        return new Set();
    }
}

/**
 * 예제를 끝까지 봤다고 기록한다. 이미 있으면 쓰지 않는다.
 * @returns {boolean} 새로 기록했으면 true
 */
export function markDone(storage, algorithmId, exampleId) {
    const key = progressKey(algorithmId, exampleId);
    if (!storage || !ENTRY.test(key)) return false;
    const done = readProgress(storage);
    if (done.has(key) || done.size >= MAX_ENTRIES) return false;
    done.add(key);
    try {
        storage.setItem(PROGRESS_KEY, JSON.stringify([...done]));
        return true;
    } catch {
        return false;
    }
}

/** 기록을 모두 지운다. */
export function clearProgress(storage) {
    if (!storage) return false;
    try {
        storage.removeItem(PROGRESS_KEY);
        return true;
    } catch {
        return false;
    }
}

/** algorithms-page.js의 isDone 모양으로 바꾼다. */
export const isDoneFrom = (done) => (algorithmId, exampleId) => done.has(progressKey(algorithmId, exampleId));
