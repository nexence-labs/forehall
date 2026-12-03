import { describe, expect, it } from 'vitest';
import { frameLine } from './overlay.js';
import { createFrameTimes, FRAME_WINDOW, p75 } from './stats.js';

describe('p75', () => {
    it('reads the 75th percentile', () => {
        expect(p75([10, 20, 30, 40])).toBe(40);
        expect(p75([5, 1, 3, 2, 4, 6, 8, 7])).toBe(7);
        expect(p75([])).toBe(0);
    });
});

describe('createFrameTimes (dev overlay frame time)', () => {
    it('waits for a quarter of the window before reporting', () => {
        const frames = createFrameTimes(8);
        frames.add(16);

        expect(frames.p75()).toBeNull();

        frames.add(16);
        expect(frames.p75()).toBe(16);
    });

    it('looks back over the last window of frames only', () => {
        const frames = createFrameTimes(4);
        for (const ms of [100, 100, 100, 100, 16, 16, 16, 16]) {
            frames.add(ms);
        }

        expect(frames.p75()).toBe(16);
    });

    it('ignores pauses, so a hidden tab does not count as a slow frame', () => {
        const frames = createFrameTimes(4);
        for (const ms of [16, 5000, 16, 0, 33]) {
            frames.add(ms);
        }

        expect(frames.p75()).toBe(33);
    });

    it('reads throttled frames the way the S3 p75 check needs', () => {
        const frames = createFrameTimes();
        // Three in four frames at 60 fps, one in four at 4× slower.
        for (let i = 0; i < FRAME_WINDOW; i++) {
            frames.add(i % 4 === 3 ? 66.7 : 16.7);
        }

        expect(frames.p75()).toBe(66.7);
    });
});

describe('frameLine', () => {
    it('shows the p75 against the tier budget', () => {
        expect(frameLine(18.24, 60)).toBe(
            'frame p75 18.2 ms (budget 16.7 ms at 60 fps)',
        );
        expect(frameLine(null, 30)).toBe(
            'frame p75 measuring… (budget 33.3 ms at 30 fps)',
        );
        expect(frameLine(20, null)).toBe('frame p75 20.0 ms');
    });
});
