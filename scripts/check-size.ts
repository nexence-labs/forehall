// Asset and texture budget check (`pnpm size`), run in CI after the build.
//
// Budget gates from the Forehall v0.1 plan:
// - Assets: everything an app downloads from Forehall packages (built code,
//   bundled assets, example assets) plus the starter's room assets totals at
//   most 1.5 MB on disk. The starter's own compiled JS bundle is not counted:
//   the gate is about what Forehall ships and what a room loads.
// - Textures: images decoded on the GPU total at most 32 MB of estimated
//   texture memory. That is not file size: a 300 KB JPEG of 2048×2048 pixels
//   takes about 22 MB once uploaded with mipmaps. The estimate reads each
//   image's dimensions from its header.
//
// It fails closed: an image format it can't measure fails the check rather
// than being skipped, and a missing build (no dist/) fails too.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';

export const BUDGETS = {
    assetBytes: 1.5 * 1024 * 1024,
    textureBytes: 32 * 1024 * 1024,
} as const;

// Folders inside each package that ship to, or are loaded by, an app.
const SCANNED_FOLDERS = ['dist', 'assets', 'examples'];

// Models, textures and images a starter room loads at runtime.
export const ROOM_ASSET_FOLDERS = ['starter/public/rooms'];

const TEXTURE_EXTENSIONS = new Set([
    '.png',
    '.jpg',
    '.jpeg',
    '.webp',
    '.ktx2',
    '.avif',
    '.gif',
    '.hdr',
    '.exr',
    '.basis',
]);

// Mipmaps add a third on top of the base level.
const MIPMAP_FACTOR = 4 / 3;

// `slices` is how many 2D images the file holds (depth × layers × faces for a
// KTX2 volume, array or cubemap); 1 when absent. `bytesPerPixel` overrides the
// default for the kind.
export type Dimensions = {
    width: number;
    height: number;
    slices?: number;
    bytesPerPixel?: number;
};
export type ImageKind = 'png' | 'jpeg' | 'webp' | 'ktx2';

export function readDimensions(
    bytes: Uint8Array,
): (Dimensions & { kind: ImageKind }) | null {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
    const ascii = (start: number, length: number) =>
        String.fromCharCode(...bytes.subarray(start, start + length));

    // PNG: 8-byte signature, then the IHDR chunk with width and height.
    if (bytes.length >= 24 && view.getUint32(0) === 0x89504e47) {
        return {
            kind: 'png',
            width: view.getUint32(16),
            height: view.getUint32(20),
        };
    }

    // JPEG: walk the markers to the first start-of-frame.
    if (bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
        let i = 2;
        while (i + 9 < bytes.length) {
            if (bytes[i] !== 0xff) return null;
            const marker = bytes[i + 1]!;
            if (marker === 0xff) {
                i += 1; // Fill byte.
                continue;
            }
            const isFrame =
                marker >= 0xc0 &&
                marker <= 0xcf &&
                marker !== 0xc4 &&
                marker !== 0xc8 &&
                marker !== 0xcc;
            if (isFrame) {
                return {
                    kind: 'jpeg',
                    height: view.getUint16(i + 5),
                    width: view.getUint16(i + 7),
                };
            }
            const standalone =
                marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8);
            i += standalone ? 2 : 2 + view.getUint16(i + 2);
        }
        return null;
    }

    // WebP: a RIFF container with a VP8, VP8L or VP8X first chunk.
    if (
        bytes.length >= 30 &&
        ascii(0, 4) === 'RIFF' &&
        ascii(8, 4) === 'WEBP'
    ) {
        const chunk = ascii(12, 4);
        if (chunk === 'VP8 ') {
            return {
                kind: 'webp',
                width: view.getUint16(26, true) & 0x3fff,
                height: view.getUint16(28, true) & 0x3fff,
            };
        }
        if (chunk === 'VP8L') {
            const b0 = bytes[21]!;
            const b1 = bytes[22]!;
            const b2 = bytes[23]!;
            const b3 = bytes[24]!;
            return {
                kind: 'webp',
                width: 1 + (((b1 & 0x3f) << 8) | b0),
                height:
                    1 + (((b3 & 0x0f) << 10) | (b2 << 2) | ((b1 & 0xc0) >> 6)),
            };
        }
        if (chunk === 'VP8X') {
            const u24 = (at: number) =>
                bytes[at]! | (bytes[at + 1]! << 8) | (bytes[at + 2]! << 16);
            return { kind: 'webp', width: 1 + u24(24), height: 1 + u24(27) };
        }
        return null;
    }

    // KTX2: 12-byte identifier, then vkFormat, typeSize, pixelWidth,
    // pixelHeight, pixelDepth, layerCount, faceCount and levelCount. Height,
    // depth and layer count are 0 when unused.
    if (bytes.length >= 44 && ascii(1, 6) === 'KTX 20') {
        const vkFormat = view.getUint32(12, true);
        const depth = Math.max(1, view.getUint32(28, true));
        const layers = Math.max(1, view.getUint32(32, true));
        const faces = Math.max(1, view.getUint32(36, true));
        return {
            kind: 'ktx2',
            width: view.getUint32(20, true),
            height: Math.max(1, view.getUint32(24, true)),
            slices: depth * layers * faces,
            bytesPerPixel: isBlockCompressed(vkFormat) ? 1 : 16,
        };
    }

    return null;
}

