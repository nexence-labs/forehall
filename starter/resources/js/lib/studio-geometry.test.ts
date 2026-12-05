import { describe, expect, it } from 'vitest';
import {
    blobAlpha,
    buildShell,
    clampToFloor,
    DEFAULT_PLINTH,
    DEFAULT_SHELL,
    DEFAULT_VESSEL,
    floorBounds,
    plinthProfile,
    plinthShade,
    shellAo,
    shellProfile,
    STUDIO_CAMERA,
    STUDIO_ORBIT,
    vesselProfile,
    type Rgb,
} from './studio-geometry';

const FLOOR: Rgb = [0.8, 0.7, 0.6];
const WALL: Rgb = [0.9, 0.9, 0.9];

type Vec = [number, number, number];

function vertex(positions: Float32Array, i: number): Vec {
    return [positions[i * 3]!, positions[i * 3 + 1]!, positions[i * 3 + 2]!];
}

function faceNormal(positions: Float32Array, indices: Uint16Array, face = 0) {
    const corner = (k: number) => vertex(positions, indices[face * 3 + k]!);
    const [a, b, c] = [corner(0), corner(1), corner(2)];
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [
        u[1]! * v[2]! - u[2]! * v[1]!,
        u[2]! * v[0]! - u[0]! * v[2]!,
        u[0]! * v[1]! - u[1]! * v[0]!,
    ];
    const length = Math.hypot(n[0]!, n[1]!, n[2]!);

    return n.map((x) => x / length);
}

describe('shellProfile', () => {
    const profile = shellProfile();
    const { front, back, height, coveRadius } = DEFAULT_SHELL;

    it('runs from the front of the floor to the top of the wall', () => {
        expect(profile[0]).toMatchObject({ y: 0, z: front, s: 0 });
        expect(profile.at(-1)).toMatchObject({ y: height, z: back });
    });

    it('curves floor into wall with a quarter circle: no corner', () => {
        const cove = profile.filter((p) => p.y > 0 && p.y <= coveRadius);

        expect(cove).toHaveLength(DEFAULT_SHELL.coveSegments);
        for (const point of cove) {
            const distance = Math.hypot(
                point.y - coveRadius,
                point.z - (back + coveRadius),
            );
            expect(distance).toBeCloseTo(coveRadius, 6);
        }
    });

    it('measures distance along the profile, always increasing', () => {
        for (let i = 1; i < profile.length; i++) {
            expect(profile[i]!.s).toBeGreaterThan(profile[i - 1]!.s);
        }
    });

    it('blends floor to wall colour over the lower half of the cove', () => {
        expect(profile[0]!.wall).toBe(0);
        expect(profile[DEFAULT_SHELL.floorSegments]!.wall).toBe(0);
        expect(profile.at(-1)!.wall).toBe(1);
    });
});

describe('buildShell', () => {
    const shell = buildShell(FLOOR, WALL);
    const rows = shellProfile().length;
    const columns = DEFAULT_SHELL.widthSegments + 1;

    it('stays within the triangle estimate (about 1,300)', () => {
        expect(shell.triangles).toBe(
            (rows - 1) * DEFAULT_SHELL.widthSegments * 2,
        );
        expect(shell.triangles).toBeLessThanOrEqual(1400);
    });

    it('is 12 m wide, 6.5 m deep and 4.5 m tall', () => {
        const xs: number[] = [];
        const ys: number[] = [];
        const zs: number[] = [];
        for (let i = 0; i < shell.positions.length; i += 3) {
            xs.push(shell.positions[i]!);
            ys.push(shell.positions[i + 1]!);
            zs.push(shell.positions[i + 2]!);
        }

        expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(12, 5);
        expect(Math.max(...zs) - Math.min(...zs)).toBeCloseTo(6.5, 5);
        expect(Math.min(...ys)).toBe(0);
        expect(Math.max(...ys)).toBeCloseTo(4.5, 5);
    });

    it('faces the floor up and the wall towards the camera', () => {
        const floor = faceNormal(shell.positions, shell.indices, 0);
        const wall = faceNormal(
            shell.positions,
            shell.indices,
            shell.triangles - 1,
        );

        expect(floor[1]).toBeCloseTo(1, 5);
        expect(wall[2]).toBeCloseTo(1, 5);
    });

    it('has one colour per vertex', () => {
        expect(shell.colors.length).toBe(shell.positions.length);
        expect(shell.positions.length).toBe(rows * columns * 3);
    });

    it('is darkest in the cove and the plain colours away from it', () => {
        const red = (row: number) => shell.colors[row * columns * 3]!;
        const reds = Array.from({ length: rows }, (_, row) => red(row));
        const darkest = reds.indexOf(Math.min(...reds));
        const coveRows = [
            DEFAULT_SHELL.floorSegments,
            DEFAULT_SHELL.floorSegments + DEFAULT_SHELL.coveSegments,
        ];

        expect(darkest).toBeGreaterThanOrEqual(coveRows[0]!);
        expect(darkest).toBeLessThanOrEqual(coveRows[1]!);
        // The front of the floor and the top of the wall are barely shaded.
        expect(red(0)).toBeCloseTo(FLOOR[0], 2);
        expect(red(rows - 1)).toBeCloseTo(WALL[0], 1);
    });

    it('shades less with a lower AO strength (the dark scheme)', () => {
        const dark = buildShell(FLOOR, WALL, 0.8);

        expect(Math.min(...dark.colors)).toBeGreaterThan(
            Math.min(...shell.colors),
        );
    });

    it('never lifts a colour above its token', () => {
        for (let i = 0; i < shell.colors.length; i += 3) {
            for (let k = 0; k < 3; k++) {
                expect(shell.colors[i + k]!).toBeLessThanOrEqual(
                    Math.max(FLOOR[k]!, WALL[k]!) + 1e-6,
                );
            }
        }
    });
});

