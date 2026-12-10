import {
    InstancedMesh,
    Matrix4,
    MeshStandardMaterial,
    SphereGeometry,
} from 'three';
import { MARKER_POSITIONS, MARKERS } from './presence-markers';

// The presence markers as three.js: one InstancedMesh (one draw call) with a
// slot for every fixed place, of which `count` are drawn. Part of the lazy
// 3D chunk: only rooms/default.tsx imports it.

/** Decorative: never hit by raycasts, so it takes no pointer events. */
function noRaycast(): void {}

/**
 * The markers' mesh, every slot placed at its fixed position, none shown
 * yet. Its geometry and material are its own: dispose of them with it.
 */
export function buildMarkerMesh(): InstancedMesh<
    SphereGeometry,
    MeshStandardMaterial
> {
    const geometry = new SphereGeometry(
        MARKERS.radius,
        MARKERS.widthSegments,
        MARKERS.heightSegments,
    );
    const material = new MeshStandardMaterial({ metalness: 0 });
    const mesh = new InstancedMesh(geometry, material, MARKERS.cap);
    mesh.name = 'Presence markers';
    mesh.raycast = noRaycast;

    const matrix = new Matrix4();
    MARKER_POSITIONS.forEach(([x, y, z], i) => {
        mesh.setMatrixAt(i, matrix.makeTranslation(x, y, z));
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();

    showMarkers(mesh, 0);

    return mesh;
}

/** Draws the first `count` markers (0 to the cap) and hides the rest. */
export function showMarkers(mesh: InstancedMesh, count: number): void {
    const shown = Math.max(0, Math.min(MARKERS.cap, Math.floor(count)));
    mesh.count = shown;
    mesh.visible = shown > 0;
}
