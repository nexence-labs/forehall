// The presence markers (room look v2, section 2): one small sphere per other
// visitor, at fixed places in a shallow arc behind the plinth. They only say
// "someone else is here": they follow no one's camera and take no input.
// No three.js here, so the room page's shell can count markers without
// pulling the 3D chunk in; lib/marker-mesh.ts builds the mesh.

import type { Member, PresenceState } from '@forehall/presence';

export const MARKERS = {
    /** At most this many markers, however many others are here. */
    cap: 8,
    /** Sphere radius, in metres. */
    radius: 0.06,
    widthSegments: 16,
    heightSegments: 12,
    /** Height of every marker above the floor, in metres. */
    y: 1.2,
    /** The arc's radius around the plinth's centre (the origin). */
    arcRadius: 1.4,
    /** How far either side of straight behind the plinth the arc reaches. */
    arcHalfAngle: (35 * Math.PI) / 180,
} as const;

export type MarkerPosition = readonly [number, number, number];

/** The arc's slots, left to right. */
function slots(): MarkerPosition[] {
    const { cap, arcRadius, arcHalfAngle, y } = MARKERS;

    return Array.from({ length: cap }, (_, i) => {
        const angle = -arcHalfAngle + (2 * arcHalfAngle * i) / (cap - 1);

        return [arcRadius * Math.sin(angle), y, -arcRadius * Math.cos(angle)];
    });
}

/**
 * The markers' fixed places, in the order they fill: from the middle of the
 * arc outwards, alternating sides, so a few visitors sit behind the vessel
 * rather than off to one side. Always `MARKERS.cap` long.
 */
export const MARKER_POSITIONS: readonly MarkerPosition[] = (() => {
    const arc = slots();
    const order: MarkerPosition[] = [];
    const middle = arc.length / 2;

    for (let step = 0; step < middle; step++) {
        order.push(arc[middle - 1 - step]!, arc[middle + step]!);
    }

    return order;
})();

/**
 * How many markers to show: one per other visitor, up to the cap. None
 * unless presence is online, and none when this visitor is alone. The
 * member list includes this visitor, as the presence bar's count does.
 */
export function markerCount(
    state: PresenceState,
    members: readonly Member[],
): number {
    if (state !== 'online') {
        return 0;
    }

    return Math.min(MARKERS.cap, Math.max(0, members.length - 1));
}

/** Triangles in one marker sphere. */
export function markerTriangles(
    widthSegments: number = MARKERS.widthSegments,
    heightSegments: number = MARKERS.heightSegments,
): number {
    // The top and bottom rows are fans (one triangle per segment), every
    // other row is quads (two).
    return widthSegments * (2 * heightSegments - 2);
}
