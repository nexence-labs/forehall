import { createFrameBudget, createFrameCap } from './quality.js';

/**
 * One animation callback's worth of frame driving, kept free of React and
 * the browser so it unit-tests. Feed `tick` every requestAnimationFrame
 * timestamp (milliseconds). It feeds the slow-frame budget every callback,
 * and calls `draw` with the time in **seconds** when the fps cap allows a
 * frame: R3F's `advance` in frameloop "never" uses that value as its clock,
 * and useFrame deltas are in seconds.
 */
export function createFrameDriver({
    fps,
    draw,
    onSlow,
}: {
    fps: number;
    draw: (seconds: number) => void;
    onSlow?: () => void;
}) {
    const cap = createFrameCap();
    const budget = createFrameBudget(fps);
    let last = 0;

    return {
        tick(nowMs: number) {
            if (last && budget.add(nowMs - last)) {
                onSlow?.();
            }

            last = nowMs;

            if (cap.due(nowMs, fps)) {
                draw(nowMs / 1000);
            }
        },
    };
}
