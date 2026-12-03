import { createDragTracker } from '@/lib/drag-tracker';
import { getEcho } from '@/lib/echo';
import { moveObject, type SavedMove } from '@/lib/move-object';
import { createSaveQueue } from '@/lib/save-queue';
import { show } from '@/routes/forehall/rooms';
import {
    useRoomPresence,
    type Member,
    type PresenceState,
    type Transform,
    type Vector,
} from '@forehall/presence';
import {
    readDeviceFacts,
    Selectable,
    Space,
    useSelection,
    type DeviceFacts,
} from '@forehall/space';
import { Head, router } from '@inertiajs/react';
import { useThree, type ThreeEvent } from '@react-three/fiber';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Plane, Vector3 } from 'three';

type RoomObject = {
    id: number;
    name: string;
    transform: Transform;
    revision: number;
};

type Props = {
    room: { slug: string; name: string };
    objects: RoomObject[];
};

/** How long another client's drag preview stays without an update. */
const PREVIEW_TTL_MS = 3000;

/** Dragging keeps objects on the floor grid (10 by 10, centred). */
const FLOOR_HALF = 4.5;

/**
 * Query options for checking the room by hand:
 *   ?webgl=off   behave as if the device has no WebGL2 (shows the poster)
 *   ?overlay=1   show the dev overlay: tier, draw calls, triangles and the
 *                p75 frame time
 */
function readQuery(): { facts?: DeviceFacts; overlay: boolean } {
    if (typeof window === 'undefined') {
        return { overlay: false };
    }

    const params = new URLSearchParams(window.location.search);

    return {
        facts:
            params.get('webgl') === 'off'
                ? { ...readDeviceFacts(), webgl2: false }
                : undefined,
        overlay: params.get('overlay') === '1',
    };
}

function formatVector([x, y, z]: Vector): string {
    return [x, y, z].map((n) => Number(n.toFixed(2))).join(', ');
}

/** Shown instead of the canvas: the room as text, for every device. */
function RoomPoster({
    room,
    objects,
}: {
    room: Props['room'];
    objects: Array<{ id: number; name: string; transform: Transform }>;
}) {
    return (
        <div className="flex h-full flex-col justify-center gap-3 p-6">
            <h2 className="text-lg font-semibold">{room.name}</h2>
            <p className="text-sm text-muted-foreground">
                The 3D view isn&apos;t running on this device. Here is what is
                in the room.
            </p>
            <ul className="list-disc pl-5 text-sm">
                {objects.map((object) => (
                    <li key={object.id}>
                        {object.name}, at{' '}
                        {formatVector(object.transform.position)}
                    </li>
                ))}
            </ul>
        </div>
    );
}

function clampToFloor(n: number): number {
    return Math.min(FLOOR_HALF, Math.max(-FLOOR_HALF, n));
}

type Drag = { plane: Plane; offset: Vector3; pointerId: number };

/**
 * One object: click to select, drag to move it across the floor. Orbiting
 * pauses while dragging. Pointer events cover mouse, pen and touch.
 */
function RoomItem({
    id,
    name,
    transform,
    onDragStart,
    onDrag,
    onDrop,
}: {
    id: number;
    name: string;
    transform: Transform;
    onDragStart: (id: number) => void;
    onDrag: (id: number, transform: Transform) => void;
    onDrop: (id: number) => void;
}) {
    const { selected } = useSelection();
    const getState = useThree((state) => state.get);
    const drag = useRef<Drag | null>(null);
    const key = String(id);
    const { position, rotation, scale } = transform;

    const setOrbit = (enabled: boolean) => {
        const controls = getState().controls as { enabled?: boolean } | null;
        if (controls) {
            controls.enabled = enabled;
        }
    };

    const hit = (event: ThreeEvent<PointerEvent>, plane: Plane) =>
        event.ray.intersectPlane(plane, new Vector3());

    const end = (event: ThreeEvent<PointerEvent>) => {
        if (drag.current?.pointerId !== event.pointerId) {
            return;
        }

        drag.current = null;
        setOrbit(true);
        onDrop(id);
    };

    return (
        <Selectable id={key}>
            <mesh
                name={name}
                position={position}
                rotation={rotation}
                scale={scale}
                onPointerDown={(event) => {
                    event.stopPropagation();
                    const plane = new Plane(
                        new Vector3(0, 1, 0),
                        -transform.position[1],
                    );
                    const start = hit(event, plane);
                    if (start === null) {
                        return;
                    }
                    (
                        event.target as unknown as {
                            setPointerCapture(id: number): void;
                        }
                    ).setPointerCapture(event.pointerId);
                    drag.current = {
                        plane,
                        offset: new Vector3(...transform.position).sub(start),
                        pointerId: event.pointerId,
                    };
                    setOrbit(false);
                    onDragStart(id);
                }}
                onPointerMove={(event) => {
                    const current = drag.current;
                    if (current?.pointerId !== event.pointerId) {
                        return;
                    }
                    const point = hit(event, current.plane);
                    if (point === null) {
                        return;
                    }
                    point.add(current.offset);
                    onDrag(id, {
                        position: [
                            clampToFloor(point.x),
                            transform.position[1],
                            clampToFloor(point.z),
                        ],
                        rotation,
                        scale,
                    });
                }}
                onPointerUp={end}
                onPointerCancel={end}
            >
                <boxGeometry args={[1, 1, 1]} />
                <meshStandardMaterial
                    color={selected === key ? '#d9a441' : '#8a8f98'}
                />
            </mesh>
        </Selectable>
    );
}

