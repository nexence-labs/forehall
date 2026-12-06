import { parseSavedColour, type SavedColour } from '@/lib/vessel-colours';
import { xsrfToken } from '@/lib/xsrf';
import { colour as colourRoute } from '@/routes/forehall/rooms/objects';
import type { PaletteToken } from '@forehall/presence';

export type { SavedColour };

/**
 * Saves a colour change. The socket id leaves this browser out of the
 * broadcast, since it already shows the change. Throws when the server
 * refuses it.
 */
export async function colourObject(
    room: string,
    objectId: number,
    colour: PaletteToken,
    socketId: string | undefined,
): Promise<SavedColour> {
    const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
        'X-XSRF-TOKEN': xsrfToken(),
    };

    if (socketId) {
        headers['X-Socket-ID'] = socketId;
    }

    const response = await fetch(colourRoute({ room, object: objectId }).url, {
        method: 'PUT',
        credentials: 'same-origin',
        headers,
        body: JSON.stringify({ colour }),
    });

    if (!response.ok) {
        throw new Error(
            response.status === 429
                ? 'Too many changes at once. Wait a moment and try again.'
                : `The colour wasn't saved (HTTP ${response.status}).`,
        );
    }

    const saved = parseSavedColour(await response.json());

    if (saved === null) {
        throw new Error(
            "The server's reply to the colour change wasn't understood.",
        );
    }

    return saved;
}
