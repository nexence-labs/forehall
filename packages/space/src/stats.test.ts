import { describe, expect, it } from 'vitest';
import { frameLine, statsLines, textureLine } from './overlay.js';
import {
    createFrameTimes,
    estimateTextureBytes,
    formatBytes,
    FRAME_WINDOW,
    p75,
    WARMUP_MS,
} from './stats.js';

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

    it('skips warm-up frames, so p75 is steady state only', () => {
        const frames = createFrameTimes(4, 100);
        // 100 ms of slow warm-up frames (shader compiles, first uploads).
        for (const ms of [50, 50]) {
            frames.add(ms);
        }
        expect(frames.p75()).toBeNull();

        for (const ms of [16, 16, 16, 16]) {
            frames.add(ms);
        }
        expect(frames.p75()).toBe(16);
    });

    it('does not count pauses towards the warm-up', () => {
        const frames = createFrameTimes(4, 100);
        frames.add(5000); // A hidden tab, not warm-up.
        frames.add(16);
        frames.add(16);

        expect(frames.p75()).toBeNull();
    });

    it('does not repeat the warm-up after a reset', () => {
        const frames = createFrameTimes(4, 32);
        for (const ms of [16, 16, 20, 20]) {
            frames.add(ms);
        }
        expect(frames.p75()).toBe(20);

        frames.reset();
        expect(frames.p75()).toBeNull();
        frames.add(30);
        expect(frames.p75()).toBe(30);
    });

    it('warms up for two seconds in the overlay', () => {
        expect(WARMUP_MS).toBe(2000);
    });
});

describe('estimateTextureBytes', () => {
    it('counts RGBA8 with a mipmap chain by default', () => {
        // 1024² × 4 bytes = 4 MB, plus a third for mipmaps.
        expect(estimateTextureBytes({ width: 1024, height: 1024 })).toBe(
            Math.round((1024 * 1024 * 4 * 4) / 3),
        );
    });

    it('counts faces, layers, texel size and no mipmaps', () => {
        expect(
            estimateTextureBytes({
                width: 256,
                height: 256,
                faces: 6,
                bytesPerTexel: 8,
                mipmaps: false,
            }),
        ).toBe(256 * 256 * 6 * 8);
        expect(
            estimateTextureBytes({
                width: 4,
                height: 4,
                depth: 3,
                mipmaps: false,
            }),
        ).toBe(4 * 4 * 3 * 4);
    });
});

describe('formatBytes', () => {
    it('picks B, KB or MB', () => {
        expect(formatBytes(512)).toBe('512 B');
        expect(formatBytes(1536)).toBe('1.5 KB');
        expect(formatBytes(32 * 1024 * 1024)).toBe('32.0 MB');
        expect(formatBytes(0)).toBe('0 B');
    });
});

describe('overlay lines', () => {
    const stats = {
        drawCalls: 3,
        triangles: 24,
        geometries: 2,
        textures: 1,
        frameP75Ms: 16.4,
        textureBytes: 5 * 1024 * 1024,
    };

    it('shows the texture count with the estimated GPU bytes', () => {
        expect(textureLine(stats)).toBe(
            'textures 1 (~5.0 MB GPU est.) · geometries 2',
        );
        expect(textureLine({ ...stats, textureBytes: undefined })).toBe(
            'textures 1 · geometries 2',
        );
    });

    it('keeps the existing readout for one state', () => {
        expect(statsLines(stats, 60)).toEqual([
            'draw calls 3 · triangles 24',
            'textures 1 (~5.0 MB GPU est.) · geometries 2',
            'frame p75 16.4 ms (budget 16.7 ms at 60 fps)',
        ]);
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
