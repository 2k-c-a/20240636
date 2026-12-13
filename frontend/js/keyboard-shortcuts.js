// 시각화 화면의 키보드 단축키. 키 입력을 재생 동작 이름으로만 바꾸고, 실제 동작은 visualizer.js가 한다.
//   ← 이전 단계, → 다음 단계, Space 재생/일시정지, Home 처음으로
// 글을 쓰거나 값을 고르는 요소(입력란, 슬라이더, 선택 상자)에 포커스가 있으면 그 요소의 기본 동작을 빼앗지 않는다.
// Space는 버튼·링크·펼침 제목(summary)에서도 원래 동작(누르기, 펼치기)이 있으므로 단축키로 쓰지 않는다.

const EDITABLE = new Set(['input', 'select', 'textarea']);
const ACTIVATABLE = new Set(['button', 'a', 'summary']);

export const SHORTCUT_HELP = '키보드: ← 이전 · → 다음 · Space 재생/일시정지 · Home 처음으로';

/**
 * @param {{key: string, target?: any, ctrlKey?: boolean, altKey?: boolean, metaKey?: boolean, shiftKey?: boolean, defaultPrevented?: boolean, repeat?: boolean, isComposing?: boolean}} event
 * @returns {'previous'|'next'|'toggle'|'reset'|null}
 */
export function shortcutFor(event) {
    if (!event || event.defaultPrevented || event.isComposing || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return null;
    const target = event.target ?? null;
    const name = typeof target?.localName === 'string' ? target.localName : '';
    if (EDITABLE.has(name) || target?.isContentEditable === true) return null;
    switch (event.key) {
        case 'ArrowLeft': return 'previous';
        case 'ArrowRight': return 'next';
        case 'Home': return 'reset';
        case ' ':
        case 'Spacebar':
            // 누르고 있으면 재생·멈춤이 빠르게 번갈아 바뀌므로 반복 입력은 무시한다.
            if (event.repeat || ACTIVATABLE.has(name)) return null;
            return 'toggle';
        default: return null;
    }
}
