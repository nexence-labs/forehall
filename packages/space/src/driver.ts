import { createFrameBudget, createFrameCap } from './quality.js';

// A gap between draws longer than this is a pause (hidden tab, debugger,
// a slow-frame drop remounting the loop), not elapsed animation time.
const MAX_STEP_SECONDS = 0.25;

/**
 * One animation callback's worth of frame driving, kept free of React and
 * the browser so it unit-tests. Feed `tick` every requestAnimationFrame
 * timestamp (milliseconds). It feeds the slow-frame budget every callback,
 * and when the fps cap allows a frame, calls `draw` with the scene clock in
 * **seconds**: R3F's `advance` in frameloop "never" sets its clock to that
 * value, and useFrame deltas are the difference between calls.
 *
 * The clock is the canvas's own, not the page's: it starts at
 * `startSeconds` (R3F's current clock, so an fps change or remount carries
 * on where it was) and advances by the time between draws, with pauses
 * counted as a single frame. A Space mounted two minutes into a visit gets
 * a first delta of 0, not 120 seconds.
 */
export function createFrameDriver({
    fps,
    draw,
    onSlow,
    startSeconds = 0,
}: {
    fps: number;
    draw: (seconds: number) => void;
    onSlow?: () => void;
    startSeconds?: number;
}) {
    const cap = createFrameCap();
    const budget = createFrameBudget(fps);
    let last = 0;
    let lastDraw: number | null = null;
    let clock = startSeconds;

    return {
        tick(nowMs: number) {
            if (last && budget.add(nowMs - last)) {
                onSlow?.();
            }

            last = nowMs;

            if (!cap.due(nowMs, fps)) {
                return;
            }

            if (lastDraw !== null) {
                const step = (nowMs - lastDraw) / 1000;
                clock += step > MAX_STEP_SECONDS ? 1 / fps : Math.max(0, step);
            }

            lastDraw = nowMs;
            draw(clock);
        },
    };
}
