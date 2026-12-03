import { OrbitControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createFrameDriver } from './driver.js';
import {
    createFrameTimes,
    readRendererStats,
    type RendererStats,
} from './stats.js';

// What runs inside the canvas: the frame driver, the default controls, the
// stats probe for the dev overlay, and the app's own scene.

export type ControlsPreset = 'orbit' | 'none';

export type SpaceSceneProps = {
    children: ReactNode;
    fps: number;
    controls: ControlsPreset;
    /** Called when frames run too slow for the current tier. */
    onSlow?: () => void;
    /** Called about twice a second with renderer numbers (dev overlay). */
    onStats?: (stats: RendererStats) => void;
};

export function SpaceScene({
    children,
    fps,
    controls,
    onSlow,
    onStats,
}: SpaceSceneProps) {
    return (
        <>
            <FrameDriver fps={fps} onSlow={onSlow} />
            {onStats ? <StatsProbe onStats={onStats} /> : null}
            {controls === 'orbit' ? <OrbitPreset /> : null}
            {children}
        </>
    );
}

/**
 * Drives the canvas (frameloop "never") from its own animation loop, so it
 * can cap the frame rate per tier and watch every callback's gap for
 * slowness. Without requestAnimationFrame (server, tests) it does nothing.
 */
function FrameDriver({ fps, onSlow }: { fps: number; onSlow?: () => void }) {
    const advance = useThree((state) => state.advance);
    const getState = useThree((state) => state.get);
    const onSlowRef = useRef(onSlow);

    useEffect(() => {
        onSlowRef.current = onSlow;
    }, [onSlow]);

    useEffect(() => {
        if (typeof requestAnimationFrame !== 'function') {
            return;
        }

        const driver = createFrameDriver({
            fps,
            draw: (seconds) => advance(seconds),
            onSlow: () => onSlowRef.current?.(),
            startSeconds: getState().clock.elapsedTime,
        });
        let id = requestAnimationFrame(function tick(now: number) {
            id = requestAnimationFrame(tick);
            driver.tick(now);
        });

        return () => cancelAnimationFrame(id);
    }, [advance, getState, fps]);

    return null;
}

/** Orbit-and-click: drag to orbit, scroll or pinch to zoom, no panning. */
function OrbitPreset() {
    return (
        <OrbitControls
            makeDefault
            enableDamping
            dampingFactor={0.1}
            enablePan={false}
            minDistance={2}
            maxDistance={20}
        />
    );
}

function StatsProbe({ onStats }: { onStats: (stats: RendererStats) => void }) {
    const lastReport = useRef(0);
    const [frames] = useState(createFrameTimes);

    // Runs before the frame renders, so gl.info still holds the last
    // frame's counts. `delta` is the time since the last drawn frame.
    useFrame(({ gl, clock }, delta) => {
        frames.add(delta * 1000);
        const now = clock.elapsedTime;

        if (now - lastReport.current < 0.5) {
            return;
        }

        lastReport.current = now;
        onStats({ ...readRendererStats(gl.info), frameP75Ms: frames.p75() });
    });

    return null;
}