// KTX2 formats that stay block-compressed on the GPU, at 1 byte a pixel or
// less: Basis Universal (vkFormat 0, transcoded to BC7, ASTC or ETC2 on
// load), BC1–7, ETC2/EAC and ASTC (131–184), and the extension formats such
// as PVRTC and ASTC HDR (1000054000 and up).
function isBlockCompressed(vkFormat: number): boolean {
    return (
        vkFormat === 0 ||
        (vkFormat >= 131 && vkFormat <= 184) ||
        vkFormat >= 1000054000
    );
}

// Estimated GPU memory for one texture file, mipmaps included. PNG, JPEG and
// WebP decode to 4 bytes a pixel. Block-compressed KTX2 counts 1 byte a pixel
// (BC7, ASTC 4×4 and ETC2 RGBA; the smaller formats count high). Any other
// KTX2 format counts the worst case, 16 bytes a pixel (RGBA32F), so an
// unexpected layout can't slip under the gate. Every face, layer and depth
// slice counts.
export function textureBytes(image: Dimensions & { kind: ImageKind }): number {
    const bytesPerPixel = image.bytesPerPixel ?? 4;
    const slices = image.slices ?? 1;
    return Math.ceil(
        image.width * image.height * slices * bytesPerPixel * MIPMAP_FACTOR,
    );
}

export function isTexturePath(path: string): boolean {
    return TEXTURE_EXTENSIONS.has(extname(path).toLowerCase());
}

function walk(dir: string, files: string[] = []): string[] {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
        if (entry.name === 'node_modules') continue;
        const path = join(dir, entry.name);
        if (entry.isDirectory()) walk(path, files);
        else if (entry.isFile()) files.push(path);
    }
    return files;
}

export type Report = {
    files: number;
    assetBytes: number;
    textureBytes: number;
    textures: { path: string; width: number; height: number; bytes: number }[];
    errors: string[];
};

export function measure(root: string): Report {
    const report: Report = {
        files: 0,
        assetBytes: 0,
        textureBytes: 0,
        textures: [],
        errors: [],
    };

    const packagesDir = join(root, 'packages');
    const packages = existsSync(packagesDir)
        ? readdirSync(packagesDir, { withFileTypes: true }).filter((entry) =>
              entry.isDirectory(),
          )
        : [];

    const folders: string[] = [];
    let sawDist = false;
    for (const pkg of packages) {
        for (const folder of SCANNED_FOLDERS) {
            const dir = join(packagesDir, pkg.name, folder);
            if (!existsSync(dir)) continue;
            if (folder === 'dist') sawDist = true;
            folders.push(dir);
        }
    }
    for (const folder of ROOM_ASSET_FOLDERS) {
        const dir = join(root, folder);
        if (existsSync(dir)) folders.push(dir);
    }

    for (const dir of folders) {
        for (const file of walk(dir)) {
            report.files += 1;
            report.assetBytes += statSync(file).size;
            if (!isTexturePath(file)) continue;
            const path = relative(root, file);
            const image = readDimensions(readFileSync(file));
            if (!image) {
                report.errors.push(
                    `${path}: can't read this image's size. Use PNG, JPEG, WebP or KTX2, or teach scripts/check-size.ts the format.`,
                );
                continue;
            }
            const bytes = textureBytes(image);
            report.textureBytes += bytes;
            report.textures.push({ path, ...image, bytes });
        }
    }

    if (!sawDist) {
        report.errors.push('No packages/*/dist found. Run `pnpm build` first.');
    }

    return report;
}

export function overBudget(report: Report): string[] {
    const problems = [...report.errors];
    if (report.assetBytes > BUDGETS.assetBytes) {
        problems.push(
            `Assets are ${formatBytes(report.assetBytes)}, over the ${formatBytes(BUDGETS.assetBytes)} budget.`,
        );
    }
    if (report.textureBytes > BUDGETS.textureBytes) {
        problems.push(
            `Textures need about ${formatBytes(report.textureBytes)} of GPU memory, over the ${formatBytes(BUDGETS.textureBytes)} budget.`,
        );
    }
    return problems;
}

export function formatBytes(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

function main(): void {
    const report = measure(process.cwd());
    console.log(
        `Assets:   ${formatBytes(report.assetBytes)} of ${formatBytes(BUDGETS.assetBytes)} (${report.files} files)`,
    );
    console.log(
        `Textures: ${formatBytes(report.textureBytes)} of ${formatBytes(BUDGETS.textureBytes)} estimated GPU memory (${report.textures.length} images)`,
    );
    for (const texture of report.textures) {
        console.log(
            `  ${texture.path}: ${texture.width}×${texture.height}, ~${formatBytes(texture.bytes)}`,
        );
    }

    const problems = overBudget(report);
    if (problems.length > 0) {
        for (const problem of problems) console.error(`✗ ${problem}`);
        process.exit(1);
    }
    console.log('✓ Within budget.');
}

if (
    process.argv[1] &&
    import.meta.url === pathToFileURL(process.argv[1]).href
) {
    main();
}
