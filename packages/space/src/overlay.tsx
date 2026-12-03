import type { RendererDecision } from './policy.js';
import { overFrameBudget, type RendererStats } from './stats.js';

// Dev-only overlay: the tier and why, plus the renderer numbers the budget
// gates are checked against. Off unless the app passes devOverlay.

/** The frame-time line: the rolling p75 against the tier's frame budget. */
export function frameLine(p75Ms: number | null, fps: number | null): string {
    const budget = fps
        ? ` (budget ${(1000 / fps).toFixed(1)} ms at ${fps} fps)`
        : '';

    return p75Ms === null
        ? `frame p75 measuring…${budget}`
        : `frame p75 ${p75Ms.toFixed(1)} ms${budget}`;
}

export function DevOverlay({
    decision,
    stats,
}: {
    decision: RendererDecision | null;
    stats: RendererStats | null;
}) {
    const over = stats ? overFrameBudget(stats) : [];
    const fps = decision?.kind === 'canvas' ? decision.settings.fps : null;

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
            {stats
                ? `\ndraw calls ${stats.drawCalls} · triangles ${stats.triangles}\ntextures ${stats.textures} · geometries ${stats.geometries}`
                : null}
            {stats ? `\n${frameLine(stats.frameP75Ms ?? null, fps)}` : null}
            {over.length > 0 ? (
                <span style={{ color: '#ff6b6b' }}>
                    {`\nover budget: ${over.join(', ')}`}
                </span>
            ) : null}
        </div>
    );
}
