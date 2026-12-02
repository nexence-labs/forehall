import { describe, expect, it } from 'vitest';
import {
    createFrameBudget,
    createFrameCap,
    DEFAULT_TIER_SETTINGS,
    detectTier,
    lowerTier,
    MOTIONS,
    parseMotion,
    slowerOf,
    TIER_ORDER,
    tierFor,
    type DeviceFacts,
    type Motion,
    type Tier,
} from './quality.js';

const mac: DeviceFacts = {
    reducedMotion: false,
    saveData: false,
    webgl2: true,
    gpu: 'ANGLE (Apple, ANGLE Metal Renderer: Apple M4 Pro, Unspecified Version)',
    memory: undefined,
    cores: 12,
    coarsePointer: false,
    smallScreen: false,
};

describe('detectTier', () => {
    it('gives a capable desktop the high tier', () => {
        expect(detectTier(mac).tier).toBe('high');
    });

    it.each<[string, Partial<DeviceFacts>, string]>([
        ['reduced motion', { reducedMotion: true }, 'Reduced motion is on'],
        ['data saver', { saveData: true }, 'Data saver is on'],
        ['a 2g connection', { effectiveType: '2g' }, 'Slow connection (2g)'],
        [
            'a slow-2g connection',
            { effectiveType: 'slow-2g' },
            'Slow connection (slow-2g)',
        ],
        ['a 3g connection', { effectiveType: '3g' }, 'Slow connection (3g)'],
        ['no WebGL2', { webgl2: false }, 'No WebGL2'],
        ['SwiftShader', { gpu: 'Google SwiftShader' }, 'Software graphics'],
        ['llvmpipe', { gpu: 'llvmpipe (LLVM 15.0.7)' }, 'Software graphics'],
        [
            'a software renderer',
            { gpu: 'Microsoft Basic Render Driver (Software)' },
            'Software graphics',
        ],
    ])('gives the still poster for %s', (_, facts, reason) => {
        expect(detectTier({ ...mac, ...facts })).toEqual({
            tier: 'still',
            reason,
        });
    });

    it('checks reduced motion before anything else', () => {
        expect(
            detectTier({
                ...mac,
                reducedMotion: true,
                saveData: true,
                webgl2: false,
            }).reason,
        ).toBe('Reduced motion is on');
    });

    it.each(['4g', undefined])(
        'keeps a %s connection on the device tier',
        (effectiveType) => {
            expect(detectTier({ ...mac, effectiveType }).tier).toBe('high');
        },
    );

    it.each<[string, Partial<DeviceFacts>]>([
        ['little memory', { memory: 4 }],
        ['few cores', { cores: 4 }],
        ['an old Mali GPU', { gpu: 'Mali-G52' }],
        ['a Mali-400', { gpu: 'Mali-400 MP' }],
        ['an old Adreno', { gpu: 'Adreno (TM) 506' }],
        ['PowerVR', { gpu: 'PowerVR Rogue GE8320' }],
        ['old Intel HD', { gpu: 'Intel(R) HD Graphics 4000' }],
        ['Intel GMA', { gpu: 'Intel GMA 950' }],
    ])('gives the lite tier for %s', (_, facts) => {
        expect(detectTier({ ...mac, ...facts }).tier).toBe('lite');
    });

    it('does not count plenty of memory against a device', () => {
        expect(detectTier({ ...mac, memory: 8 }).tier).toBe('high');
    });

    it.each<[string, Partial<DeviceFacts>]>([
        ['a touch screen', { gpu: 'Apple GPU', coarsePointer: true }],
        ['a small screen', { gpu: 'Apple GPU', smallScreen: true }],
    ])('gives the standard tier for %s', (_, facts) => {
        expect(detectTier({ ...mac, ...facts }).tier).toBe('standard');
    });

    it.each([
        'NVIDIA GeForce RTX 4070',
        'NVIDIA GeForce GTX 1660',
        'AMD Radeon RX 7800',
        'AMD Radeon Pro 5500M',
        'Intel(R) Arc A770',
        'Apple GPU',
    ])('gives a desktop with %s the high tier', (gpu) => {
        expect(detectTier({ ...mac, gpu }).tier).toBe('high');
    });

    it('needs 8 cores for the high tier', () => {
        expect(detectTier({ ...mac, cores: 6 }).tier).toBe('standard');
    });

    it('gives an unknown GPU the standard tier', () => {
        expect(detectTier({ ...mac, gpu: '' })).toEqual({
            tier: 'standard',
            reason: '12 cores · GPU hidden',
        });
    });

    it('names cores, memory and GPU in the reason', () => {
        expect(
            detectTier({ ...mac, memory: 16, gpu: 'Apple GPU' }).reason,
        ).toBe('12 cores · 16 GB · Apple GPU');
    });
});

describe('tierFor', () => {
    // Every Motion choice against every detected tier.
    const expected: Record<Motion, Record<Tier, Tier>> = {
        full: {
            high: 'high',
            standard: 'standard',
            lite: 'lite',
            still: 'still',
        },
        lite: { high: 'lite', standard: 'lite', lite: 'lite', still: 'still' },
        off: {
            high: 'still',
            standard: 'still',
            lite: 'still',
            still: 'still',
        },
    };

    for (const motion of MOTIONS) {
        for (const capable of TIER_ORDER) {
            it(`runs ${expected[motion][capable]} for ${motion} on a ${capable} device`, () => {
                expect(tierFor(motion, capable)).toBe(
                    expected[motion][capable],
                );
            });
        }
    }
});

