// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RendererDecision } from './policy.js';
import type { DeviceFacts } from './quality.js';
import { Space } from './Space.js';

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
    vi.restoreAllMocks();
});

function render(ui: React.ReactNode) {
    act(() => root.render(ui));

    return host.querySelector('[data-forehall-space]')!;
}

describe('Space', () => {
    it('shows the poster and no canvas when WebGL2 is missing', () => {
        const decisions: RendererDecision[] = [];
        const space = render(
            <Space
                facts={{ ...mac, webgl2: false }}
                poster={<p>A still of the cube</p>}
                onDecision={(d) => decisions.push(d)}
            >
                <mesh />
            </Space>,
        );

        expect(space.getAttribute('data-tier')).toBe('still');
        expect(space.textContent).toContain('A still of the cube');
        expect(space.querySelector('canvas')).toBeNull();
        expect(decisions.at(-1)).toMatchObject({
            kind: 'poster',
            reason: 'No WebGL2',
        });
    });

    it('shows the poster when Motion is off', () => {
        const space = render(
            <Space facts={mac} motion="off" poster={<p>Poster</p>}>
                <mesh />
            </Space>,
        );

        expect(space.getAttribute('data-tier')).toBe('still');
        expect(space.textContent).toContain('Poster');
    });

    it('falls back to the poster when the canvas can’t start', () => {
        // jsdom has no WebGL, so a canvas decision fails to start.
        vi.spyOn(console, 'error').mockImplementation(() => {});
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        const decisions: RendererDecision[] = [];

        const space = render(
            <Space
                facts={mac}
                poster={<p>Poster</p>}
                onDecision={(d) => decisions.push(d)}
            >
                <mesh />
            </Space>,
        );

        expect(decisions[0]).toMatchObject({ kind: 'canvas', tier: 'high' });
        expect(decisions.at(-1)).toMatchObject({
            kind: 'poster',
            reason: 'The 3D canvas failed to start',
        });
        expect(space.textContent).toContain('Poster');
    });

    it('renders the poster on the server', () => {
        const html = renderToString(
            <Space poster={<p>Server poster</p>}>
                <mesh />
            </Space>,
        );

        expect(html).toContain('Server poster');
        expect(html).toContain('data-tier="pending"');
        expect(html).not.toContain('<canvas');
    });

    it('shows the dev overlay with the tier and reason', () => {
        const space = render(
            <Space
                facts={{ ...mac, webgl2: false }}
                poster={<p>Poster</p>}
                devOverlay
            >
                <mesh />
            </Space>,
        );

        expect(
            space.querySelector('[data-forehall-overlay]')?.textContent,
        ).toBe('still · No WebGL2');
    });

    it('re-reads reduced motion when a Space mounts again', () => {
        // Reads the real (jsdom) device, which has no WebGL2.
        let reduced = false;
        const listeners = new Set<() => void>();
        vi.stubGlobal('matchMedia', (query: string) => ({
            matches: query.includes('reduced-motion') && reduced,
            addEventListener: (_: string, fn: () => void) => listeners.add(fn),
            removeEventListener: (_: string, fn: () => void) =>
                listeners.delete(fn),
        }));
        const reasons: string[] = [];
        const ui = (
            <Space
                poster={<p>Poster</p>}
                onDecision={(d) => reasons.push(d.reason)}
            >
                <mesh />
            </Space>
        );

        render(ui);
        expect(reasons.at(-1)).toBe('No WebGL2');

        // Unmounted (another route); reduced motion turned on meanwhile.
        act(() => root.render(null));
        expect(listeners.size).toBe(0);
        reduced = true;

        render(ui);
        expect(reasons.at(-1)).toBe('Reduced motion is on');

        vi.unstubAllGlobals();
    });
});
