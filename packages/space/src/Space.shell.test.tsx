// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DeviceFacts } from './quality.js';
import { Space } from './Space.js';

// The poster as loading shell. R3F's Canvas needs WebGL, which jsdom lacks,
// so here it is a plain div, and the scene's "first frame drawn" signal is a
// button the test clicks.
vi.mock('@react-three/fiber', () => ({
    Canvas: ({ children }: { children: React.ReactNode }) => (
        <div data-fake-canvas="">{children}</div>
    ),
}));

vi.mock('./scene.js', () => ({
    SpaceScene: ({ onReady }: { onReady?: () => void }) => (
        <button data-first-frame="" onClick={() => onReady?.()} />
    ),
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

beforeEach(() => {
    host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
});

afterEach(() => {
    act(() => root.unmount());
    host.remove();
});

describe('Space poster as loading shell', () => {
    it('keeps the poster over the canvas until the first frame', () => {
        const onReady = vi.fn();
        act(() =>
            root.render(
                <Space facts={mac} poster={<p>Poster</p>} onReady={onReady}>
                    <mesh />
                </Space>,
            ),
        );

        const space = host.querySelector('[data-forehall-space]')!;
        expect(space.querySelector('[data-fake-canvas]')).not.toBeNull();
        expect(
            space.querySelector('[data-forehall-poster][data-loading]')
                ?.textContent,
        ).toBe('Poster');
        expect(onReady).not.toHaveBeenCalled();

        act(() =>
            (
                space.querySelector('[data-first-frame]') as HTMLButtonElement
            ).click(),
        );

        expect(space.querySelector('[data-forehall-poster]')).toBeNull();
        expect(space.querySelector('[data-fake-canvas]')).not.toBeNull();
        expect(onReady).toHaveBeenCalledTimes(1);
    });

    it('never calls onReady when the poster is the decision', () => {
        const onReady = vi.fn();
        act(() =>
            root.render(
                <Space
                    facts={{ ...mac, webgl2: false }}
                    poster={<p>Poster</p>}
                    onReady={onReady}
                >
                    <mesh />
                </Space>,
            ),
        );

        const space = host.querySelector('[data-forehall-space]')!;
        expect(space.querySelector('[data-fake-canvas]')).toBeNull();
        expect(
            space
                .querySelector('[data-forehall-poster]')
                ?.hasAttribute('data-loading'),
        ).toBe(false);
        expect(onReady).not.toHaveBeenCalled();
    });
});
