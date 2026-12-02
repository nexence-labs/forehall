import { describe, expect, it } from 'vitest';
import { readDeviceFacts, type DeviceEnvironment } from './device.js';
import { KEYBOARD_MAP, keyboardAction } from './keyboard.js';
import { FRAME_BUDGET, overFrameBudget, readRendererStats } from './stats.js';

describe('keyboardAction', () => {
    it('maps the documented keys', () => {
        expect(keyboardAction('Escape')).toBe('clear-selection');
        expect(keyboardAction('ArrowLeft')).toBe('orbit-left');
        expect(keyboardAction('+')).toBe('zoom-in');
        expect(keyboardAction('Enter')).toBe('activate');
    });

    it('ignores other keys, including inherited property names', () => {
        expect(keyboardAction('a')).toBeNull();
        expect(keyboardAction('toString')).toBeNull();
    });

    it('gives every action at least one key', () => {
        expect(new Set(Object.values(KEYBOARD_MAP)).size).toBe(10);
    });
});

describe('readRendererStats and overFrameBudget', () => {
    const info = (calls: number, triangles: number) => ({
        render: { calls, triangles },
        memory: { geometries: 3, textures: 2 },
    });

    it('reads draw calls, triangles, geometries and textures', () => {
        expect(readRendererStats(info(12, 3400))).toEqual({
            drawCalls: 12,
            triangles: 3400,
            geometries: 3,
            textures: 2,
        });
    });

    it('passes a frame within budget', () => {
        expect(
            overFrameBudget(
                readRendererStats(
                    info(FRAME_BUDGET.drawCalls, FRAME_BUDGET.triangles),
                ),
            ),
        ).toEqual([]);
    });

    it('names each gate a frame breaks', () => {
        expect(overFrameBudget(readRendererStats(info(41, 100_001)))).toEqual([
            '41 draw calls (budget 40)',
            '100001 triangles (budget 100000)',
        ]);
    });
});

describe('readDeviceFacts', () => {
    const env = (
        overrides: {
            media?: Record<string, boolean>;
            gl?: unknown;
            navigator?: Record<string, unknown>;
            screen?: { width: number; height: number };
        } = {},
    ) =>
        ({
            matchMedia: (query: string) => ({
                matches: overrides.media?.[query] ?? false,
            }),
            navigator: { hardwareConcurrency: 10, ...overrides.navigator },
            screen: overrides.screen ?? { width: 1512, height: 982 },
            document: {
                createElement: () => ({
                    getContext: () => overrides.gl ?? null,
                }),
            },
        }) as unknown as DeviceEnvironment;

    const gl = (renderer: string) => {
        let lost = false;

        return {
            RENDERER: 0x1f01,
            getExtension: (name: string) =>
                name === 'WEBGL_debug_renderer_info'
                    ? { UNMASKED_RENDERER_WEBGL: 0x9246 }
                    : {
                          loseContext: () => {
                              lost = true;
                          },
                      },
            getParameter: (p: number) => (p === 0x9246 ? renderer : 'WebGL'),
            get lost() {
                return lost;
            },
        };
    };

    it('reports nothing to draw on outside a browser', () => {
        expect(readDeviceFacts(undefined)).toMatchObject({
            webgl2: false,
            cores: 0,
        });
    });

    it('reads WebGL2, the GPU name and gives the context back', () => {
        const context = gl('Apple M4 Pro');
        const facts = readDeviceFacts(env({ gl: context }));

        expect(facts).toMatchObject({ webgl2: true, gpu: 'Apple M4 Pro' });
        expect(context.lost).toBe(true);
    });

    it('reports no WebGL2 when the context is missing or throws', () => {
        expect(readDeviceFacts(env()).webgl2).toBe(false);

        const throwing = env();
        throwing.document.createElement = () => {
            throw new Error('blocked');
        };
        expect(readDeviceFacts(throwing).webgl2).toBe(false);
    });

    it('reads media queries, connection, memory and screen size', () => {
        expect(
            readDeviceFacts(
                env({
                    media: {
                        '(prefers-reduced-motion: reduce)': true,
                        '(pointer: coarse)': true,
                    },
                    navigator: {
                        connection: { saveData: true, effectiveType: '3g' },
                        deviceMemory: 4,
                    },
                    screen: { width: 430, height: 932 },
                }),
            ),
        ).toMatchObject({
            reducedMotion: true,
            coarsePointer: true,
            saveData: true,
            effectiveType: '3g',
            memory: 4,
            cores: 10,
            smallScreen: true,
        });
    });

    it('treats a matchMedia that throws as no match', () => {
        const broken = env();
        broken.matchMedia = () => {
            throw new Error('nope');
        };

        expect(readDeviceFacts(broken).reducedMotion).toBe(false);
    });

    it('assumes 4 cores when the browser hides the count', () => {
        expect(
            readDeviceFacts(env({ navigator: { hardwareConcurrency: 0 } }))
                .cores,
        ).toBe(4);
    });
});
