import { describe, expect, it } from 'vitest';
import { roomLook } from '../forehall.config';
import {
    defaultDistance,
    easeOutCubic,
    INTRO,
    introPosition,
    shouldPlayIntro,
} from './intro-ease';
import { STUDIO_CAMERA, STUDIO_ORBIT } from './studio-geometry';

function distance(position: [number, number, number]): number {
    const [tx, ty, tz] = STUDIO_CAMERA.target;

    return Math.hypot(position[0] - tx, position[1] - ty, position[2] - tz);
}

describe('intro ease', () => {
    it('lasts 1.5 s', () => {
        expect(INTRO.duration).toBe(1.5);
    });

    it('starts at 1.3 times the default distance, inside the orbit limits', () => {
        const start = distance(introPosition(0));

        expect(start).toBeCloseTo(defaultDistance() * 1.3);
        expect(start).toBeLessThanOrEqual(STUDIO_ORBIT.maxDistance);
    });

    it('ends exactly at the default view', () => {
        expect(introPosition(INTRO.duration)).toEqual(STUDIO_CAMERA.position);
        expect(introPosition(10)).toEqual(STUDIO_CAMERA.position);
        expect(STUDIO_CAMERA.position).toEqual([0, 1.5, 5.2]);
        expect(STUDIO_CAMERA.target).toEqual([0, 0.95, 0]);
        expect(STUDIO_CAMERA.fov).toBe(40);
    });

    it('moves only closer, along the line to the target', () => {
        let previous = Infinity;

        for (let t = 0; t <= INTRO.duration; t += 0.1) {
            const position = introPosition(t);
            const now = distance(position);
            expect(now).toBeLessThanOrEqual(previous);
            previous = now;
            // Same direction as the default view: x stays 0.
            expect(position[0]).toBeCloseTo(0);
        }
    });

    it('eases out', () => {
        expect(easeOutCubic(0)).toBe(0);
        expect(easeOutCubic(1)).toBe(1);
        expect(easeOutCubic(0.5)).toBeGreaterThan(0.5);
        expect(easeOutCubic(-1)).toBe(0);
        expect(easeOutCubic(2)).toBe(1);
    });
});

describe('shouldPlayIntro', () => {
    it('plays for the shipped config', () => {
        expect(
            shouldPlayIntro({ enabled: roomLook.intro, reducedMotion: false }),
        ).toBe(true);
    });

    it('is skipped for reduced motion with the shipped config', () => {
        expect(
            shouldPlayIntro({ enabled: roomLook.intro, reducedMotion: true }),
        ).toBe(false);
    });

    it('plays when on and motion is fine', () => {
        expect(shouldPlayIntro({ enabled: true, reducedMotion: false })).toBe(
            true,
        );
    });

    it('is skipped for reduced motion', () => {
        expect(shouldPlayIntro({ enabled: true, reducedMotion: true })).toBe(
            false,
        );
    });

    it('is skipped when intro is false', () => {
        expect(shouldPlayIntro({ enabled: false, reducedMotion: false })).toBe(
            false,
        );
    });
});
