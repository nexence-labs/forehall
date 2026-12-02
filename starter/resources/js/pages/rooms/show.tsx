import { show } from '@/routes/forehall/rooms';
import {
    readDeviceFacts,
    Selectable,
    Space,
    useSelection,
    type DeviceFacts,
} from '@forehall/space';
import { Head } from '@inertiajs/react';
import { useState } from 'react';

type Vector = [number, number, number];

type RoomObject = {
    id: number;
    name: string;
    transform: { position: Vector; rotation: Vector; scale: Vector };
};

type Props = {
    room: { slug: string; name: string };
    objects: RoomObject[];
};

/**
 * Query options for checking the room by hand:
 *   ?webgl=off   behave as if the device has no WebGL2 (shows the poster)
 *   ?overlay=1   show the dev overlay: tier, draw calls and triangles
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
function RoomPoster({ room, objects }: Props) {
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

function RoomItem({ object }: { object: RoomObject }) {
    const { selected } = useSelection();
    const id = String(object.id);
    const { position, rotation, scale } = object.transform;

    return (
        <Selectable id={id}>
            <mesh
                name={object.name}
                position={position}
                rotation={rotation}
                scale={scale}
            >
                <boxGeometry args={[1, 1, 1]} />
                <meshStandardMaterial
                    color={selected === id ? '#d9a441' : '#8a8f98'}
                />
            </mesh>
        </Selectable>
    );
}

export default function ShowRoom({ room, objects }: Props) {
    const [query] = useState(readQuery);
    // The controls hint only makes sense while the 3D canvas runs.
    const [showingCanvas, setShowingCanvas] = useState(false);

    return (
        <>
            <Head title={room.name} />
            <div className="flex h-full flex-1 flex-col gap-4 p-4">
                <div className="relative h-[70vh] min-h-80 overflow-hidden rounded-xl border border-sidebar-border/70 dark:border-sidebar-border">
                    <Space
                        label={`${room.name}, a 3D room`}
                        poster={<RoomPoster room={room} objects={objects} />}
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
                        {objects.map((object) => (
                            <RoomItem key={object.id} object={object} />
                        ))}
                    </Space>
                </div>
                {showingCanvas ? (
                    <p className="text-sm text-muted-foreground">
                        Drag to look around. Click an object to select it; click
                        empty space or press Escape to clear.
                    </p>
                ) : null}
            </div>
        </>
    );
}

ShowRoom.layout = (props: Props) => ({
    breadcrumbs: [{ title: props.room.name, href: show(props.room.slug) }],
});