function PresenceBar({
    state,
    members,
    error,
}: {
    state: PresenceState;
    members: Member[];
    error: string | null;
}) {
    return (
        <div className="flex flex-col gap-2 text-sm">
            {state === 'offline' ? (
                <div
                    role="status"
                    className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-amber-900 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-100"
                >
                    Presence is offline: you&apos;re in the room on your own.
                    You can still move things and your moves are saved; others
                    see them when they next load the room. Reconnecting in the
                    background.
                </div>
            ) : null}
            {state === 'online' ? (
                <p className="text-muted-foreground">
                    {members.length === 1
                        ? 'Only you are here.'
                        : `${members.length} people here: ${members.map((m) => m.name ?? m.label).join(', ')}.`}
                </p>
            ) : null}
            {error !== null ? (
                <p role="alert" className="text-destructive">
                    {error}
                </p>
            ) : null}
        </div>
    );
}

type Saved = { transform: Transform; revision: number };
type Pending = {
    transform: Transform;
    socketId: () => string | undefined;
};

export default function ShowRoom({ room, objects }: Props) {
    const [query] = useState(readQuery);
    const [echo] = useState(getEcho);
    // The controls hint only makes sense while the 3D canvas runs.
    const [showingCanvas, setShowingCanvas] = useState(false);
    const [error, setError] = useState<string | null>(null);

    // What is shown for each object, most specific first: this browser's
    // drag, another client's drag preview, the newest saved move this page
    // has seen, then the page's props.
    const [ownDrag, setOwnDrag] = useState<Map<number, Transform>>(new Map());
    const [previews, setPreviews] = useState<Map<number, Transform>>(new Map());
    const [saved, setSaved] = useState<Map<number, Saved>>(new Map());
    const dragging = useRef<number | null>(null);
    const [drags] = useState(() => createDragTracker<Transform>());
    const previewTimers = useRef(new Map<number, number>());

    const dropPreview = useCallback((id: number) => {
        window.clearTimeout(previewTimers.current.get(id));
        previewTimers.current.delete(id);
        setPreviews((current) => {
            if (!current.has(id)) {
                return current;
            }
            const next = new Map(current);
            next.delete(id);
            return next;
        });
    }, []);

    const applySaved = useCallback(
        (id: number, move: Saved) => {
            setSaved((current) => new Map(current).set(id, move));
            dropPreview(id);
        },
        [dropPreview],
    );

    const { state, members, presence } = useRoomPresence({
        echo,
        channel: `forehall.rooms.${room.slug}`,
        onMove: (move) =>
            applySaved(move.objectId, {
                transform: move.transform,
                revision: move.revision,
            }),
        onPreview: (preview) => {
            if (dragging.current === preview.objectId) {
                return; // This browser's own drag wins locally.
            }
            setPreviews((current) =>
                new Map(current).set(preview.objectId, preview.transform),
            );
            window.clearTimeout(previewTimers.current.get(preview.objectId));
            previewTimers.current.set(
                preview.objectId,
                window.setTimeout(
                    () => dropPreview(preview.objectId),
                    PREVIEW_TTL_MS,
                ),
            );
        },
        onResync: () => {
            for (const id of [...previewTimers.current.keys()]) {
                dropPreview(id);
            }
            router.reload({ only: ['objects'] });
        },
    });

    // One save in flight per object, so the server numbers this browser's
    // drags in the order they happened. The socket id is read when a save
    // actually goes out.
    const [saves] = useState(() =>
        createSaveQueue<Pending, SavedMove>((id, pending) =>
            moveObject(room.slug, id, pending.transform, pending.socketId()),
        ),
    );

    // Every load of the props (first visit or a resync) tells presence which
    // revisions this page holds.
    useEffect(() => {
        presence?.seed(objects);
    }, [presence, objects]);

    useEffect(() => {
        const timers = previewTimers.current;
        return () => {
            for (const timer of timers.values()) {
                window.clearTimeout(timer);
            }
        };
    }, []);

    const shown = objects.map((object) => {
        const newer = saved.get(object.id);
        const base =
            newer !== undefined && newer.revision > object.revision
                ? newer.transform
                : object.transform;

        return {
            id: object.id,
            name: object.name,
            transform:
                ownDrag.get(object.id) ?? previews.get(object.id) ?? base,
        };
    });

    const onDragStart = (id: number) => {
        dragging.current = id;
        drags.start(id);
        setError(null);
        dropPreview(id);
    };

    const onDrag = (id: number, transform: Transform) => {
        drags.move(id, transform);
        setOwnDrag((current) => new Map(current).set(id, transform));
        presence?.sendPreview(id, transform);
    };

    const onDrop = (id: number) => {
        dragging.current = null;
        presence?.cancelPreview(id);
        const ended = drags.end(id);

        if (ended === null) {
            return; // A click, not a drag.
        }

        // Only this drag's own save may clear what it shows: a newer drag
        // of the same object may have started while it was in flight.
        const clear = () => {
            if (!drags.finish(id, ended.token)) {
                return;
            }
            setOwnDrag((current) => {
                const next = new Map(current);
                next.delete(id);
                return next;
            });
        };

        saves
            .save(id, {
                transform: ended.value,
                socketId: () => presence?.socketId(),
            })
            .then((move) => {
                if (move === null) {
                    return; // A newer drag of this object replaced it.
                }
                if (
                    presence === null ||
                    presence.acceptMove({
                        objectId: move.id,
                        transform: move.transform,
                        revision: move.revision,
                        sender: null,
                    })
                ) {
                    applySaved(move.id, {
                        transform: move.transform,
                        revision: move.revision,
                    });
                }
            })
            .catch((reason: unknown) => {
                setError(
                    reason instanceof Error
                        ? reason.message
                        : "The move wasn't saved.",
                );
            })
            .finally(clear);
    };

    return (
        <>
            <Head title={room.name} />
            <div className="flex h-full flex-1 flex-col gap-4 p-4">
                <PresenceBar state={state} members={members} error={error} />
                <div className="relative h-[70vh] min-h-80 overflow-hidden rounded-xl border border-sidebar-border/70 dark:border-sidebar-border">
                    <Space
                        label={`${room.name}, a 3D room`}
                        poster={<RoomPoster room={room} objects={shown} />}
                        facts={query.facts}
                        devOverlay={query.overlay}
                        onDecision={(decision) =>
                            setShowingCanvas(decision.kind === 'canvas')
                        }
                    >
                        <ambientLight intensity={0.6} />
                        <directionalLight
                            position={[4, 6, 3]}
                            intensity={1.2}
                        />
                        {/* The floor sits half a unit down, so a unit cube
                            at the origin rests on it. */}
                        <gridHelper
                            args={[10, 10, '#9ca3af', '#d1d5db']}
                            position={[0, -0.5, 0]}
                        />
                        {shown.map((object) => (
                            <RoomItem
                                key={object.id}
                                id={object.id}
                                name={object.name}
                                transform={object.transform}
                                onDragStart={onDragStart}
                                onDrag={onDrag}
                                onDrop={onDrop}
                            />
                        ))}
                    </Space>
                </div>
                {showingCanvas ? (
                    <p className="text-sm text-muted-foreground">
                        Drag the cube to move it; everyone in the room sees the
                        move. Drag empty space to look around. Click an object
                        to select it; click empty space or press Escape to
                        clear.
                    </p>
                ) : null}
            </div>
        </>
    );
}

ShowRoom.layout = (props: Props) => ({
    breadcrumbs: [{ title: props.room.name, href: show(props.room.slug) }],
});
