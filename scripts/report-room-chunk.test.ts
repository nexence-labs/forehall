import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
    chunkFiles,
    measure,
    ROOM_PAGE,
    type Manifest,
} from './report-room-chunk.ts';

const manifest: Manifest = {
    [ROOM_PAGE]: {
        file: 'assets/show-a.js',
        imports: ['_three.js', '_shared.js'],
    },
    '_three.js': { file: 'assets/three-b.js', imports: ['_shared.js'] },
    '_shared.js': { file: 'assets/shared-c.js' },
    'resources/css/app.css': { file: 'assets/app-d.css' },
};

let dir: string | undefined;

afterEach(() => {
    if (dir) {
        rmSync(dir, { recursive: true, force: true });
    }
    dir = undefined;
});

describe('report-room-chunk', () => {
    it('follows static imports once each', () => {
        expect(chunkFiles(manifest, ROOM_PAGE).sort()).toEqual([
            'assets/shared-c.js',
            'assets/show-a.js',
            'assets/three-b.js',
        ]);
    });

    it('fails when the page is missing from the build', () => {
        expect(() =>
            chunkFiles(manifest, 'resources/js/pages/nowhere.tsx'),
        ).toThrow(/no entry/);
    });

    it('measures minified and gzipped bytes', () => {
        dir = mkdtempSync(join(tmpdir(), 'room-chunk-'));
        mkdirSync(join(dir, 'assets'));
        writeFileSync(join(dir, 'assets/a.js'), 'x'.repeat(1000));

        const sizes = measure(dir, ['assets/a.js']);

        expect(sizes.files).toBe(1);
        expect(sizes.bytes).toBe(1000);
        expect(sizes.gzipBytes).toBeGreaterThan(0);
        expect(sizes.gzipBytes).toBeLessThan(100);
    });
});
