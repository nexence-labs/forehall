import { Button } from '@/components/ui/button';
import { holdNotice, type Hold } from '@/lib/room-gate';
import type { Transform, Vector } from '@forehall/presence';

// The room's poster: a still image of the room (files under public/rooms,
// light and dark, cached like any asset) with the room as text over it. It
// is what paints first, stays while the 3D chunk loads, and is all a device
// gets when the 3D view is held. It imports nothing from three.js.

export type PosterObject = { id: number; name: string; transform: Transform };

function formatVector([x, y, z]: Vector): string {
    return [x, y, z].map((n) => Number(n.toFixed(2))).join(', ');
}

export function RoomPoster({
    name,
    objects,
    hold,
    onLoad,
}: {
    name: string;
    objects: PosterObject[];
    /** Why the 3D view is held; null while it loads. */
    hold: Hold | null;
    /** The click-to-load button, for holds that offer one. */
    onLoad?: () => void;
}) {
    const notice = holdNotice(hold);

    return (
        <div className="relative h-full w-full overflow-hidden">
            <img
                src="/rooms/poster-light.svg"
                alt=""
                fetchPriority="high"
                className="absolute inset-0 h-full w-full object-cover dark:hidden"
            />
            <img
                src="/rooms/poster-dark.svg"
                alt=""
                className="absolute inset-0 hidden h-full w-full object-cover dark:block"
            />
            <div className="relative flex h-full flex-col justify-end gap-2 p-6">
                <div className="max-w-md rounded-lg bg-background/85 p-4 shadow-sm backdrop-blur-sm">
                    <h2 className="text-lg font-semibold">{name}</h2>
                    <p className="text-sm text-muted-foreground" role="status">
                        {notice.text} Here is what is in the room.
                    </p>
                    <ul className="mt-2 list-disc pl-5 text-sm">
                        {objects.map((object) => (
                            <li key={object.id}>
                                {object.name}, at{' '}
                                {formatVector(object.transform.position)}
                            </li>
                        ))}
                    </ul>
                    {notice.action !== null && onLoad ? (
                        <Button
                            type="button"
                            size="sm"
                            className="mt-3"
                            onClick={onLoad}
                        >
                            {notice.action === 'reload'
                                ? 'Reload the page'
                                : 'Load the 3D view'}
                        </Button>
                    ) : null}
                </div>
            </div>
        </div>
    );
}
