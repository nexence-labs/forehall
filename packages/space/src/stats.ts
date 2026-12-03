// Renderer numbers for the dev overlay, checked against the Forehall v0.1
// budget gates: at most 40 draw calls and 100k triangles a frame.

export const FRAME_BUDGET = { drawCalls: 40, triangles: 100_000 } as const;

export type RendererStats = {
    drawCalls: number;
    triangles: number;
    geometries: number;
    textures: number;
    /**
     * The 75th-percentile time between drawn frames over the last
     * FRAME_WINDOW frames, in milliseconds; null until there are enough.
     */
    frameP75Ms?: number | null;
};

/** How many drawn frames the overlay's frame time looks back over. */
export const FRAME_WINDOW = 120;

// A gap longer than this is a paused tab or a debugger, not a slow frame.
const MAX_FRAME_MS = 250;

/** The 75th percentile, as the slow-frame check and the overlay read it. */
export function p75(values: readonly number[]): number {
    const sorted = [...values].sort((a, b) => a - b);

    return sorted[Math.floor(sorted.length * 0.75)] ?? 0;
}

/**
 * A rolling window of frame times for the dev overlay, so the frame-time
 * budget can be read from the app instead of a DevTools trace.
 */
export function createFrameTimes(size = FRAME_WINDOW) {
    let samples: number[] = [];

    return {
        add(frameMs: number) {
            if (frameMs <= 0 || frameMs > MAX_FRAME_MS) {
                return;
            }
            samples.push(frameMs);
            if (samples.length > size) {
                samples.shift();
            }
        },
        /** Null until a quarter of the window is filled. */
        p75(): number | null {
            return samples.length < size / 4 ? null : p75(samples);
        },
        reset() {
            samples = [];
        },
    };
}

/** The shape of three.js's WebGLRenderer.info that the overlay reads. */
export type RendererInfo = {
    render: { calls: number; triangles: number };
    memory: { geometries: number; textures: number };
};

export function readRendererStats(info: RendererInfo): RendererStats {
    return {
        drawCalls: info.render.calls,
        triangles: info.render.triangles,
        geometries: info.memory.geometries,
        textures: info.memory.textures,
    };
}

export function overFrameBudget(stats: RendererStats): string[] {
    const over: string[] = [];

    if (stats.drawCalls > FRAME_BUDGET.drawCalls) {
        over.push(
            `${stats.drawCalls} draw calls (budget ${FRAME_BUDGET.drawCalls})`,
        );
    }

    if (stats.triangles > FRAME_BUDGET.triangles) {
        over.push(
            `${stats.triangles} triangles (budget ${FRAME_BUDGET.triangles})`,
        );
    }

    return over;
}
