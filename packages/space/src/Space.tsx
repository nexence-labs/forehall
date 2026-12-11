import { Canvas } from '@react-three/fiber';
import {
    Component,
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
    useSyncExternalStore,
    type CSSProperties,
    type ErrorInfo,
    type KeyboardEvent,
    type ReactNode,
} from 'react';
import { readDeviceFacts } from './device.js';
import { isTypingTarget, keyboardAction, ZOOM_STEP } from './keyboard.js';
import { DevOverlay, type OverlayStats } from './overlay.js';
import {
    defaultRendererPolicy,
    type RendererDecision,
    type RendererPolicy,
} from './policy.js';
import {
    lowerTier,
    type DeviceFacts,
    type Motion,
    type RunningTier,
    type Tier,
    type TierSettings,
} from './quality.js';
import { SpaceScene, type ControlsPreset, type ZoomFn } from './scene.js';
import {
    SelectionProvider,
    useSelectableRegistry,
    useSelection,
} from './selection.js';
import type { RendererStats } from './stats.js';

// The one place a Forehall app mounts a 3D scene. It reads the device, asks
// the renderer policy for canvas or poster, and steps down a tier when frames
// run slow. This is the only file in Forehall that imports R3F's Canvas.

export type SpaceProps = {
    /** The 3D scene: R3F elements, rendered inside the canvas. */
    children: ReactNode;
    /**
     * HTML shown instead of the canvas: on the server, before the device is
     * read, without WebGL2, with reduced motion, when Motion is off, or if
     * the canvas fails to start. It is also the loading shell: it stays over
     * the canvas until the canvas has drawn its first frame.
     */
    poster: ReactNode;
    /** The visitor's Motion choice. Default `full`. */
    motion?: Motion;
    /** Overrides the default renderer policy. */
    policy?: RendererPolicy;
    /** Per-tier pixel ratio and frame rate caps. */
    tierSettings?: Readonly<Record<RunningTier, TierSettings>>;
    /** Device facts to use instead of reading the browser (tests, demos). */
    facts?: DeviceFacts;
    /** Default `orbit`: drag to orbit, click to select. */
    controls?: ControlsPreset;
    camera?: { position?: [number, number, number]; fov?: number };
    /** Shows tier, reason and renderer numbers. Development only. */
    devOverlay?: boolean;
    /** Called whenever the policy decides (start, slow-frame drops). */
    onDecision?: (decision: RendererDecision) => void;
    /**
     * Called once the canvas has drawn its first frame: the scene is on
     * screen and the controls work. Not called when the poster is shown.
     */
    onReady?: () => void;
    /** Accessible name for the scene. */
    label?: string;
    /** What screen readers call the focusable scene. Default `3D room`. */
    roleDescription?: string;
    className?: string;
    style?: CSSProperties;
};

export function Space(props: SpaceProps) {
    return (
        <SelectionProvider>
            <SpaceRoot {...props} />
        </SelectionProvider>
    );
}

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';

// Device facts are read once per page and shared by every Space. They are
// re-read when reduced motion is turned on or off mid-visit.
let deviceFacts: DeviceFacts | null = null;

function currentDeviceFacts(): DeviceFacts {
    deviceFacts ??= readDeviceFacts();

    return deviceFacts;
}

let subscribers = 0;

function sameFacts(a: DeviceFacts, b: DeviceFacts): boolean {
    return (Object.keys(a) as (keyof DeviceFacts)[]).every(
        (key) => a[key] === b[key],
    );
}

/** Re-reads the device; keeps the cached object when nothing changed. */
function refreshDeviceFacts(): void {
    const fresh = readDeviceFacts();

    if (!deviceFacts || !sameFacts(deviceFacts, fresh)) {
        deviceFacts = fresh;
    }
}

function subscribeToDevice(onChange: () => void): () => void {
    // Nothing listened while no Space was mounted, so the cache may be
    // stale (reduced motion turned on on another route). React re-checks
    // the snapshot after subscribing and re-renders if this changed it.
    if (subscribers === 0 && deviceFacts) {
        refreshDeviceFacts();
    }

    subscribers++;

    if (typeof window === 'undefined' || !window.matchMedia) {
        return () => {
            subscribers--;
        };
    }

    const query = window.matchMedia(REDUCED_MOTION);
    const reread = () => {
        refreshDeviceFacts();
        onChange();
    };
    query.addEventListener?.('change', reread);

    return () => {
        subscribers--;
        query.removeEventListener?.('change', reread);
    };
}

const noSubscription = () => () => {};
const serverFacts = () => null;

/**
 * The device facts, or null on the server and while hydrating, so the server
 * and the first client render agree: both show the poster.
 */
function useDeviceFacts(given: DeviceFacts | undefined): DeviceFacts | null {
    return useSyncExternalStore(
        given ? noSubscription : subscribeToDevice,
        given ? () => given : currentDeviceFacts,
        serverFacts,
    );
}

