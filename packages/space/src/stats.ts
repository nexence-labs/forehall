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
     * Warm-up frames (shader compiles, first uploads) are not counted.
     */
    frameP75Ms?: number | null;
    /**
     * Estimated GPU memory of the textures the scene uses, in bytes. An
     * estimate, for the 32 MB texture budget: CI's size check sees only
     * texture files, not textures made at runtime (canvas textures, PMREM).
     */
    textureBytes?: number;
};

/** How many drawn frames the overlay's frame time looks back over. */
export const FRAME_WINDOW = 120;

/**
 * How long the overlay waits after the canvas starts before it counts frame
 * times: the first frames compile shaders and upload geometry, so they say
 * nothing about the steady state.
 */
export const WARMUP_MS = 2000;

// A gap longer than this is a paused tab or a debugger, not a slow frame.
const MAX_FRAME_MS = 250;

/** The 75th percentile, as the slow-frame check and the overlay read it. */
export function p75(values: readonly number[]): number {
    const sorted = [...values].sort((a, b) => a - b);

    return sorted[Math.floor(sorted.length * 0.75)] ?? 0;
}

/**
 * A rolling window of frame times for the dev overlay, so the frame-time
 * budget can be read from the app instead of a DevTools trace. Frames in the
 * first `warmupMs` of drawing are skipped, so the p75 is steady state only.
 */
export function createFrameTimes(size = FRAME_WINDOW, warmupMs = 0) {
    let samples: number[] = [];
    let warmedMs = 0;

    return {
        add(frameMs: number) {
            if (frameMs <= 0 || frameMs > MAX_FRAME_MS) {
                return;
            }
            if (warmedMs < warmupMs) {
                warmedMs += frameMs;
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
        /** Starts a new window. Warm-up is not repeated. */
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

/** What estimateTextureBytes needs to know about one texture. */
export type TextureSize = {
    width: number;
    height: number;
    /** Layers of a 3D or array texture. Default 1. */
    depth?: number;
    /** 6 for a cube map. Default 1. */
    faces?: number;
    /** Whether a mipmap chain is kept (adds a third). Default true. */
    mipmaps?: boolean;
    /** 4 for RGBA8 (the default), 8 for half float, 16 for float. */
    bytesPerTexel?: number;
};

/** Estimated GPU memory for one texture, in bytes. */
export function estimateTextureBytes({
    width,
    height,
    depth = 1,
    faces = 1,
    mipmaps = true,
    bytesPerTexel = 4,
}: TextureSize): number {
    const base =
        Math.max(0, width) *
        Math.max(0, height) *
        depth *
        faces *
        bytesPerTexel;

    return Math.round(mipmaps ? (base * 4) / 3 : base);
}

/** Bytes for people: 512 B, 1.5 KB, 3.2 MB (1024-based). */
export function formatBytes(bytes: number): string {
    if (bytes < 1024) {
        return `${Math.round(bytes)} B`;
    }
    if (bytes < 1024 * 1024) {
        return `${(bytes / 1024).toFixed(1)} KB`;
    }

    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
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
