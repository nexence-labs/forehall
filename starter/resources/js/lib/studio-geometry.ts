// The studio room's geometry, as plain numbers (room look v2, section 2):
// the shell (floor, cove and wall in one mesh, with vertex-colour AO), the
// plinth and vessel profiles, the contact blob's alpha, the camera and its
// orbit limits. No three.js here: rooms/default.tsx turns these into
// geometry. Units are metres, Y up, origin at the floor's centre, front +Z.

export type Rgb = readonly [number, number, number];

export type ShellSize = {
    /** Side to side (X). */
    width: number;
    /** Where the floor starts, towards the camera (Z). */
    front: number;
    /** Where the wall stands (Z, negative). */
    back: number;
    /** Wall height (Y). */
    height: number;
    /** Radius of the cove between floor and wall. */
    coveRadius: number;
    coveSegments: number;
    widthSegments: number;
    floorSegments: number;
};

export const DEFAULT_SHELL: ShellSize = {
    width: 12,
    front: 4,
    back: -2.5,
    height: 4.5,
    coveRadius: 2,
    coveSegments: 16,
    widthSegments: 32,
    floorSegments: 3,
};

/** One point of the shell's side profile, front to back then up. */
export type ProfilePoint = {
    y: number;
    z: number;
    /** Floor colour (0) to wall colour (1): 1 from the middle of the cove. */
    wall: number;
    /** Distance along the profile from the front edge. */
    s: number;
};

/** The shell's side profile: flat floor, quarter-circle cove, upright wall. */
export function shellProfile(size: ShellSize = DEFAULT_SHELL): ProfilePoint[] {
    const { front, back, height, coveRadius: r } = size;
    const coveStart = back + r;
    const points: { y: number; z: number; wall: number }[] = [];

    for (let i = 0; i <= size.floorSegments; i++) {
        const t = i / size.floorSegments;
        points.push({ y: 0, z: front + (coveStart - front) * t, wall: 0 });
    }

    // The cove's centre is r above the floor and r in front of the wall.
    for (let i = 1; i <= size.coveSegments; i++) {
        const t = i / size.coveSegments;
        const angle = (t * Math.PI) / 2;
        points.push({
            y: r - r * Math.cos(angle),
            z: coveStart - r * Math.sin(angle),
            wall: Math.min(1, t * 2),
        });
    }

    if (height > r) {
        points.push({ y: height, z: back, wall: 1 });
    }

    let s = 0;

    return points.map((point, i) => {
        if (i > 0) {
            const previous = points[i - 1]!;
            s += Math.hypot(point.y - previous.y, point.z - previous.z);
        }

        return { ...point, s };
    });
}

/**
 * How much light reaches a shell vertex, 0 to 1: darkest in the cove where
 * floor meets wall, fading out over about a metre either way.
 */
export function shellAo(
    s: number,
    coveMiddle: number,
    strength = 1,
    depth = 0.22,
    spread = 1.1,
): number {
    const d = (s - coveMiddle) / spread;

    return 1 - strength * depth * Math.exp(-d * d);
}

export type ShellGeometry = {
    positions: Float32Array;
    colors: Float32Array;
    indices: Uint16Array;
    triangles: number;
};

/**
 * The shell as indexed triangles with a vertex colour per vertex: the floor
 * colour on the floor, blending to the wall colour up the cove, times AO.
 * Colours are mixed as given, so pass linear RGB.
 */
export function buildShell(
    floor: Rgb,
    wall: Rgb,
    aoStrength = 1,
    size: ShellSize = DEFAULT_SHELL,
): ShellGeometry {
    const profile = shellProfile(size);
    const columns = size.widthSegments + 1;
    const rows = profile.length;
    const positions = new Float32Array(rows * columns * 3);
    const colors = new Float32Array(rows * columns * 3);
    const coveFirst = profile[size.floorSegments]!.s;
    const coveLast = profile[size.floorSegments + size.coveSegments]!.s;
    const coveMiddle = (coveFirst + coveLast) / 2;

    profile.forEach((point, row) => {
        const ao = shellAo(point.s, coveMiddle, aoStrength);
        const base = floor.map((f, i) => f + (wall[i]! - f) * point.wall);

        for (let column = 0; column < columns; column++) {
            const v = (row * columns + column) * 3;
            positions[v] = size.width * (column / (columns - 1) - 0.5);
            positions[v + 1] = point.y;
            positions[v + 2] = point.z;
            colors[v] = base[0]! * ao;
            colors[v + 1] = base[1]! * ao;
            colors[v + 2] = base[2]! * ao;
        }
    });

    // Two triangles per cell, wound so the floor faces up and the wall
    // faces the camera (+Z).
    const indices = new Uint16Array((rows - 1) * (columns - 1) * 6);
    let k = 0;

    for (let row = 0; row < rows - 1; row++) {
        for (let column = 0; column < columns - 1; column++) {
            const a = row * columns + column;
            const b = a + 1;
            const c = a + columns;
            const d = c + 1;
            indices.set([a, b, c, b, d, c], k);
            k += 6;
        }
    }

    return { positions, colors, indices, triangles: indices.length / 3 };
}

