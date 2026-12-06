// What the room's one polite live region says (room look v2 appendix,
// section 8): one message at a time, the newest replacing the last, and the
// same message not repeated within two seconds.

export const REPEAT_WINDOW_MS = 2000;

export type Announcer = {
    /** The text to put in the live region, or null to leave it as it is. */
    announce(message: string): string | null;
};

export function createAnnouncer(now: () => number = Date.now): Announcer {
    let last: { message: string; at: number } | null = null;

    return {
        announce(message) {
            const at = now();

            if (
                last !== null &&
                last.message === message &&
                at - last.at < REPEAT_WINDOW_MS
            ) {
                return null;
            }

            last = { message, at };

            return message;
        },
    };
}
