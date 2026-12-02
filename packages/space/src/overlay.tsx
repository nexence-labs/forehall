import type { RendererDecision } from './policy.js';
import { overFrameBudget, type RendererStats } from './stats.js';

// Dev-only overlay: the tier and why, plus the renderer numbers the budget
// gates are checked against. Off unless the app passes devOverlay.

export function DevOverlay({
    decision,
    stats,
}: {
    decision: RendererDecision | null;
    stats: RendererStats | null;
}) {
    const over = stats ? overFrameBudget(stats) : [];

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
            {over.length > 0 ? (
                <span style={{ color: '#ff6b6b' }}>
                    {`\nover budget: ${over.join(', ')}`}
                </span>
            ) : null}
        </div>
    );
}
