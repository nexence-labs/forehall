import {
    CubeTexture,
    DataTexture,
    HalfFloatType,
    Mesh,
    MeshStandardMaterial,
    Scene,
    Texture,
} from 'three';
import { describe, expect, it } from 'vitest';
import { estimateTextureBytes } from './stats.js';
import {
    collectTextures,
    sceneTextureBytes,
    textureBytesOf,
    type ObjectLike,
    type TextureLike,
} from './textures.js';

const asTexture = (texture: Texture) => texture as unknown as TextureLike;
const asObject = (scene: Scene) => scene as unknown as ObjectLike;

describe('textureBytesOf', () => {
    it('estimates an image texture with mipmaps', () => {
        const texture = new Texture({ width: 512, height: 256 });

        expect(textureBytesOf(asTexture(texture))).toBe(
            estimateTextureBytes({ width: 512, height: 256 }),
        );
    });

    it('counts six faces for a cube map and 8 bytes for half float', () => {
        const face = { width: 64, height: 64 };
        const cube = new CubeTexture([face, face, face, face, face, face]);
        cube.type = HalfFloatType;
        cube.generateMipmaps = false;

        expect(textureBytesOf(asTexture(cube))).toBe(64 * 64 * 6 * 8);
    });

    it('counts 0 while the image has not loaded', () => {
        expect(textureBytesOf(asTexture(new Texture()))).toBe(0);
    });
});

describe('sceneTextureBytes', () => {
    it('adds material maps, background and environment once each', () => {
        const map = new DataTexture(new Uint8Array(16 * 16 * 4), 16, 16);
        map.generateMipmaps = false;
        const scene = new Scene();
        scene.add(new Mesh(undefined, new MeshStandardMaterial({ map })));
        // The same texture on a second mesh is counted once.
        scene.add(
            new Mesh(undefined, [
                new MeshStandardMaterial({ map, emissiveMap: map }),
            ]),
        );
        const background = new DataTexture(new Uint8Array(4 * 4 * 4), 4, 4);
        background.generateMipmaps = false;
        scene.background = background;

        expect(collectTextures(asObject(scene))).toHaveLength(2);
        expect(sceneTextureBytes(asObject(scene))).toBe(
            16 * 16 * 4 + 4 * 4 * 4,
        );
    });

    it('is 0 for a scene without textures', () => {
        const scene = new Scene();
        scene.add(new Mesh(undefined, new MeshStandardMaterial()));

        expect(sceneTextureBytes(asObject(scene))).toBe(0);
    });
});
