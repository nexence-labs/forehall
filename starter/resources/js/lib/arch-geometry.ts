import { ExtrudeGeometry, Shape, Vector2 } from 'three';
import {
    ARCH_BEVEL,
    ARCH_CURVE_SEGMENTS,
    archOutline,
    DEFAULT_ARCH,
    type ArchSize,
} from './studio-geometry';

// The arch as three.js geometry: its outline (lib/studio-geometry.ts)
// extruded front to back with a small bevel. Part of the lazy 3D chunk:
// only rooms/default.tsx imports it.

/**
 * The arch, centred on X, standing on the floor (Y 0) and centred on
 * `size.z`. The bevel sits inside the outline and inside the depth, so the
 * arch measures exactly `size.width` by `size.height` by `size.depth`.
 */
export function buildArchGeometry(
    size: ArchSize = DEFAULT_ARCH,
): ExtrudeGeometry {
    const shape = new Shape(
        archOutline(size).map(([x, y]) => new Vector2(x, y)),
    );
    const depth = size.depth - 2 * ARCH_BEVEL.size;
    const geometry = new ExtrudeGeometry(shape, {
        depth,
        curveSegments: ARCH_CURVE_SEGMENTS,
        bevelEnabled: true,
        bevelSize: ARCH_BEVEL.size,
        bevelThickness: ARCH_BEVEL.size,
        bevelOffset: -ARCH_BEVEL.size,
        bevelSegments: ARCH_BEVEL.segments,
    });
    geometry.translate(0, 0, size.z - depth / 2);

    return geometry;
}
