import { STUDIO_CAMERA } from './studio-geometry';

// The intro camera ease, as plain maths: when the room first appears, the
// camera starts a little further out and eases in to the default view.
// rooms/default.tsx (StudioIntro) drives the camera with it.

type Vec3 = [number, number, number];

export const INTRO = {
    /** Seconds. */
    duration: 1.5,
    /** The start distance, as a multiple of the default distance. */
    startFactor: 1.3,
};

/** Whether the intro plays at all. */
export function shouldPlayIntro({
    enabled,
    reducedMotion,
}: {
    enabled: boolean;
    reducedMotion: boolean;
}): boolean {
    return enabled && !reducedMotion;
}

/** Fast at first, settling gently: 0 at 0, 1 at 1. */
export function easeOutCubic(t: number): number {
    const clamped = Math.min(1, Math.max(0, t));

    return 1 - (1 - clamped) ** 3;
}

/** Distance from the target to the camera's default position. */
export function defaultDistance(camera = STUDIO_CAMERA): number {
    const [px, py, pz] = camera.position;
    const [tx, ty, tz] = camera.target;

    return Math.hypot(px - tx, py - ty, pz - tz);
}

/**
 * Where the camera is `elapsed` seconds into the intro: on the line from
 * the target through the default position, at `startFactor` times the
 * default distance at 0 s and exactly the default position from
 * `duration` on.
 */
export function introPosition(
    elapsed: number,
    camera = STUDIO_CAMERA,
    intro = INTRO,
): Vec3 {
    if (elapsed >= intro.duration) {
        return [...camera.position];
    }

    const eased = easeOutCubic(elapsed / intro.duration);
    const factor = intro.startFactor + (1 - intro.startFactor) * eased;
    const [px, py, pz] = camera.position;
    const [tx, ty, tz] = camera.target;

    return [
        tx + (px - tx) * factor,
        ty + (py - ty) * factor,
        tz + (pz - tz) * factor,
    ];
}
