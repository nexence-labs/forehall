import { withSaveDataConsent } from '@/lib/save-data-consent';
import {
    clampToFloor,
    DEFAULT_PLINTH,
    floorBounds,
    STUDIO_CAMERA,
} from '@/lib/studio-geometry';
import { StudioControls, StudioPiece, StudioRoom } from '@/rooms/default';
import type { Transform } from '@forehall/presence';
import {
    defaultRendererPolicy,
    Selectable,
    Space,
    useSelection,
    type RendererDecision,
} from '@forehall/space';
import { useThree, type ThreeEvent } from '@react-three/fiber';
import { useRef, type ReactNode } from 'react';
import { Plane, Vector3 } from 'three';
import type { PosterObject } from './room-poster';

// The room's 3D view. This module, and everything it imports (three.js,
// R3F, drei, @forehall/space), is the lazy chunk: the room page imports it
// with import(), after its shell has painted. Nothing outside the 3D view
// may import it statically, or three.js lands back in the shell.

/** The default policy, except that Save-Data doesn't hold the poster. */
const saveDataConsentPolicy = withSaveDataConsent(defaultRendererPolicy);

/**
 * Each plinth stays on the studio's flat floor, off the cove: saved
 * positions are clamped when shown, and dragging clamps too.
 */
const FLOOR = floorBounds(DEFAULT_PLINTH.radius);

type Drag = { plane: Plane; offset: Vector3; pointerId: number };

export type DragHandlers = {
    onDragStart: (id: number) => void;
    onDrag: (id: number, transform: Transform) => void;
    onDrop: (id: number) => void;
};

/**
 * One object, shown as a plinth with the vessel on it: click to select,
 * drag to move it across the floor. Orbiting pauses while dragging. Pointer
 * events cover mouse, pen and touch.
 */
function RoomItem({
    id,
    name,
    transform,
    onDragStart,
    onDrag,
    onDrop,
}: PosterObject & DragHandlers) {
    const { selected } = useSelection();
    const getState = useThree((state) => state.get);
    const drag = useRef<Drag | null>(null);
    const key = String(id);
    const { rotation, scale } = transform;
    // A position saved by the older, larger room can be off the floor or
    // behind the wall: show it on the floor. The next drag saves it there.
    const position = clampToFloor(transform.position, FLOOR);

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
            <group
                name={name}
                position={position}
                rotation={rotation}
                scale={scale}
                onPointerDown={(event) => {
                    event.stopPropagation();
                    const plane = new Plane(new Vector3(0, 1, 0), -position[1]);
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
                        offset: new Vector3(...position).sub(start),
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
                        position: clampToFloor(
                            [point.x, position[1], point.z],
                            FLOOR,
                        ),
                        rotation,
                        scale,
                    });
                }}
                onPointerUp={end}
                onPointerCancel={end}
            >
                <StudioPiece selected={selected === key} />
            </group>
        </Selectable>
    );
}

export type RoomCanvasProps = DragHandlers & {
    label: string;
    /** Shown by Space while the canvas starts, and if it can't. */
    poster: ReactNode;
    objects: PosterObject[];
    overlay: boolean;
    /**
     * The visitor clicked "Load the 3D view": Save-Data no longer holds the
     * poster. Other checks still apply.
     */
    consented: boolean;
    onDecision: (decision: RendererDecision) => void;
    /** The first frame is drawn: the room is visible and orbit works. */
    onReady: () => void;
};

export default function RoomCanvas({
    label,
    poster,
    objects,
    overlay,
    consented,
    onDecision,
    onReady,
    onDragStart,
    onDrag,
    onDrop,
}: RoomCanvasProps) {
    return (
        <Space
            label={label}
            poster={poster}
            devOverlay={overlay}
            policy={consented ? saveDataConsentPolicy : undefined}
            onDecision={onDecision}
            onReady={onReady}
            controls="none"
            camera={STUDIO_CAMERA}
        >
            <StudioControls />
            {/* The floor is at y 0: an object's position is the foot of
                its plinth. */}
            <StudioRoom>
                {objects.map((object) => (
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
            </StudioRoom>
        </Space>
    );
}
