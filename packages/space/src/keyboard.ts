import type { Vector3 } from 'three';

// The keyboard map for a space. In 0.1 Space acts on `activate` (Enter or
// Space selects), `clear-selection` (Escape) and the zoom keys; the orbit and
// select-next actions are named here so apps and later releases share one
// map, but nothing acts on them yet.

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
    ' ': 'activate',
    Escape: 'clear-selection',
};

export function keyboardAction(key: string): KeyboardAction | null {
    return Object.hasOwn(KEYBOARD_MAP, key) ? KEYBOARD_MAP[key]! : null;
}

/** How far one press of a zoom key moves the camera, in metres. */
export const ZOOM_STEP = 0.4;

/**
 * True when a key press belongs to a form field (an input, textarea, select
 * or anything contenteditable), so the room leaves it alone.
 */
export function isTypingTarget(target: EventTarget | null): boolean {
    if (typeof Element === 'undefined' || !(target instanceof Element)) {
        return false;
    }

    if (target.closest('input, textarea, select') !== null) {
        return true;
    }

    return (target as HTMLElement).isContentEditable === true;
}

/** The parts of three's OrbitControls the zoom keys use. */
export type ZoomableControls = {
    target: Vector3;
    minDistance: number;
    maxDistance: number;
    update(): unknown;
    dispatchEvent?(event: { type: 'start' | 'end' }): void;
};

export function isZoomableControls(
    controls: unknown,
): controls is ZoomableControls {
    const c = controls as Partial<ZoomableControls> | null;

    return (
        typeof c === 'object' &&
        c !== null &&
        typeof c.target === 'object' &&
        typeof c.minDistance === 'number' &&
        typeof c.maxDistance === 'number' &&
        typeof c.update === 'function'
    );
}

/**
 * Moves the camera `delta` metres along its line to the controls' target
 * (negative is closer), clamped to the controls' distance limits. Sends the
 * controls' start and end events, as a scroll zoom does, so anything that
 * stops on a visitor's zoom (an intro ease) stops. Returns the new distance.
 */
export function zoomCamera(
    camera: { position: Vector3 },
    controls: ZoomableControls,
    delta: number,
): number {
    const offset = camera.position.clone().sub(controls.target);
    const distance = offset.length();

    if (distance === 0) {
        return distance;
    }

    const next = Math.min(
        controls.maxDistance,
        Math.max(controls.minDistance, distance + delta),
    );

    controls.dispatchEvent?.({ type: 'start' });
    offset.setLength(next);
    camera.position.copy(controls.target).add(offset);
    controls.update();
    controls.dispatchEvent?.({ type: 'end' });

    return next;
}
