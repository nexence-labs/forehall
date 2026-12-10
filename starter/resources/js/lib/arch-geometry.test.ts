import { describe, expect, it } from 'vitest';
import { buildArchGeometry } from './arch-geometry';
import {
    ARCH_TRIANGLE_BUDGET,
    archOutline,
    archTriangles,
    DEFAULT_ARCH,
} from './studio-geometry';

function triangles(geometry: ReturnType<typeof buildArchGeometry>): number {
    const index = geometry.getIndex();

    return (index ? index.count : geometry.getAttribute('position').count) / 3;
}

describe('archOutline', () => {
    it('is 2.6 m wide outside, 2.0 m inside, 3.1 m to the crown', () => {
        const outline = archOutline();
        const xs = outline.map(([x]) => x);
        const ys = outline.map(([, y]) => y);

        expect(Math.min(...xs)).toBeCloseTo(-1.3);
        expect(Math.max(...xs)).toBeCloseTo(1.3);
        expect(Math.min(...ys)).toBe(0);
        expect(Math.max(...ys)).toBeCloseTo(3.1);
        // The inner feet, either side of the opening.
        expect(outline).toContainEqual([1, 0]);
        expect(outline).toContainEqual([-1, 0]);
    });

    it('has straight legs up to 1.8 m, where the half-circles start', () => {
        const outline = archOutline();

        expect(outline[1]![0]).toBeCloseTo(-1.3);
        expect(outline[1]![1]).toBeCloseTo(1.8);
    });

    it('leaves a 0.3 m band over the opening', () => {
        const inner = archOutline().filter(
            ([x, y]) => Math.abs(x) < 1e-9 && y > 0,
        );
        const crowns = inner.map(([, y]) => y).sort();

        expect(crowns[0]).toBeCloseTo(2.8);
        expect(crowns[1]).toBeCloseTo(3.1);
    });

    it('refuses an arch whose legs would meet or go below the floor', () => {
        expect(() =>
            archOutline({ ...DEFAULT_ARCH, thickness: 1.3 }),
        ).toThrow();
        expect(() => archOutline({ ...DEFAULT_ARCH, height: 1.2 })).toThrow();
    });
});

describe('buildArchGeometry', () => {
    it('measures exactly the configured size, centred on its z', () => {
        const geometry = buildArchGeometry();
        geometry.computeBoundingBox();
        const box = geometry.boundingBox!;

        expect(box.min.x).toBeCloseTo(-1.3, 5);
        expect(box.max.x).toBeCloseTo(1.3, 5);
        expect(box.min.y).toBeCloseTo(0, 5);
        expect(box.max.y).toBeCloseTo(3.1, 5);
        expect(box.max.z - box.min.z).toBeCloseTo(0.25, 5);
        expect((box.max.z + box.min.z) / 2).toBeCloseTo(-1.8, 5);
        geometry.dispose();
    });

    it('stays within the triangle budget, as archTriangles counts it', () => {
        const geometry = buildArchGeometry();

        expect(triangles(geometry)).toBe(archTriangles());
        expect(triangles(geometry)).toBeLessThanOrEqual(ARCH_TRIANGLE_BUDGET);
        geometry.dispose();
    });
});
