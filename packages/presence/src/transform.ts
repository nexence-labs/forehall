/** Three numbers: x, y and z. */
export type Vector = [number, number, number];

/**
 * Where an object sits: position, rotation (Euler angles in radians, XYZ
 * order) and scale. The same shape `forehall/laravel` stores and sends.
 */
export type Transform = { position: Vector; rotation: Vector; scale: Vector };

/** How far out an incoming transform may reach before it's clamped. */
export type TransformBounds = { maxPosition: number; maxScale: number };

/** The same defaults as `forehall/laravel`'s `forehall.moves` config. */
export const DEFAULT_BOUNDS: TransformBounds = {
    maxPosition: 1000,
    maxScale: 100,
};

function vector(value: unknown): Vector | null {
    if (!Array.isArray(value) || value.length !== 3) {
        return null;
    }

    const [x, y, z] = value as unknown[];

    for (const n of [x, y, z]) {
        if (typeof n !== 'number' || !Number.isFinite(n)) {
            return null;
        }
    }

    return [x as number, y as number, z as number];
}

function clamp(n: number, max: number): number {
    return Math.min(max, Math.max(-max, n));
}

/**
 * Reads a transform from another client or the server. Anything malformed
 * or non-finite returns null and should be dropped. Position and scale
 * beyond the bounds are clamped to them.
 */
export function parseTransform(
    value: unknown,
    bounds: TransformBounds = DEFAULT_BOUNDS,
): Transform | null {
    if (typeof value !== 'object' || value === null) {
        return null;
    }

    const record = value as Record<string, unknown>;
    const position = vector(record.position);
    const rotation = vector(record.rotation);
    const scale = vector(record.scale);

    if (position === null || rotation === null || scale === null) {
        return null;
    }

    return {
        position: position.map((n) => clamp(n, bounds.maxPosition)) as Vector,
        rotation,
        scale: scale.map((n) => clamp(n, bounds.maxScale)) as Vector,
    };
}