/** Where an object's footprint may go: on the flat floor, off the cove. */
export function floorBounds(
    footprint: number,
    size: ShellSize = DEFAULT_SHELL,
): { minX: number; maxX: number; minZ: number; maxZ: number } {
    return {
        minX: -size.width / 2 + footprint,
        maxX: size.width / 2 - footprint,
        minZ: size.back + size.coveRadius + footprint,
        maxZ: size.front - footprint,
    };
}

export type FloorBounds = ReturnType<typeof floorBounds>;

/**
 * Moves a position onto the flat floor: X and Z are clamped to the bounds,
 * Y is kept. Used while dragging, and on load for saved positions: the old
 * room allowed X and Z from -4.5 to 4.5, so a saved Z such as -4 would
 * otherwise sit behind the wall.
 */
export function clampToFloor(
    position: readonly [number, number, number],
    bounds: FloorBounds,
): [number, number, number] {
    const clamp = (n: number, min: number, max: number) =>
        Math.min(max, Math.max(min, n));

    return [
        clamp(position[0], bounds.minX, bounds.maxX),
        position[1],
        clamp(position[2], bounds.minZ, bounds.maxZ),
    ];
}

export type PlinthSize = {
    radius: number;
    height: number;
    bevel: number;
    radialSegments: number;
};

export const DEFAULT_PLINTH: PlinthSize = {
    radius: 0.45,
    height: 0.6,
    bevel: 0.02,
    radialSegments: 48,
};

/**
 * The plinth's lathe profile, as [radius, y] pairs from the foot to the
 * centre of the top: a cylinder with a slight bevel on the top edge. It has
 * no bottom: it stands on the floor.
 */
export function plinthProfile(
    size: PlinthSize = DEFAULT_PLINTH,
): [number, number][] {
    const { radius: r, height: h, bevel: b } = size;

    return [
        [r, 0],
        [r, h - b],
        [r - b, h],
        [0, h],
    ];
}

/** A slight darkening at the plinth's foot, 1 at the top. */
export function plinthShade(y: number, depth = 0.25, reach = 0.08): number {
    return 1 - depth * Math.exp(-Math.max(0, y) / reach);
}

export type VesselSize = {
    radius: number;
    height: number;
    radialSegments: number;
    profileSegments: number;
};

export const DEFAULT_VESSEL: VesselSize = {
    radius: 0.22,
    height: 0.55,
    radialSegments: 48,
    profileSegments: 24,
};

function smoothstep(edge0: number, edge1: number, x: number): number {
    const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));

    return t * t * (3 - 2 * t);
}

/** The vase curve, before scaling: foot, full belly, narrow neck, lip. */
function vaseShape(t: number): number {
    const belly = (t - 0.36) / 0.24;
    const lip = smoothstep(0.82, 1, t);

    return 0.38 + 0.62 * Math.exp(-belly * belly) + 0.14 * lip;
}

/**
 * The vessel's lathe profile, as [radius, y] pairs from the foot up: the
 * vase wall, then a last point on the axis just inside the lip, so the
 * mouth is closed. `profileSegments` segments in all.
 */
export function vesselProfile(
    size: VesselSize = DEFAULT_VESSEL,
): [number, number][] {
    const wallPoints = size.profileSegments;
    const shape = Array.from({ length: wallPoints }, (_, i) =>
        vaseShape(i / (wallPoints - 1)),
    );
    const widest = Math.max(...shape);
    const step = size.height / (wallPoints - 1);
    const points = shape.map((value, i): [number, number] => [
        (size.radius * value) / widest,
        step * i,
    ]);
    points.push([0, size.height * 0.94]);

    return points;
}

