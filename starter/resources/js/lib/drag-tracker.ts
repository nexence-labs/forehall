/**
 * Keeps track of drags per object, so a save that finishes late only
 * clears its own drag. Each drag gets a token. A drag becomes the object's
 * latest only once it actually moves it, so a click never takes over from
 * a save still in flight.
 */
export type DragTracker<T> = {
    /** A drag (or a click) starts. Returns its token. */
    start(id: number): number;
    /** The drag moved the object to `value`. */
    move(id: number, value: T): void;
    /**
     * The drag ends. Returns its token and where it moved the object, or
     * null when it didn't move (a click), so there is nothing to save.
     */
    end(id: number): { token: number; value: T } | null;
    /** Whether `token` is still the object's latest drag. */
    isLatest(id: number, token: number): boolean;
    /** Forget the drag once its save is done; false if a newer one moved it. */
    finish(id: number, token: number): boolean;
};

type Active<T> = { token: number; moved: boolean; value?: T };

export function createDragTracker<T>(): DragTracker<T> {
    let next = 0;
    const latest = new Map<number, number>();
    const active = new Map<number, Active<T>>();

    return {
        start(id) {
            next += 1;
            active.set(id, { token: next, moved: false });
            return next;
        },
        move(id, value) {
            const drag = active.get(id);
            if (drag === undefined) {
                return;
            }
            drag.value = value;
            if (!drag.moved) {
                drag.moved = true;
                latest.set(id, drag.token);
            }
        },
        end(id) {
            const drag = active.get(id);
            active.delete(id);
            if (drag === undefined || !drag.moved) {
                return null;
            }
            return { token: drag.token, value: drag.value as T };
        },
        isLatest(id, token) {
            return latest.get(id) === token;
        },
        finish(id, token) {
            if (latest.get(id) !== token) {
                return false;
            }
            latest.delete(id);
            return true;
        },
    };
}
