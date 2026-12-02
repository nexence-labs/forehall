// Renderer numbers for the dev overlay, checked against the Forehall v0.1
// budget gates: at most 40 draw calls and 100k triangles a frame.

export const FRAME_BUDGET = { drawCalls: 40, triangles: 100_000 } as const;

export type RendererStats = {
    drawCalls: number;
    triangles: number;
    geometries: number;
    textures: number;
};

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
