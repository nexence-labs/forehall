// The keyboard map for a space. A stub in 0.1: Space handles
// `clear-selection` (Escape); the orbit, zoom and select-next actions are
// named here so apps and later releases share one map, but nothing acts on
// them yet.

export type KeyboardAction =
    | 'orbit-left'
    | 'orbit-right'
    | 'orbit-up'
    | 'orbit-down'
    | 'zoom-in'
    | 'zoom-out'
    | 'select-next'
    | 'select-previous'
    | 'activate'
    | 'clear-selection';

export const KEYBOARD_MAP: Readonly<Record<string, KeyboardAction>> = {
    ArrowLeft: 'orbit-left',
    ArrowRight: 'orbit-right',
    ArrowUp: 'orbit-up',
    ArrowDown: 'orbit-down',
    '+': 'zoom-in',
    '=': 'zoom-in',
    '-': 'zoom-out',
    ']': 'select-next',
    '[': 'select-previous',
    Enter: 'activate',
    Escape: 'clear-selection',
};

export function keyboardAction(key: string): KeyboardAction | null {
    return Object.hasOwn(KEYBOARD_MAP, key) ? KEYBOARD_MAP[key]! : null;
}
