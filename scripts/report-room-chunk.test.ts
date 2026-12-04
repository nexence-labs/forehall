import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
    BUDGETS,
    budgetWarnings,
    chunkFiles,
    measure,
    posterFiles,
    ROOM_PAGE,
    splitPage,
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

    it('splits the shell from the lazy 3D chunk', () => {
        const split: Manifest = {
            [ROOM_PAGE]: {
                file: 'assets/show-a.js',
                imports: ['_react.js'],
                dynamicImports: [
                    'resources/js/components/room/room-canvas.tsx',
                ],
            },
            '_react.js': { file: 'assets/react-b.js' },
            'resources/js/components/room/room-canvas.tsx': {
                file: 'assets/room-canvas-c.js',
                imports: ['_three.js', '_react.js'],
            },
            '_three.js': { file: 'assets/three-d.js' },
        };

        const { shell, lazy } = splitPage(split, ROOM_PAGE);

        expect(shell.sort()).toEqual(['assets/react-b.js', 'assets/show-a.js']);
        // React is already in the shell, so it isn't counted again.
        expect(lazy.sort()).toEqual([
            'assets/room-canvas-c.js',
            'assets/three-d.js',
        ]);
    });

    it("does not follow the app entry's page glob", () => {
        const withApp: Manifest = {
            [ROOM_PAGE]: {
                file: 'assets/show-a.js',
                imports: ['resources/js/app.tsx'],
                dynamicImports: ['_canvas.js'],
            },
            'resources/js/app.tsx': {
                file: 'assets/app-b.js',
                dynamicImports: [ROOM_PAGE, 'resources/js/pages/welcome.tsx'],
            },
            'resources/js/pages/welcome.tsx': { file: 'assets/welcome-c.js' },
            '_canvas.js': { file: 'assets/canvas-d.js' },
        };

        expect(
            splitPage(withApp, ROOM_PAGE, 'resources/js/app.tsx').lazy,
        ).toEqual(['assets/canvas-d.js']);
    });

    it('finds no lazy chunk for a page that loads everything up front', () => {
        expect(splitPage(manifest, ROOM_PAGE).lazy).toEqual([]);
    });

    it('fails when a lazy chunk is missing from the build', () => {
        const broken: Manifest = {
            [ROOM_PAGE]: {
                file: 'assets/show-a.js',
                dynamicImports: ['_gone.js'],
            },
        };

        expect(() => splitPage(broken, ROOM_PAGE)).toThrow(/no entry/);
    });

    it('lists poster files and their sizes, not other assets', () => {
        dir = mkdtempSync(join(tmpdir(), 'room-posters-'));
        writeFileSync(join(dir, 'poster-light.svg'), 'x'.repeat(1200));
        writeFileSync(join(dir, 'poster-dark.svg'), 'x'.repeat(1300));
        writeFileSync(join(dir, 'cube.png'), 'x');
        writeFileSync(join(dir, 'README.md'), 'x');

        expect(posterFiles(dir)).toEqual([
            { file: 'poster-dark.svg', bytes: 1300 },
            { file: 'poster-light.svg', bytes: 1200 },
        ]);
        expect(posterFiles(join(dir, 'missing'))).toEqual([]);
    });

    it('warns over the #1299 budget, and only warns', () => {
        const small = { files: 1, bytes: 1, gzipBytes: 1 };

        expect(budgetWarnings(small, small)).toEqual([]);
        expect(
            budgetWarnings(
                { ...small, gzipBytes: BUDGETS.shellGzipBytes + 1 },
                { ...small, gzipBytes: BUDGETS.lazyGzipBytes + 1 },
            ),
        ).toEqual([
            expect.stringMatching(/^Shell .* over the 150\.0 KB budget/),
            expect.stringMatching(
                /^Lazy 3D chunk .* over the 300\.0 KB budget/,
            ),
        ]);
        expect(
            budgetWarnings(small, { files: 0, bytes: 0, gzipBytes: 0 }),
        ).toEqual([expect.stringMatching(/No lazy 3D chunk/)]);
    });
});
