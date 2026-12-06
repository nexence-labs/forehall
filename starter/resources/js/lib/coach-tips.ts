// The three-step coach card (room look v2 appendix, section 7). The copy is
// the appendix's, except where it named keyboard controls the room doesn't
// have in 0.1 (Tab and Enter to select, + and − to zoom): it names the
// controls that work instead, and the "Make it yours" button for keyboards. Only "the visitor is done with the tips" is
// remembered, in this browser's localStorage; nothing goes to the server.

export const TIPS_STORAGE_KEY = 'forehall.tips.v1';

export type TipStep = 1 | 2 | 3;

export const TIP_STEPS: Record<TipStep, { heading: string; body: string }> = {
    1: {
        heading: 'Look around',
        body: 'Drag to turn the room. Scroll or pinch to zoom.',
    },
    2: {
        heading: 'Pick the vessel',
        body: 'Click or tap the vessel on the plinth. With a keyboard, use the Make it yours button above the room.',
    },
    3: {
        heading: 'Make it yours',
        body: 'Choose a colour in the panel. If presence is on and others are here, they may see the change.',
    },
};

/** Where the card is: waiting to appear, on a step, or put away. */
export type Tips =
    { kind: 'waiting' } | { kind: 'step'; step: TipStep } | { kind: 'done' };

export type TipsEvent =
    | { type: 'show' }
    // picked: the vessel is already selected, or its colour panel is open.
    | { type: 'next'; picked?: boolean }
    | { type: 'back' }
    | { type: 'skip' }
    | { type: 'vessel-selected' }
    | { type: 'colour-chosen' };

/**
 * The next state. "show" starts the card (on a timer, or from "Show tips");
 * selecting the vessel finishes step 2 and choosing a colour finishes step 3,
 * as the appendix says. Other events outside their step change nothing.
 */
export function nextTips(tips: Tips, event: TipsEvent): Tips {
    if (event.type === 'show') {
        return { kind: 'step', step: 1 };
    }

    if (tips.kind !== 'step') {
        return tips;
    }

    switch (event.type) {
        case 'next':
            if (tips.step === 3) {
                return { kind: 'done' };
            }
            // Step 2 asks for the vessel to be picked. If it already is,
            // that step is done: go on to step 3 rather than ask for a
            // selection that can't change. (Back still shows step 2.)
            if (tips.step === 1 && event.picked === true) {
                return { kind: 'step', step: 3 };
            }
            return { kind: 'step', step: (tips.step + 1) as TipStep };
        case 'back':
            return tips.step === 1
                ? tips
                : { kind: 'step', step: (tips.step - 1) as TipStep };
        case 'skip':
            return { kind: 'done' };
        case 'vessel-selected':
            return tips.step === 2 ? { kind: 'step', step: 3 } : tips;
        case 'colour-chosen':
            return tips.step === 3 ? { kind: 'done' } : tips;
    }
}

type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem'>;

/** Whether this browser has finished or skipped the tips. */
export function tipsDone(storage: Storage | undefined): boolean {
    try {
        return storage?.getItem(TIPS_STORAGE_KEY) === 'done';
    } catch {
        // Storage can throw (blocked cookies, private modes): show the tips.
        return false;
    }
}

/** Remembers that the tips are done, if this browser lets us. */
export function rememberTipsDone(storage: Storage | undefined): void {
    try {
        storage?.setItem(TIPS_STORAGE_KEY, 'done');
    } catch {
        // Nothing to do: the card simply comes back on the next visit.
    }
}
