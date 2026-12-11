import { OrbitControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createFrameDriver } from './driver.js';
import { isZoomableControls, zoomCamera } from './keyboard.js';
import { useSelection } from './selection.js';
import {
    createFrameTimes,
    FRAME_WINDOW,
    readRendererStats,
    WARMUP_MS,
    type RendererStats,
} from './stats.js';
import { sceneTextureBytes, type ObjectLike } from './textures.js';

// What runs inside the canvas: the frame driver, the default controls, the
// stats probe for the dev overlay, and the app's own scene.

export type ControlsPreset = 'orbit' | 'none';

/** Zooms the camera by `delta` metres; false when there are no controls. */
export type ZoomFn = (delta: number) => boolean;

export type SpaceSceneProps = {
    children: ReactNode;
    fps: number;
    controls: ControlsPreset;
    /** Called when frames run too slow for the current tier. */
    onSlow?: () => void;
    /**
     * Called about twice a second with renderer numbers (dev overlay), and
     * the id selected while they were measured (null when idle).
     */
    onStats?: (stats: RendererStats, selected: string | null) => void;
    /** Called once, when the first frame is drawn. */
    onReady?: () => void;
    /** Filled with the zoom the keyboard uses while the scene is mounted. */
    zoomRef?: { current: ZoomFn | null };
};

export function SpaceScene({
    children,
    fps,
    controls,
    onSlow,
    onStats,
    onReady,
    zoomRef,
}: SpaceSceneProps) {
    return (
        <>
            <FrameDriver fps={fps} onSlow={onSlow} />
            {zoomRef ? <KeyboardZoom zoomRef={zoomRef} /> : null}
            {onReady ? <FirstFrame onReady={onReady} /> : null}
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

/**
 * Lends the Space's key handler (outside the canvas) a zoom that moves the
 * camera of the default controls: the orbit preset, or an app's own
 * controls with `makeDefault`, within their distance limits.
 */
function KeyboardZoom({ zoomRef }: { zoomRef: { current: ZoomFn | null } }) {
    const getState = useThree((state) => state.get);

    useEffect(() => {
        zoomRef.current = (delta) => {
            const { camera, controls } = getState();
            if (!isZoomableControls(controls)) {
                return false;
            }
            zoomCamera(camera, controls, delta);

            return true;
        };

        return () => {
            zoomRef.current = null;
        };
    }, [getState, zoomRef]);

    return null;
}

/** Tells the Space its canvas is drawing, so the poster can go. */
function FirstFrame({ onReady }: { onReady: () => void }) {
    const done = useRef(false);

    useFrame(() => {
        if (!done.current) {
            done.current = true;
            onReady();
        }
    });

    return null;
}

function StatsProbe({
    onStats,
}: {
    onStats: (stats: RendererStats, selected: string | null) => void;
}) {
    const { selected } = useSelection();
    const lastReport = useRef(0);
    // Steady state only: the first WARMUP_MS of frames are skipped.
    const [frames] = useState(() => createFrameTimes(FRAME_WINDOW, WARMUP_MS));

    // Idle and selected numbers are measured apart, so a new selection
    // starts a new frame window.
    useEffect(() => {
        frames.reset();
    }, [frames, selected]);

    // Runs before the frame renders, so gl.info still holds the last
    // frame's counts. `delta` is the time since the last drawn frame.
    useFrame(({ gl, clock, scene }, delta) => {
        frames.add(delta * 1000);
        const now = clock.elapsedTime;

        if (now - lastReport.current < 0.5) {
            return;
        }

        lastReport.current = now;
        onStats(
            {
                ...readRendererStats(gl.info),
                frameP75Ms: frames.p75(),
                textureBytes: sceneTextureBytes(scene as unknown as ObjectLike),
            },
            selected,
        );
    });

    return null;
}