describe('shellAo', () => {
    it('is darkest at the cove and fades to 1 away from it', () => {
        expect(shellAo(5, 5)).toBeCloseTo(1 - 0.22, 6);
        expect(shellAo(0, 5)).toBeCloseTo(1, 3);
        expect(shellAo(5, 5, 0)).toBe(1);
    });
});

describe('clampToFloor', () => {
    const bounds = floorBounds(DEFAULT_PLINTH.radius);

    it('brings an object saved at the old bounds back onto the floor', () => {
        // The old room allowed X and Z from -4.5 to 4.5; these sat behind
        // the new wall (Z -2.5) or past the floor's front edge.
        expect(clampToFloor([0, 0, -4], bounds)).toEqual([0, 0, bounds.minZ]);
        expect(clampToFloor([-4.5, 0, -4.5], bounds)).toEqual([
            -4.5,
            0,
            bounds.minZ,
        ]);
        expect(clampToFloor([4.5, 0, 4.5], bounds)).toEqual([
            4.5,
            0,
            bounds.maxZ,
        ]);
    });

    it('puts the plinth in front of the wall and off the cove', () => {
        const [x, , z] = clampToFloor([0, 0, -4.5], bounds);

        expect(x).toBe(0);
        expect(z).toBeGreaterThan(DEFAULT_SHELL.back);
        expect(z - DEFAULT_PLINTH.radius).toBeGreaterThanOrEqual(
            DEFAULT_SHELL.back + DEFAULT_SHELL.coveRadius - 1e-9,
        );
    });

    it('clamps X past the side walls', () => {
        expect(clampToFloor([-9, 0, 0], bounds)[0]).toBe(bounds.minX);
        expect(clampToFloor([9, 0, 0], bounds)[0]).toBe(bounds.maxX);
    });

    it('leaves a position already on the floor, and its Y, unchanged', () => {
        expect(clampToFloor([1.2, 0.3, 0.5], bounds)).toEqual([1.2, 0.3, 0.5]);
        expect(clampToFloor([0, 0, 0], bounds)).toEqual([0, 0, 0]);
    });
});

describe('floorBounds', () => {
    it('keeps a plinth on the flat floor, off the cove', () => {
        const bounds = floorBounds(DEFAULT_PLINTH.radius);

        expect(bounds.minX).toBeCloseTo(-5.55, 6);
        expect(bounds.maxX).toBeCloseTo(5.55, 6);
        expect(bounds.minZ).toBeCloseTo(-0.05, 6);
        expect(bounds.maxZ).toBeCloseTo(3.55, 6);
    });

    it('lets the default object stand at the origin', () => {
        const bounds = floorBounds(DEFAULT_PLINTH.radius);

        expect(bounds.minX).toBeLessThanOrEqual(0);
        expect(bounds.maxX).toBeGreaterThanOrEqual(0);
        expect(bounds.minZ).toBeLessThanOrEqual(0);
        expect(bounds.maxZ).toBeGreaterThanOrEqual(0);
    });
});

describe('plinthProfile', () => {
    const profile = plinthProfile();

    it('is 0.45 m in radius and 0.60 m tall, from the floor', () => {
        expect(Math.max(...profile.map(([r]) => r))).toBe(0.45);
        expect(profile[0]).toEqual([0.45, 0]);
        expect(profile.at(-1)).toEqual([0, 0.6]);
    });

    it('bevels the top edge slightly', () => {
        const [, , edge] = profile;

        expect(edge![0]).toBeLessThan(DEFAULT_PLINTH.radius);
        expect(edge![1]).toBe(DEFAULT_PLINTH.height);
        expect(DEFAULT_PLINTH.radius - edge![0]).toBeLessThanOrEqual(0.03);
    });
});

