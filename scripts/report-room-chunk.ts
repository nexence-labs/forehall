// Reports how much JavaScript a browser loads for the starter's room page
// (`pnpm size:room`, after `pnpm starter:build`): the light shell that paints
// first, and the lazy 3D chunk (three.js, R3F, drei, @forehall/space) it
// loads after. It also lists the poster files the shell shows meanwhile.
//
// It only reports. The #1299 budget is 150 KB for the shell and 300 KB for
// the lazy 3D chunk, gzipped; going over prints a warning, never a failure,
// until 0.1.0 sets a failing gate from the beta numbers (#1723 Q5). It does
// fail if the build or the page is missing.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';

export const ROOM_PAGE = 'resources/js/pages/rooms/show.tsx';
export const APP_ENTRY = 'resources/js/app.tsx';

/** The #1299 budget, gzipped. Report-only until 0.1.0. */
export const BUDGETS = {
    shellGzipBytes: 150 * 1024,
    lazyGzipBytes: 300 * 1024,
} as const;

/** Posters live as files here, not as data URIs in the JS. */
export const POSTER_DIR = 'starter/public/rooms';
const POSTER_EXTENSIONS = new Set([
    '.svg',
    '.png',
    '.jpg',
    '.jpeg',
    '.webp',
    '.avif',
]);

type ManifestChunk = {
    file: string;
    imports?: string[];
    dynamicImports?: string[];
};
export type Manifest = Record<string, ManifestChunk>;

/** The manifest keys an entry loads up front: itself and static imports. */
function staticKeys(manifest: Manifest, key: string): string[] {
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
        for (const imported of chunk.imports ?? []) {
            visit(imported);
        }
    };

    visit(key);

    return [...seen];
}

const jsFiles = (manifest: Manifest, keys: string[]) =>
    keys
        .map((key) => manifest[key]!.file)
        .filter((file) => file.endsWith('.js'));

/** The JS files a manifest entry loads: its own file and static imports. */
export function chunkFiles(manifest: Manifest, key: string): string[] {
    return [...new Set(jsFiles(manifest, staticKeys(manifest, key)))];
}

export type Split = {
    /** What the page loads before it paints. */
    shell: string[];
    /** What its import() calls load after, minus what the shell has. */
    lazy: string[];
};

/**
 * Splits a page into its shell and the chunks it loads with import(). The
 * import() calls of `sharedEntry` (the app entry, whose page glob imports
 * every page) are not the page's own, so they are not followed.
 */
export function splitPage(
    manifest: Manifest,
    key: string,
    sharedEntry?: string,
): Split {
    const shellKeys = staticKeys(manifest, key);
    const shared = new Set(
        sharedEntry === undefined ? [] : staticKeys(manifest, sharedEntry),
    );
    const shell = new Set(jsFiles(manifest, shellKeys));
    const lazy = new Set<string>();

    for (const shellKey of shellKeys.filter((k) => !shared.has(k))) {
        for (const dynamic of manifest[shellKey]!.dynamicImports ?? []) {
            for (const file of chunkFiles(manifest, dynamic)) {
                if (!shell.has(file)) {
                    lazy.add(file);
                }
            }
        }
    }

    return { shell: [...shell], lazy: [...lazy] };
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

export type Poster = { file: string; bytes: number };

/** Poster image files (poster*.svg, .png, …) in the room assets folder. */
export function posterFiles(dir: string): Poster[] {
    if (!existsSync(dir)) {
        return [];
    }

    return readdirSync(dir)
        .filter(
            (file) =>
                file.startsWith('poster') &&
                POSTER_EXTENSIONS.has(extname(file).toLowerCase()),
        )
        .sort()
        .map((file) => ({ file, bytes: statSync(join(dir, file)).size }));
}

const kb = (n: number) => `${(n / 1024).toFixed(1)} KB`;

/** Warnings against the #1299 budget. Never a failure until 0.1.0. */
export function budgetWarnings(shell: Sizes, lazy: Sizes): string[] {
    const warnings: string[] = [];

    if (shell.gzipBytes > BUDGETS.shellGzipBytes) {
        warnings.push(
            `Shell is ${kb(shell.gzipBytes)} gzipped, over the ${kb(BUDGETS.shellGzipBytes)} budget (#1299).`,
        );
    }
    if (lazy.gzipBytes > BUDGETS.lazyGzipBytes) {
        warnings.push(
            `Lazy 3D chunk is ${kb(lazy.gzipBytes)} gzipped, over the ${kb(BUDGETS.lazyGzipBytes)} budget (#1299).`,
        );
    }
    if (lazy.files === 0) {
        warnings.push(
            'No lazy 3D chunk found: the room page loads everything up front.',
        );
    }

    return warnings;
}

const line = (name: string, sizes: Sizes) =>
    `${name}: ${kb(sizes.bytes)} minified, ${kb(sizes.gzipBytes)} gzipped (${sizes.files} files).`;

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
    const split = splitPage(manifest, ROOM_PAGE, APP_ENTRY);
    const shell = measure(buildDir, split.shell);
    const lazy = measure(buildDir, split.lazy);
    const combined = measure(buildDir, [...split.shell, ...split.lazy]);
    const appFiles = chunkFiles(manifest, APP_ENTRY);
    const ownShell = measure(
        buildDir,
        split.shell.filter((file) => !appFiles.includes(file)),
    );

    console.log(line('Room page shell', shell));
    console.log(
        line('  of which the page itself (not the app entry)', ownShell),
    );
    console.log(
        line('Lazy 3D chunk (and Echo, also loaded after paint)', lazy),
    );
    console.log(
        line('Combined (was 1,544 KB / 434 KB in one piece)', combined),
    );

    const posters = posterFiles(join(process.cwd(), POSTER_DIR));
    if (posters.length === 0) {
        console.log(`Posters: none found in ${POSTER_DIR}.`);
    } else {
        console.log(`Posters (${POSTER_DIR}):`);
        for (const poster of posters) {
            console.log(`  ${poster.file}: ${kb(poster.bytes)}`);
        }
    }

    console.log(
        `Budget (#1299, gzipped): shell ${kb(BUDGETS.shellGzipBytes)}, lazy 3D chunk ${kb(BUDGETS.lazyGzipBytes)}.`,
    );
    for (const warning of budgetWarnings(shell, lazy)) {
        console.warn(`Warning: ${warning}`);
    }
    console.log('Report-only until 0.1.0: over budget never fails.');

    return 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
    process.exitCode = main();
}
