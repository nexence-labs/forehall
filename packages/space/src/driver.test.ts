import { describe, expect, it } from 'vitest';
import { createFrameDriver } from './driver.js';

describe('createFrameDriver', () => {
    it('advances R3F in seconds, not milliseconds', () => {
        const draws: number[] = [];
        const driver = createFrameDriver({
            fps: 60,
            draw: (seconds) => draws.push(seconds),
        });

        driver.tick(1000);
        driver.tick(1000 + 1000 / 60);

        expect(draws).toHaveLength(2);
        // One 60fps frame later: a useFrame delta of ~0.0167s.
        expect(draws[1]! - draws[0]!).toBeCloseTo(1 / 60, 6);
    });

    it('starts the clock at the canvas, not the page', () => {
        const draws: number[] = [];
        const driver = createFrameDriver({
            fps: 60,
            draw: (seconds) => draws.push(seconds),
        });

        // Mounted two minutes into the visit.
        driver.tick(120_000);
        driver.tick(120_000 + 1000 / 60);

        expect(draws[0]).toBe(0);
        expect(draws[1]).toBeCloseTo(1 / 60, 6);
    });

    it('carries on from R3F’s clock after an fps change or remount', () => {
        const draws: number[] = [];
        const driver = createFrameDriver({
            fps: 30,
            draw: (seconds) => draws.push(seconds),
            startSeconds: 42.5,
        });

        driver.tick(90_000);

        expect(draws).toEqual([42.5]);
    });

    it('counts a pause as one frame, not the whole gap', () => {
        const draws: number[] = [];
        const driver = createFrameDriver({
            fps: 60,
            draw: (seconds) => draws.push(seconds),
        });

        driver.tick(1000);
        driver.tick(31_000); // Back from a hidden tab.

        expect(draws[1]! - draws[0]!).toBeCloseTo(1 / 60, 6);
    });

    it('skips draws above the fps cap', () => {
        let draws = 0;
        const driver = createFrameDriver({ fps: 30, draw: () => draws++ });

        for (let now = 1000 / 60; now <= 1000; now += 1000 / 60) {
            driver.tick(now);
        }

        expect(Math.abs(draws - 30)).toBeLessThanOrEqual(1);
    });

    it('reports slow frames from every callback', () => {
        let slow = 0;
        const driver = createFrameDriver({
            fps: 60,
            draw: () => {},
            onSlow: () => slow++,
        });

        for (let i = 0; i <= 75; i++) {
            driver.tick(1000 + i * 30);
        }

        expect(slow).toBe(1);
    });
});