describe('DEFAULT_TIER_SETTINGS', () => {
    it('lowers the pixel ratio as the tiers step down', () => {
        expect(DEFAULT_TIER_SETTINGS.high.dpr).toBeGreaterThan(
            DEFAULT_TIER_SETTINGS.standard.dpr,
        );
        expect(DEFAULT_TIER_SETTINGS.standard.dpr).toBeGreaterThan(
            DEFAULT_TIER_SETTINGS.lite.dpr,
        );
    });

    it('caps the lite tier at 30fps', () => {
        expect(DEFAULT_TIER_SETTINGS.lite.fps).toBe(30);
    });
});

describe('lowerTier and slowerOf', () => {
    it('steps down one tier and stops at still', () => {
        expect(lowerTier('high')).toBe('standard');
        expect(lowerTier('standard')).toBe('lite');
        expect(lowerTier('lite')).toBe('still');
        expect(lowerTier('still')).toBe('still');
    });

    it('picks the slower of two tiers in either order', () => {
        expect(slowerOf('high', 'lite')).toBe('lite');
        expect(slowerOf('still', 'standard')).toBe('still');
        expect(slowerOf('lite', 'lite')).toBe('lite');
    });
});

describe('parseMotion', () => {
    it('accepts only the three choices', () => {
        expect(parseMotion('lite')).toBe('lite');
        expect(parseMotion('turbo')).toBe('full');
        expect(parseMotion(null, 'off')).toBe('off');
    });
});

describe('createFrameBudget', () => {
    const feed = (
        budget: ReturnType<typeof createFrameBudget>,
        ms: number,
        frames: number,
    ) => {
        let dropped = 0;

        for (let i = 0; i < frames; i++) {
            if (budget.add(ms)) {
                dropped++;
            }
        }

        return dropped;
    };

    it('never drops a tier that keeps up', () => {
        expect(feed(createFrameBudget(60), 16.7, 600)).toBe(0);
    });

    it('drops after three slow checks, about three seconds at 60fps', () => {
        const budget = createFrameBudget(60);

        // Checks land at frames 45, 60 and 75; the third strike drops.
        expect(feed(budget, 30, 74)).toBe(0);
        expect(feed(budget, 30, 1)).toBe(1);
    });

    it('starts counting afresh after a drop', () => {
        const budget = createFrameBudget(60);
        feed(budget, 30, 75);

        expect(feed(budget, 30, 74)).toBe(0);
        expect(feed(budget, 30, 1)).toBe(1);
    });

    it('ignores a single hitch', () => {
        const budget = createFrameBudget(60);
        feed(budget, 16.7, 100);

        expect(feed(budget, 200, 5) + feed(budget, 16.7, 200)).toBe(0);
    });

    it('ignores long gaps from a hidden tab', () => {
        expect(feed(createFrameBudget(60), 1000, 200)).toBe(0);
    });

    it('forgets strikes on reset', () => {
        const budget = createFrameBudget(60);
        feed(budget, 30, 74);
        budget.reset();

        expect(feed(budget, 30, 74)).toBe(0);
    });
});

describe('createFrameCap', () => {
    // Draws in one second of animation callbacks at a screen's refresh rate.
    const drawsPerSecond = (hz: number, fps: number) => {
        const cap = createFrameCap();
        let draws = 0;

        for (let now = 1000 / hz; now <= 1000; now += 1000 / hz) {
            if (cap.due(now, fps)) {
                draws++;
            }
        }

        return draws;
    };

    it.each([
        [60, 60, 60],
        [75, 60, 60],
        [80, 60, 60],
        [120, 60, 60],
        [144, 60, 60],
        [60, 30, 30],
        [75, 30, 30],
    ])('draws at the cap on a %iHz screen capped at %ifps', (hz, fps, want) => {
        expect(Math.abs(drawsPerSecond(hz, fps) - want)).toBeLessThanOrEqual(1);
    });

    it('never draws faster than the screen', () => {
        expect(drawsPerSecond(50, 60)).toBe(50);
    });

    it('starts afresh after a pause instead of drawing a burst', () => {
        const cap = createFrameCap();
        cap.due(0, 60);

        expect(cap.due(500, 60)).toBe(true);
        expect(cap.due(500 + 1000 / 120, 60)).toBe(false);
    });

    it('draws straight away after reset', () => {
        const cap = createFrameCap();
        cap.due(10, 60);
        cap.reset();

        expect(cap.due(11, 60)).toBe(true);
    });

    it('keeps a fast device on a 75Hz screen at its tier', () => {
        // The budget sees every callback (13.3ms apart), not the capped
        // draws, so the cap's skips never count as slowness.
        const budget = createFrameBudget(60);
        let drops = 0;

        for (let i = 0; i < 1000; i++) {
            if (budget.add(1000 / 75)) {
                drops++;
            }
        }

        expect(drops).toBe(0);
    });
});
