import type { Member } from '@forehall/presence';
import { Matrix4, Raycaster, Scene, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { buildMarkerMesh, showMarkers } from './marker-mesh';
import {
    MARKER_POSITIONS,
    markerCount,
    MARKERS,
    markerTriangles,
} from './presence-markers';
import { DEFAULT_ARCH, DEFAULT_PLINTH } from './studio-geometry';

function members(count: number): Member[] {
    return Array.from({ length: count }, (_, i) => ({
        id: String(i),
        label: `Visitor ${i + 1}`,
    }));
}

describe('MARKER_POSITIONS', () => {
    it('has a fixed place for each of the 8 markers', () => {
        expect(MARKERS.cap).toBe(8);
        expect(MARKER_POSITIONS).toHaveLength(8);
        expect(new Set(MARKER_POSITIONS.map((p) => p.join())).size).toBe(8);
    });

    it('is the same list every time', async () => {
        const again = await import('./presence-markers');

        expect(again.MARKER_POSITIONS).toEqual(MARKER_POSITIONS);
    });

    it('sits in a shallow arc behind the plinth, in front of the arch', () => {
        for (const [x, y, z] of MARKER_POSITIONS) {
            expect(y).toBeCloseTo(1.2);
            expect(Math.hypot(x, z)).toBeCloseTo(MARKERS.arcRadius);
            // Behind the plinth, clear of it.
            expect(z).toBeLessThan(-(DEFAULT_PLINTH.radius + MARKERS.radius));
            // In front of the arch's front face.
            expect(z - MARKERS.radius).toBeGreaterThan(
                DEFAULT_ARCH.z + DEFAULT_ARCH.depth / 2,
            );
        }
    });

    it('fills from the middle of the arc outwards', () => {
        const [first, second] = MARKER_POSITIONS;

        expect(first![0]).toBeCloseTo(-second![0]);
        const xs = MARKER_POSITIONS.map(([x]) => Math.abs(x));
        expect(xs).toEqual([...xs].sort((a, b) => a - b));
    });
});

describe('markerCount', () => {
    it('is one per other visitor', () => {
        expect(markerCount('online', members(2))).toBe(1);
        expect(markerCount('online', members(5))).toBe(4);
        expect(markerCount('online', members(9))).toBe(8);
    });

    it('stops at 8', () => {
        expect(markerCount('online', members(10))).toBe(8);
        expect(markerCount('online', members(50))).toBe(8);
    });

    it('is 0 when the visitor is alone', () => {
        expect(markerCount('online', members(1))).toBe(0);
        expect(markerCount('online', [])).toBe(0);
    });

    it('is 0 unless presence is online', () => {
        expect(markerCount('offline', members(4))).toBe(0);
        expect(markerCount('connecting', members(4))).toBe(0);
    });
});

describe('buildMarkerMesh', () => {
    it('is one instanced sphere, about 3,000 triangles at the cap', () => {
        const mesh = buildMarkerMesh();
        const { parameters } = mesh.geometry;

        expect(mesh.isInstancedMesh).toBe(true);
        expect(mesh.instanceMatrix.count).toBe(8);
        expect(parameters.radius).toBe(0.06);
        expect(parameters.widthSegments).toBe(16);
        expect(parameters.heightSegments).toBe(12);
        expect(mesh.geometry.getIndex()!.count / 3).toBe(markerTriangles());
        expect(markerTriangles() * MARKERS.cap).toBeLessThanOrEqual(3000);
    });

    it('puts each slot at its fixed position', () => {
        const mesh = buildMarkerMesh();
        const position = new Vector3();

        MARKER_POSITIONS.forEach((expected, i) => {
            const matrix = new Matrix4();
            mesh.getMatrixAt(i, matrix);
            position.setFromMatrixPosition(matrix);
            expect(position.toArray()).toEqual(
                expected.map((n) => expect.closeTo(n)),
            );
        });
    });

    it('starts hidden and shows the count asked for, up to 8', () => {
        const mesh = buildMarkerMesh();

        expect(mesh.count).toBe(0);
        expect(mesh.visible).toBe(false);

        showMarkers(mesh, 3);
        expect(mesh.count).toBe(3);
        expect(mesh.visible).toBe(true);

        showMarkers(mesh, 12);
        expect(mesh.count).toBe(8);

        showMarkers(mesh, 0);
        expect(mesh.count).toBe(0);
        expect(mesh.visible).toBe(false);
    });

    it('is never hit by a raycast', () => {
        const mesh = buildMarkerMesh();
        showMarkers(mesh, 8);
        const scene = new Scene().add(mesh);
        scene.updateMatrixWorld();
        const [x, y, z] = MARKER_POSITIONS[0]!;
        // Straight at the first marker, from the default camera's side.
        const origin = new Vector3(x, y, 5);
        const ray = new Raycaster(
            origin,
            new Vector3(x, y, z).sub(origin).normalize(),
        );

        expect(ray.intersectObject(scene, true)).toEqual([]);
    });
});
