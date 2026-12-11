// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DeviceFacts } from './quality.js';
import type { ZoomFn } from './scene.js';
import { Selectable, useSelection } from './selection.js';
import { Space } from './Space.js';

// The room's keys. jsdom has no WebGL, so the canvas is a plain div and the
// scene renders its children and lends the Space a zoom spy.
const zoom = vi.fn<ZoomFn>(() => true);

vi.mock('@react-three/fiber', () => ({
    Canvas: ({ children }: { children: React.ReactNode }) => (
        <div data-fake-canvas="">{children}</div>
    ),
}));

vi.mock('./scene.js', () => ({
    SpaceScene: ({
        children,
        zoomRef,
    }: {
        children: React.ReactNode;
        zoomRef?: { current: ZoomFn | null };
    }) => {
        if (zoomRef) {
            zoomRef.current = zoom;
        }

        return <>{children}</>;
    },
}));

(
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const mac: DeviceFacts = {
    reducedMotion: false,
    saveData: false,
    webgl2: true,
    gpu: 'Apple M4 Pro',
    cores: 12,
    coarsePointer: false,
    smallScreen: false,
};

let host: HTMLDivElement;
let root: Root;

function Probe() {
    const { selected } = useSelection();

    return <output data-selected={selected ?? ''} />;
}

beforeEach(() => {
    host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
    zoom.mockClear();
    // <group> is an R3F element; react-dom warns about it here.
    vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
    act(() => root.unmount());
    host.remove();
    vi.restoreAllMocks();
});

function renderRoom() {
    act(() =>
        root.render(
            <Space facts={mac} poster={<p>Poster</p>} label="Studio">
                <Selectable id="vessel">
                    <mesh />
                </Selectable>
                <Probe />
            </Space>,
        ),
    );

    const space = host.querySelector<HTMLDivElement>('[data-forehall-space]')!;
    const selected = () =>
        host.querySelector('output')!.getAttribute('data-selected');

    return { space, selected };
}

function press(target: Element, key: string, init: KeyboardEventInit = {}) {
    const event = new KeyboardEvent('keydown', {
        key,
        bubbles: true,
        cancelable: true,
        ...init,
    });
    act(() => {
        target.dispatchEvent(event);
    });

    return event;
}

describe('Space keyboard', () => {
    it('is a focusable 3D room group', () => {
        const { space } = renderRoom();

        expect(space.getAttribute('tabindex')).toBe('0');
        expect(space.getAttribute('role')).toBe('group');
        expect(space.getAttribute('aria-roledescription')).toBe('3D room');
        expect(space.getAttribute('aria-label')).toBe('Studio');
    });

    it.each(['Enter', ' '])('selects the vessel with %j', (key) => {
        const { space, selected } = renderRoom();

        const event = press(space, key);

        expect(selected()).toBe('vessel');
        expect(event.defaultPrevented).toBe(true);
    });

    it('deselects with Escape, then moves focus out', () => {
        const { space, selected } = renderRoom();
        space.focus();

        press(space, 'Enter');
        expect(selected()).toBe('vessel');

        press(space, 'Escape');
        expect(selected()).toBe('');
        expect(document.activeElement).toBe(space);

        press(space, 'Escape');
        expect(document.activeElement).not.toBe(space);
    });

    it.each([
        ['+', -0.4],
        ['=', -0.4],
        ['-', 0.4],
    ])('zooms with %j by %d m', (key, delta) => {
        const { space } = renderRoom();

        const event = press(space, key, { shiftKey: key === '+' });

        expect(zoom).toHaveBeenCalledWith(delta);
        expect(event.defaultPrevented).toBe(true);
    });

    it('leaves browser zoom shortcuts alone', () => {
        const { space } = renderRoom();

        press(space, '=', { metaKey: true });
        press(space, '-', { ctrlKey: true });

        expect(zoom).not.toHaveBeenCalled();
    });

    it('ignores room keys typed into form fields', () => {
        const { space, selected } = renderRoom();
        const input = document.createElement('input');
        const textarea = document.createElement('textarea');
        space.append(input, textarea);

        for (const field of [input, textarea]) {
            for (const key of ['Enter', ' ', '+', '=', '-']) {
                expect(press(field, key).defaultPrevented).toBe(false);
            }
        }

        expect(selected()).toBe('');
        expect(zoom).not.toHaveBeenCalled();

        press(space, 'Enter');
        press(input, 'Escape');
        expect(selected()).toBe('vessel');
    });

    it('does not trap Tab', () => {
        const { space, selected } = renderRoom();

        expect(press(space, 'Tab').defaultPrevented).toBe(false);
        expect(press(space, 'Tab', { shiftKey: true }).defaultPrevented).toBe(
            false,
        );
        expect(selected()).toBe('');
    });
});
