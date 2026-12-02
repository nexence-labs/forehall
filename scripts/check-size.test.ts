import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
    BUDGETS,
    formatBytes,
    isTexturePath,
    measure,
    overBudget,
    readDimensions,
    textureBytes,
} from './check-size.ts';

function png(width: number, height: number): Uint8Array {
    const bytes = new Uint8Array(33);
    const view = new DataView(bytes.buffer);
    bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
    view.setUint32(8, 13);
    bytes.set([0x49, 0x48, 0x44, 0x52], 12); // IHDR
    view.setUint32(16, width);
    view.setUint32(20, height);
    return bytes;
}

function jpeg(width: number, height: number): Uint8Array {
    // SOI, an APP0 segment to skip, then SOF0.
    const bytes = new Uint8Array(2 + 18 + 19);
    const view = new DataView(bytes.buffer);
    bytes.set([0xff, 0xd8], 0);
    bytes.set([0xff, 0xe0], 2);
    view.setUint16(4, 16);
    bytes.set([0xff, 0xc0], 20);
    view.setUint16(22, 17);
    bytes[24] = 8;
    view.setUint16(25, height);
    view.setUint16(27, width);
    return bytes;
}

function webp(chunk: 'VP8 ' | 'VP8L' | 'VP8X', w: number, h: number) {
    const bytes = new Uint8Array(40);
    const view = new DataView(bytes.buffer);
    const ascii = (at: number, text: string) =>
        bytes.set(
            [...text].map((c) => c.charCodeAt(0)),
            at,
        );
    ascii(0, 'RIFF');
    ascii(8, 'WEBP');
    ascii(12, chunk);
    if (chunk === 'VP8 ') {
        view.setUint16(26, w, true);
        view.setUint16(28, h, true);
    } else if (chunk === 'VP8L') {
        bytes[20] = 0x2f;
        const bits = (w - 1) | ((h - 1) << 14);
        view.setUint32(21, bits, true);
    } else {
        const u24 = (at: number, value: number) =>
            bytes.set([value & 0xff, (value >> 8) & 0xff, value >> 16], at);
        u24(24, w - 1);
        u24(27, h - 1);
    }
    return bytes;
}

type Ktx2Layout = {
    vkFormat?: number;
    depth?: number;
    layers?: number;
    faces?: number;
};

const VK_FORMAT_BC7_UNORM = 145;
const VK_FORMAT_R8G8B8A8_UNORM = 37;

function ktx2(
    width: number,
    height: number,
    { vkFormat = 0, depth = 0, layers = 0, faces = 1 }: Ktx2Layout = {},
): Uint8Array {
    const bytes = new Uint8Array(80);
    const view = new DataView(bytes.buffer);
    bytes.set(
        [
            0xab, 0x4b, 0x54, 0x58, 0x20, 0x32, 0x30, 0xbb, 0x0d, 0x0a, 0x1a,
            0x0a,
        ],
        0,
    );
    view.setUint32(12, vkFormat, true);
    view.setUint32(20, width, true);
    view.setUint32(24, height, true);
    view.setUint32(28, depth, true);
    view.setUint32(32, layers, true);
    view.setUint32(36, faces, true);
    return bytes;
}

describe('readDimensions', () => {
    it('reads PNG', () => {
        expect(readDimensions(png(640, 480))).toEqual({
            kind: 'png',
            width: 640,
            height: 480,
        });
    });

    it('reads JPEG past earlier segments', () => {
        expect(readDimensions(jpeg(1024, 768))).toEqual({
            kind: 'jpeg',
            width: 1024,
            height: 768,
        });
    });

    it('reads every WebP flavour', () => {
        expect(readDimensions(webp('VP8 ', 300, 200))).toMatchObject({
            width: 300,
            height: 200,
        });
        expect(readDimensions(webp('VP8L', 300, 200))).toMatchObject({
            width: 300,
            height: 200,
        });
        expect(readDimensions(webp('VP8X', 5000, 4000))).toMatchObject({
            width: 5000,
            height: 4000,
        });
    });

    it('reads KTX2', () => {
        expect(readDimensions(ktx2(2048, 1024))).toEqual({
            kind: 'ktx2',
            width: 2048,
            height: 1024,
            slices: 1,
            bytesPerPixel: 1,
        });
    });

    it('counts every KTX2 face, layer and depth slice', () => {
        expect(readDimensions(ktx2(512, 512, { faces: 6 }))).toMatchObject({
            slices: 6,
        });
        expect(
            readDimensions(ktx2(512, 512, { layers: 4, faces: 6 })),
        ).toMatchObject({ slices: 24 });
        expect(readDimensions(ktx2(64, 64, { depth: 64 }))).toMatchObject({
            slices: 64,
        });
    });

    it('counts uncompressed KTX2 formats at the worst case', () => {
        expect(
            readDimensions(
                ktx2(256, 256, { vkFormat: VK_FORMAT_R8G8B8A8_UNORM }),
            ),
        ).toMatchObject({ bytesPerPixel: 16 });
        expect(
            readDimensions(ktx2(256, 256, { vkFormat: VK_FORMAT_BC7_UNORM })),
        ).toMatchObject({ bytesPerPixel: 1 });
    });

    it('returns null for formats it does not know', () => {
        expect(readDimensions(new TextEncoder().encode('GIF89a......'))).toBe(
            null,
        );
        expect(readDimensions(new Uint8Array([0xff, 0xd8, 0x00, 0x00]))).toBe(
            null,
        );
    });
});

