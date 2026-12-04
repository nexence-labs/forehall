import type { RendererDecision } from './policy.js';
import {
    formatBytes,
    overFrameBudget,
    WARMUP_MS,
    type RendererStats,
} from './stats.js';

// Dev-only overlay: the tier and why, plus the renderer numbers the budget
// gates are checked against. Off unless the app passes devOverlay. Idle
// numbers (nothing selected) stay on screen while an object is selected, so
// both can be read off and recorded side by side.

/** The frame-time line: the steady-state p75 against the tier's budget. */
export function frameLine(p75Ms: number | null, fps: number | null): string {
    const budget = fps
        ? ` (budget ${(1000 / fps).toFixed(1)} ms at ${fps} fps)`
        : '';

    return p75Ms === null
        ? `frame p75 measuring…${budget}`
        : `frame p75 ${p75Ms.toFixed(1)} ms${budget}`;
}

/** The texture line: how many, and their estimated GPU memory. */
export function textureLine(stats: RendererStats): string {
    const bytes =
        stats.textureBytes === undefined
            ? ''
            : ` (~${formatBytes(stats.textureBytes)} GPU est.)`;

    return `textures ${stats.textures}${bytes} · geometries ${stats.geometries}`;
}

/** The renderer numbers for one state (idle or selected), one per line. */
export function statsLines(stats: RendererStats, fps: number | null): string[] {
    return [
        `draw calls ${stats.drawCalls} · triangles ${stats.triangles}`,
        textureLine(stats),
        frameLine(stats.frameP75Ms ?? null, fps),
    ];
}

export type OverlayStats = {
    /** The latest numbers measured with nothing selected. */
    idle: RendererStats | null;
    /** The latest numbers measured with this object selected. */
    selected: { id: string; stats: RendererStats } | null;
};

export function DevOverlay({
    decision,
    stats,
}: {
    decision: RendererDecision | null;
    stats: OverlayStats | null;
}) {
    const current = stats?.selected?.stats ?? stats?.idle ?? null;
    const over = current ? overFrameBudget(current) : [];
    const fps = decision?.kind === 'canvas' ? decision.settings.fps : null;
    const lines: string[] = [];

    const indent = (line: string) => `  ${line}`;

    if (stats?.selected) {
        // Two rows: the idle numbers as they were, then the selected ones.
        if (stats.idle) {
            lines.push('idle', ...statsLines(stats.idle, fps).map(indent));
        }
        lines.push(
            `selected ${stats.selected.id}`,
            ...statsLines(stats.selected.stats, fps).map(indent),
        );
    } else if (stats?.idle) {
        lines.push(...statsLines(stats.idle, fps));
    }

    if (lines.length > 0) {
        lines.push(`p75 skips the first ${WARMUP_MS / 1000} s (warm-up)`);
    }

    return (
        <div
            data-forehall-overlay=""
            style={{
                position: 'absolute',
                top: 8,
                left: 8,
                padding: '6px 8px',
                font: '12px/1.4 ui-monospace, monospace',
                color: '#fff',
                background: 'rgba(0, 0, 0, 0.7)',
                borderRadius: 4,
                pointerEvents: 'none',
                whiteSpace: 'pre',
            }}
        >
            {decision ? `${decision.tier} · ${decision.reason}` : 'starting'}
            {lines.length > 0 ? `\n${lines.join('\n')}` : null}
            {over.length > 0 ? (
                <span style={{ color: '#ff6b6b' }}>
                    {`\nover budget: ${over.join(', ')}`}
                </span>
            ) : null}
        </div>
    );
}