function SpaceRoot({
    children,
    poster,
    motion = 'full',
    policy = defaultRendererPolicy,
    tierSettings,
    facts: givenFacts,
    controls = 'orbit',
    camera,
    devOverlay = false,
    onDecision,
    onReady,
    label,
    roleDescription = '3D room',
    className,
    style,
}: SpaceProps) {
    const { selected, select } = useSelection();
    const registry = useSelectableRegistry();
    const zoomRef = useRef<ZoomFn | null>(null);
    const facts = useDeviceFacts(givenFacts);
    const [capable, setCapable] = useState<Tier | undefined>(undefined);
    const [failed, setFailed] = useState(false);
    const [ready, setReady] = useState(false);
    const [stats, setStats] = useState<OverlayStats>(noStats);
    const onReadyRef = useRef(onReady);

    useEffect(() => {
        onReadyRef.current = onReady;
    }, [onReady]);

    const markReady = useCallback(() => {
        setReady(true);
        onReadyRef.current?.();
    }, []);

    // Idle numbers are kept while an object is selected; clearing the
    // selection drops the selected row.
    const onStats = useCallback(
        (next: RendererStats, selected: string | null) =>
            setStats((current) =>
                selected === null
                    ? { idle: next, selected: null }
                    : {
                          idle: current.idle,
                          selected: { id: selected, stats: next },
                      },
            ),
        [],
    );

    const decision = useMemo<RendererDecision | null>(() => {
        if (!facts) {
            return null;
        }

        if (failed) {
            return {
                kind: 'poster',
                tier: 'still',
                reason: 'The 3D canvas failed to start',
            };
        }

        return policy({ facts, motion, capable, tierSettings });
    }, [facts, failed, policy, motion, capable, tierSettings]);

    useEffect(() => {
        if (decision) {
            onDecision?.(decision);
        }
    }, [decision, onDecision]);

    const onSlow = useCallback(() => {
        if (decision?.kind === 'canvas') {
            setCapable(lowerTier(decision.tier));
        }
    }, [decision]);

    // The room's keys (room look v2, section 5). Tab is never handled, so
    // focus moves on out of the room. Keys typed into form fields, and
    // browser shortcuts (Ctrl, Cmd or Alt held), are left alone.
    const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
        if (
            event.defaultPrevented ||
            event.altKey ||
            event.ctrlKey ||
            event.metaKey ||
            isTypingTarget(event.target)
        ) {
            return;
        }

        const onRoom = event.target === event.currentTarget;

        switch (keyboardAction(event.key)) {
            case 'activate': {
                // A button or link inside the Space handles its own Enter.
                if (!onRoom) {
                    return;
                }
                const id = selected ?? registry.first();
                if (id !== null) {
                    event.preventDefault();
                    select(id);
                }
                return;
            }
            case 'clear-selection':
                if (selected !== null) {
                    select(null);
                } else if (onRoom) {
                    event.currentTarget.blur();
                }
                return;
            case 'zoom-in':
            case 'zoom-out':
                if (
                    zoomRef.current?.(
                        event.key === '-' ? ZOOM_STEP : -ZOOM_STEP,
                    )
                ) {
                    event.preventDefault();
                }
                return;
            default:
                return;
        }
    };

    const canvas = decision?.kind === 'canvas' ? decision : null;

    return (
        <div
            className={className}
            style={{
                position: 'relative',
                width: '100%',
                height: '100%',
                ...style,
            }}
            data-forehall-space=""
            data-tier={decision?.tier ?? 'pending'}
            role="group"
            aria-roledescription={roleDescription}
            aria-label={label}
            tabIndex={canvas ? 0 : undefined}
            onKeyDown={canvas ? onKeyDown : undefined}
        >
            {canvas ? (
                <CanvasBoundary onError={() => setFailed(true)}>
                    <Canvas
                        frameloop="never"
                        dpr={[1, canvas.settings.dpr]}
                        gl={{
                            antialias: canvas.tier !== 'lite',
                            powerPreference: 'high-performance',
                        }}
                        camera={{
                            position: camera?.position ?? [3, 2, 4],
                            fov: camera?.fov ?? 50,
                        }}
                        onPointerMissed={() => select(null)}
                    >
                        <SpaceScene
                            fps={canvas.settings.fps}
                            controls={controls}
                            onSlow={onSlow}
                            onStats={devOverlay ? onStats : undefined}
                            onReady={markReady}
                            zoomRef={zoomRef}
                        >
                            {children}
                        </SpaceScene>
                    </Canvas>
                </CanvasBoundary>
            ) : null}
            {canvas && !ready ? (
                // The loading shell: the poster stays over the canvas while
                // WebGL starts and the scene builds.
                <div
                    data-forehall-poster=""
                    data-loading=""
                    style={{ position: 'absolute', inset: 0 }}
                >
                    {poster}
                </div>
            ) : null}
            {canvas ? null : (
                <div
                    data-forehall-poster=""
                    style={{ width: '100%', height: '100%' }}
                >
                    {poster}
                </div>
            )}
            {devOverlay ? (
                <DevOverlay
                    decision={decision}
                    stats={canvas && ready ? stats : null}
                />
            ) : null}
        </div>
    );
}

const noStats: OverlayStats = { idle: null, selected: null };

/** Turns a canvas that can't start (no context, lost GPU) into the poster. */
class CanvasBoundary extends Component<
    { children: ReactNode; onError: () => void },
    { failed: boolean }
> {
    override state = { failed: false };

    static getDerivedStateFromError() {
        return { failed: true };
    }

    override componentDidCatch(error: Error, info: ErrorInfo) {
        this.props.onError();

        if (typeof console !== 'undefined') {
            console.warn(
                '[forehall] The 3D canvas failed to start.',
                error,
                info,
            );
        }
    }

    override render() {
        return this.state.failed ? null : this.props.children;
    }
}
