import { describe, expect, it } from 'vitest';
import { defaultRendererPolicy } from './policy.js';
import { DEFAULT_TIER_SETTINGS, type DeviceFacts } from './quality.js';

const mac: DeviceFacts = {
    reducedMotion: false,
    saveData: false,
    webgl2: true,
    gpu: 'Apple M4 Pro',
    cores: 12,
    coarsePointer: false,
    smallScreen: false,
};

describe('defaultRendererPolicy', () => {
    it('picks the poster when WebGL2 is missing', () => {
        expect(
            defaultRendererPolicy({
                facts: { ...mac, webgl2: false },
                motion: 'full',
            }),
        ).toEqual({ kind: 'poster', tier: 'still', reason: 'No WebGL2' });
    });

    it('picks the poster when reduced motion is on', () => {
        expect(
            defaultRendererPolicy({
                facts: { ...mac, reducedMotion: true },
                motion: 'full',
            }),
        ).toMatchObject({ kind: 'poster', reason: 'Reduced motion is on' });
    });

    it('picks the poster when Motion is off on a capable device', () => {
        expect(
            defaultRendererPolicy({ facts: mac, motion: 'off' }),
        ).toMatchObject({ kind: 'poster', reason: 'Motion is off' });
    });

    it('defaults to a WebGL2 canvas at the detected tier', () => {
        expect(defaultRendererPolicy({ facts: mac, motion: 'full' })).toEqual({
            kind: 'canvas',
            backend: 'webgl2',
            tier: 'high',
            settings: DEFAULT_TIER_SETTINGS.high,
            reason: '12 cores · Apple M4 Pro',
        });
    });

    it('never runs above the ceiling left by slow-frame drops', () => {
        expect(
            defaultRendererPolicy({
                facts: mac,
                motion: 'full',
                capable: 'lite',
            }),
        ).toMatchObject({ kind: 'canvas', tier: 'lite' });
    });

    it('shows the poster once slow frames drop past the last tier', () => {
        expect(
            defaultRendererPolicy({
                facts: mac,
                motion: 'full',
                capable: 'still',
            }),
        ).toMatchObject({
            kind: 'poster',
            reason: 'Frames were too slow at every tier',
        });
    });

    it('uses the app’s tier settings', () => {
        const tierSettings = {
            ...DEFAULT_TIER_SETTINGS,
            high: { dpr: 1.25, fps: 45 },
        };

        expect(
            defaultRendererPolicy({ facts: mac, motion: 'full', tierSettings }),
        ).toMatchObject({ settings: { dpr: 1.25, fps: 45 } });
    });
});
