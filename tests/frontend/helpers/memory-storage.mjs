// localStorage를 흉내 내는 메모리 저장소(테스트 도우미). failOn으로 특정 동작에서 예외를 던지게 할 수 있다.
export function memoryStorage(initial = {}, { failOn = [] } = {}) {
    const data = new Map(Object.entries(initial));
    const guard = (name) => { if (failOn.includes(name)) throw new Error(`${name} 실패(저장소를 쓸 수 없음)`); };
    return {
        data,
        getItem(key) { guard('getItem'); return data.has(key) ? data.get(key) : null; },
        setItem(key, value) { guard('setItem'); data.set(key, String(value)); },
        removeItem(key) { guard('removeItem'); data.delete(key); },
    };
}