describe('textureBytes', () => {
    it('counts 4 bytes a pixel plus mipmaps for decoded images', () => {
        expect(textureBytes({ kind: 'png', width: 1024, height: 1024 })).toBe(
            Math.ceil(1024 * 1024 * 4 * (4 / 3)),
        );
    });

    it('counts 1 byte a pixel for block-compressed KTX2', () => {
        expect(
            textureBytes({
                kind: 'ktx2',
                width: 1024,
                height: 1024,
                bytesPerPixel: 1,
            }),
        ).toBe(Math.ceil(1024 * 1024 * (4 / 3)));
    });

    it('counts a 4096² BC7 cubemap as six faces (128 MiB)', () => {
        const cubemap = readDimensions(
            ktx2(4096, 4096, { vkFormat: VK_FORMAT_BC7_UNORM, faces: 6 }),
        )!;
        expect(textureBytes(cubemap)).toBe(128 * 1024 * 1024);
    });
});

describe('isTexturePath', () => {
    it('matches image extensions in any case', () => {
        expect(isTexturePath('a/b/Wood.JPG')).toBe(true);
        expect(isTexturePath('a/b/env.hdr')).toBe(true);
        expect(isTexturePath('a/b/index.js')).toBe(false);
    });
});

describe('formatBytes', () => {
    it('picks a readable unit', () => {
        expect(formatBytes(512)).toBe('512 B');
        expect(formatBytes(2048)).toBe('2.0 KB');
        expect(formatBytes(BUDGETS.assetBytes)).toBe('1.50 MB');
    });
});

describe('measure and overBudget', () => {
    let root: string;

    afterEach(() => rmSync(root, { recursive: true, force: true }));

    function workspace(files: Record<string, Uint8Array | string>): string {
        root = mkdtempSync(join(tmpdir(), 'forehall-size-'));
        for (const [path, content] of Object.entries(files)) {
            const full = join(root, path);
            mkdirSync(join(full, '..'), { recursive: true });
            writeFileSync(full, content);
        }
        return root;
    }

    it('passes a small build', () => {
        const report = measure(
            workspace({
                'packages/space/dist/index.js': 'export {};',
                'packages/space/node_modules/big.js': 'x'.repeat(2_000_000),
            }),
        );
        expect(report.files).toBe(1);
        expect(overBudget(report)).toEqual([]);
    });

    it('fails when there is no build', () => {
        const report = measure(
            workspace({ 'packages/space/src/index.ts': 'export {};' }),
        );
        expect(overBudget(report)).toEqual([
            'No packages/*/dist found. Run `pnpm build` first.',
        ]);
    });

    it('fails when assets are over budget', () => {
        const report = measure(
            workspace({
                'packages/space/dist/index.js': 'x'.repeat(
                    BUDGETS.assetBytes + 1,
                ),
            }),
        );
        expect(overBudget(report)).toHaveLength(1);
        expect(overBudget(report)[0]).toMatch(/^Assets are/);
    });

    it('fails when textures are over budget even if the files are small', () => {
        const report = measure(
            workspace({
                'packages/space/dist/index.js': 'export {};',
                'packages/space/examples/cube/a.png': png(4096, 4096),
                'packages/space/assets/b.jpg': jpeg(2048, 2048),
            }),
        );
        expect(report.textures).toHaveLength(2);
        expect(overBudget(report)).toHaveLength(1);
        expect(overBudget(report)[0]).toMatch(/^Textures need about/);
    });

    it("counts the starter's room assets", () => {
        const report = measure(
            workspace({
                'packages/space/dist/index.js': 'export {};',
                'starter/public/rooms/default/floor.png': png(512, 512),
                'starter/public/build/app.js': 'x'.repeat(2_000_000),
            }),
        );
        expect(report.files).toBe(2);
        expect(report.textures.map((t) => t.path)).toEqual([
            join('starter', 'public', 'rooms', 'default', 'floor.png'),
        ]);
        expect(overBudget(report)).toEqual([]);
    });

    it('fails when a room asset is over budget', () => {
        const report = measure(
            workspace({
                'packages/space/dist/index.js': 'export {};',
                'starter/public/rooms/default/model.glb': 'x'.repeat(
                    BUDGETS.assetBytes + 1,
                ),
            }),
        );
        expect(overBudget(report)).toHaveLength(1);
        expect(overBudget(report)[0]).toMatch(/^Assets are/);
    });

    it('fails closed on images it cannot measure', () => {
        const report = measure(
            workspace({
                'packages/space/dist/index.js': 'export {};',
                'packages/space/assets/sky.exr': 'not really an exr',
            }),
        );
        expect(overBudget(report)[0]).toMatch(/sky\.exr: can't read/);
    });
});