describe('plinthShade', () => {
    it('darkens the foot a little and leaves the top alone', () => {
        expect(plinthShade(0)).toBeCloseTo(0.75, 6);
        expect(plinthShade(DEFAULT_PLINTH.height)).toBeCloseTo(1, 3);
        expect(plinthShade(0.05)).toBeGreaterThan(plinthShade(0));
    });
});

describe('vesselProfile', () => {
    const profile = vesselProfile();
    const radii = profile.map(([r]) => r);

    it('has 24 profile segments', () => {
        expect(profile).toHaveLength(DEFAULT_VESSEL.profileSegments + 1);
    });

    it('is at most 0.22 m in radius and 0.55 m tall, from its foot', () => {
        expect(Math.max(...radii)).toBeCloseTo(0.22, 10);
        expect(profile[0]![1]).toBe(0);
        expect(Math.max(...profile.map(([, y]) => y))).toBeCloseTo(0.55, 10);
    });

    it('is a vase: a belly, a narrower neck and a flared lip', () => {
        const wall = radii.slice(0, -1);
        const belly = wall.indexOf(Math.max(...wall));
        const neck = Math.min(...wall.slice(belly));

        expect(belly).toBeGreaterThan(0);
        expect(belly).toBeLessThan(wall.length / 2);
        expect(neck).toBeLessThan(wall[belly]! * 0.6);
        expect(wall.at(-1)!).toBeGreaterThan(neck);
    });

    it('closes the mouth on the axis, just inside the lip', () => {
        const [r, y] = profile.at(-1)!;

        expect(r).toBe(0);
        expect(y).toBeLessThan(DEFAULT_VESSEL.height);
    });
});

describe('blobAlpha', () => {
    const size = 64;
    const data = blobAlpha(size);
    const at = (x: number, y: number) => data[(y * size + x) * 4]!;

    it('is size by size RGBA', () => {
        expect(data).toHaveLength(size * size * 4);
    });

    it('is opaque in the middle and clear at the edges', () => {
        expect(at(32, 32)).toBeGreaterThan(200);
        expect(at(0, 0)).toBe(0);
        expect(at(0, 32)).toBe(0);
        expect(at(32, 63)).toBe(0);
    });

    it('is round and the same in every channel', () => {
        expect(at(10, 20)).toBe(at(20, 10));
        expect(at(10, 20)).toBe(at(53, 43));
        for (let i = 0; i < data.length; i += 4) {
            expect(data[i + 1]).toBe(data[i]);
            expect(data[i + 2]).toBe(data[i]);
            expect(data[i + 3]).toBe(data[i]);
        }
    });
});

describe('studio camera', () => {
    const [px, py, pz] = STUDIO_CAMERA.position;
    const [tx, ty, tz] = STUDIO_CAMERA.target;
    const offset = [px - tx, py - ty, pz - tz] as const;
    const distance = Math.hypot(...offset);

    it('looks at the vessel from in front, with a 40° field of view', () => {
        expect(STUDIO_CAMERA.fov).toBe(40);
        expect(STUDIO_CAMERA.target).toEqual([0, 0.95, 0]);
        expect(pz).toBeGreaterThan(0);
    });

    it('starts inside the orbit limits', () => {
        const polar = Math.acos(offset[1] / distance);
        const azimuth = Math.atan2(offset[0], offset[2]);

        expect(distance).toBeGreaterThanOrEqual(STUDIO_ORBIT.minDistance);
        expect(distance).toBeLessThanOrEqual(STUDIO_ORBIT.maxDistance);
        expect(polar).toBeGreaterThanOrEqual(STUDIO_ORBIT.minPolarAngle);
        expect(polar).toBeLessThanOrEqual(STUDIO_ORBIT.maxPolarAngle);
        expect(azimuth).toBeGreaterThanOrEqual(STUDIO_ORBIT.minAzimuthAngle);
        expect(azimuth).toBeLessThanOrEqual(STUDIO_ORBIT.maxAzimuthAngle);
    });

    it('never orbits behind the cove or under the floor', () => {
        expect(STUDIO_ORBIT.maxAzimuthAngle).toBeLessThan(Math.PI / 2);
        expect(STUDIO_ORBIT.minAzimuthAngle).toBeGreaterThan(-Math.PI / 2);
        expect(STUDIO_ORBIT.maxPolarAngle).toBeLessThan(Math.PI / 2);
    });
});
