import { estimateTextureBytes } from './stats.js';

// Estimated GPU memory of the textures a scene uses, for the dev overlay.
// three.js's renderer.info counts textures but not their size, and CI's size
// check only sees texture files, not textures made at runtime (canvas
// textures, PMREM environment maps). Typed by shape, not by three's classes,
// so it runs in tests without WebGL.

type Dimensions = { width?: number; height?: number; depth?: number };

/** The parts of a three.js Texture this reads. */
export type TextureLike = {
    isTexture: true;
    uuid: string;
    image?: unknown;
    isCubeTexture?: boolean;
    isCompressedTexture?: boolean;
    generateMipmaps?: boolean;
    mipmaps?: ArrayLike<unknown>;
    /** three's texture type constant: 1015 float, 1016 half float. */
    type?: number;
};

/** The parts of a three.js Object3D (or Scene) this reads. */
export type ObjectLike = {
    traverse(callback: (object: ObjectLike) => void): void;
    material?: unknown;
    background?: unknown;
    environment?: unknown;
};

const FLOAT_TYPE = 1015;
const HALF_FLOAT_TYPE = 1016;

function isTexture(value: unknown): value is TextureLike {
    return (
        typeof value === 'object' &&
        value !== null &&
        (value as { isTexture?: unknown }).isTexture === true
    );
}

function dimensionsOf(image: unknown): Dimensions {
    if (typeof image !== 'object' || image === null) {
        return {};
    }

    // Images, bitmaps, canvases and videos report their pixel size under
    // these names; data and render-target textures use width and height.
    const source = image as Dimensions & {
        naturalWidth?: number;
        naturalHeight?: number;
        videoWidth?: number;
        videoHeight?: number;
    };

    return {
        width: source.naturalWidth || source.videoWidth || source.width,
        height: source.naturalHeight || source.videoHeight || source.height,
        depth: source.depth,
    };
}

/** Estimated GPU bytes for one texture; 0 when its size isn't known yet. */
export function textureBytesOf(texture: TextureLike): number {
    const faces = texture.isCubeTexture ? 6 : 1;
    const image =
        texture.isCubeTexture && Array.isArray(texture.image)
            ? (texture.image as unknown[])[0]
            : texture.image;
    const { width, height, depth } = dimensionsOf(image);

    if (!width || !height) {
        return 0;
    }

    const bytesPerTexel =
        texture.type === FLOAT_TYPE
            ? 16
            : texture.type === HALF_FLOAT_TYPE
              ? 8
              : texture.isCompressedTexture
                ? 1 // Block formats run 0.5–1 byte a texel.
                : 4;

    return estimateTextureBytes({
        width,
        height,
        depth: depth || 1,
        faces,
        mipmaps:
            texture.generateMipmaps === true ||
            (texture.mipmaps?.length ?? 0) > 1,
        bytesPerTexel,
    });
}

/**
 * Every texture the scene uses, once each: material maps, the background and
 * the environment map.
 */
export function collectTextures(scene: ObjectLike): TextureLike[] {
    const found = new Map<string, TextureLike>();
    const add = (value: unknown) => {
        if (isTexture(value)) {
            found.set(value.uuid, value);
        }
    };

    add(scene.background);
    add(scene.environment);

    scene.traverse((object) => {
        const materials = Array.isArray(object.material)
            ? (object.material as unknown[])
            : [object.material];

        for (const material of materials) {
            if (typeof material !== 'object' || material === null) {
                continue;
            }
            for (const value of Object.values(material)) {
                add(value);
            }
        }
    });

    return [...found.values()];
}

/** Estimated GPU bytes for every texture the scene uses. */
export function sceneTextureBytes(scene: ObjectLike): number {
    return collectTextures(scene).reduce(
        (total, texture) => total + textureBytesOf(texture),
        0,
    );
}
