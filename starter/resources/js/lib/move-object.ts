import { xsrfToken } from '@/lib/echo';
import { move } from '@/routes/forehall/rooms/objects';
import { parseTransform, type Transform } from '@forehall/presence';

export type SavedMove = { id: number; transform: Transform; revision: number };

/**
 * Saves a move. The socket id leaves this browser out of the broadcast,
 * since it already shows the move. Throws when the server refuses it.
 */
export async function moveObject(
    room: string,
    objectId: number,
    transform: Transform,
    socketId: string | undefined,
): Promise<SavedMove> {
    const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
        'X-XSRF-TOKEN': xsrfToken(),
    };

    if (socketId) {
        headers['X-Socket-ID'] = socketId;
    }

    const response = await fetch(move({ room, object: objectId }).url, {
        method: 'PUT',
        credentials: 'same-origin',
        headers,
        body: JSON.stringify({ transform }),
    });

    if (!response.ok) {
        throw new Error(
            response.status === 429
                ? 'Too many moves at once. Wait a moment and try again.'
                : `The move wasn't saved (HTTP ${response.status}).`,
        );
    }

    const body: unknown = await response.json();
    const object = (body as { object?: Record<string, unknown> }).object;
    const saved = parseTransform(object?.transform);

    if (
        typeof object?.id !== 'number' ||
        typeof object.revision !== 'number' ||
        saved === null
    ) {
        throw new Error("The server's reply to the move wasn't understood.");
    }

    return { id: object.id, transform: saved, revision: object.revision };
}
