// Reports how much JavaScript a browser loads for the starter's room page
// (`pnpm size:room`, after `pnpm starter:build`). It only reports: there is
// no budget for it yet (spec #1681, open question 1), so it never fails on
// size. It does fail if the build or the page is missing.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';

export const ROOM_PAGE = 'resources/js/pages/rooms/show.tsx';
export const APP_ENTRY = 'resources/js/app.tsx';

type ManifestChunk = { file: string; imports?: string[] };
export type Manifest = Record<string, ManifestChunk>;

/** The JS files a manifest entry loads: its own file and static imports. */
export function chunkFiles(manifest: Manifest, key: string): string[] {
    const files = new Set<string>();
    const seen = new Set<string>();

    const visit = (name: string) => {
        if (seen.has(name)) {
            return;
        }
        seen.add(name);

        const chunk = manifest[name];
        if (chunk === undefined) {
            throw new Error(`The Vite manifest has no entry for ${name}.`);
        }
        if (chunk.file.endsWith('.js')) {
            files.add(chunk.file);
        }
        for (const imported of chunk.imports ?? []) {
            visit(imported);
        }
    };

    visit(key);

    return [...files];
}

export type Sizes = { files: number; bytes: number; gzipBytes: number };

export function measure(buildDir: string, files: string[]): Sizes {
    let bytes = 0;
    let gzipBytes = 0;

    for (const file of files) {
        const content = readFileSync(join(buildDir, file));
        bytes += content.length;
        gzipBytes += gzipSync(content).length;
    }

    return { files: files.length, bytes, gzipBytes };
}

const kb = (n: number) => `${(n / 1024).toFixed(1)} KB`;

function main(): number {
    const buildDir = join(process.cwd(), 'starter/public/build');
    const manifestPath = join(buildDir, 'manifest.json');

    if (!existsSync(manifestPath)) {
        console.error(
            'No starter build found. Run `pnpm starter:build` first.',
        );
        return 1;
    }

    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as Manifest;
    const pageFiles = chunkFiles(manifest, ROOM_PAGE);
    const page = measure(buildDir, pageFiles);
    const withApp = measure(buildDir, [
        ...new Set([...chunkFiles(manifest, APP_ENTRY), ...pageFiles]),
    ]);

    console.log(
        `Room page JS: ${kb(page.bytes)} minified, ${kb(page.gzipBytes)} gzipped (${page.files} files).`,
    );
    console.log(
        `With the app entry: ${kb(withApp.bytes)} minified, ${kb(withApp.gzipBytes)} gzipped (${withApp.files} files).`,
    );
    console.log('Reported only: there is no JS budget yet.');

    return 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
    process.exitCode = main();
}