/**
 * The contact blob's texture: `size` by `size` RGBA, every channel the same
 * soft radial falloff (opaque at the centre, clear at the edge), so it works
 * as an alphaMap. Generated at runtime: no texture file.
 */
export function blobAlpha(size = 64): Uint8Array {
    const data = new Uint8Array(size * size * 4);
    const half = (size - 1) / 2;

    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            const d = Math.min(1, Math.hypot(x - half, y - half) / half);
            const value = Math.round(255 * (1 - smoothstep(0, 1, d)) ** 2);
            data.fill(value, (y * size + x) * 4, (y * size + x) * 4 + 4);
        }
    }

    return data;
}

const DEG = Math.PI / 180;

/** The default view: perspective, looking at the vessel. */
export const STUDIO_CAMERA = {
    position: [0, 1.5, 5.2] as [number, number, number],
    target: [0, 0.95, 0] as [number, number, number],
    fov: 40,
};

/**
 * Orbit limits: never behind the cove, never under the floor, no panning.
 * Polar angles are from straight up.
 */
export const STUDIO_ORBIT = {
    minAzimuthAngle: -60 * DEG,
    maxAzimuthAngle: 60 * DEG,
    minPolarAngle: 55 * DEG,
    maxPolarAngle: 88 * DEG,
    minDistance: 3.2,
    maxDistance: 7,
    dampingFactor: 0.08,
};

/** The arch's size and place, in metres. */
export type ArchSize = {
    /** Outer width, side to side. */
    width: number;
    /** Height of the crown, from the floor. */
    height: number;
    /** Width of each leg and of the band over the opening. */
    thickness: number;
    /** Front to back. */
    depth: number;
    /** Where the arch's centre stands (Z, negative: towards the wall). */
    z: number;
};

/**
 * The Nexence arch: 2.6 m wide outside, 2.0 m inside, 3.1 m to the crown,
 * 0.25 m deep, standing 0.7 m in front of the wall's base. Its feet go into
 * the cove.
 */
export const DEFAULT_ARCH: ArchSize = {
    width: 2.6,
    height: 3.1,
    thickness: 0.3,
    depth: 0.25,
    z: -1.8,
};

/** Points on each half-circle of the arch. */
export const ARCH_CURVE_SEGMENTS = 32;

/** The small rounded edge on the arch, in metres, and its steps. */
export const ARCH_BEVEL = { size: 0.012, segments: 3 };

/** The arch must stay at or under this many triangles (one draw call). */
export const ARCH_TRIANGLE_BUDGET = 1500;

/**
 * The arch's front outline, as [x, y] pairs in a single closed loop: up the
 * outer left leg, over the outer half-circle, down the outer right leg,
 * across the right foot, up the inner right leg, back over the inner
 * half-circle and down the inner left leg. The opening reaches the floor,
 * so it is part of the outline rather than a separate hole. Legs are
 * straight up to `height - width / 2`, where both half-circles start.
 */
export function archOutline(
    size: ArchSize = DEFAULT_ARCH,
    segments = ARCH_CURVE_SEGMENTS,
): [number, number][] {
    const outer = size.width / 2;
    const inner = outer - size.thickness;
    const spring = size.height - outer;

    if (inner <= 0 || spring <= 0) {
        throw new Error(
            'The arch needs thickness under half its width, and height over half its width.',
        );
    }

    const arc = (radius: number, from: number, to: number) =>
        Array.from({ length: segments + 1 }, (_, i): [number, number] => {
            const angle = from + ((to - from) * i) / segments;

            return [
                radius * Math.cos(angle),
                spring + radius * Math.sin(angle),
            ];
        });

    return [
        [-outer, 0],
        ...arc(outer, Math.PI, 0),
        [outer, 0],
        [inner, 0],
        ...arc(inner, 0, Math.PI),
        [-inner, 0],
    ];
}

/**
 * Triangles in the extruded arch (three's ExtrudeGeometry with a bevel):
 * the front and back faces, plus the sides, which the bevel splits into
 * `1 + 2 * bevelSegments` bands.
 */
export function archTriangles(
    segments = ARCH_CURVE_SEGMENTS,
    bevelSegments = ARCH_BEVEL.segments,
): number {
    const points = 2 * (segments + 1) + 4;
    const faces = 2 * (points - 2);
    const sides = points * 2 * (1 + 2 * bevelSegments);

    return faces + sides;
}
