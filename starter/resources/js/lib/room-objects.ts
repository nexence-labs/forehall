import type { PaletteToken } from '@forehall/presence';
import type { SignatureChoice } from './room-signature';
import { swatchFor } from './vessel-colours';

// The room as text (room look v2 appendix, section 8): the list a screen
// reader or keyboard user reads instead of the 3D view, and the line the
// live region says when the room has loaded. Plain data, so it can be
// tested without a page or a canvas.

export type ObjectLine =
    | {
          kind: 'vessel';
          key: string;
          /** The room object the Select button selects. */
          id: number;
          label: string;
          colour: string;
      }
    | { kind: 'decorative'; key: string; label: string; note: string };

/** What one line says, without its Select button. */
export function lineText(line: ObjectLine): string {
    return line.kind === 'vessel'
        ? `${line.label}: selectable. Colour: ${line.colour}.`
        : `${line.label}: ${line.note}.`;
}

/**
 * One vessel line (selectable, with its colour) and one plinth line
 * (decorative) for each room object, then the arch when the signature is
 * the arch. A custom signature piece has no name to list, so it is left
 * out. With more than one object, each line names its object.
 */
export function objectLines(
    objects: readonly { id: number; name: string; colour: PaletteToken }[],
    signature: SignatureChoice['kind'],
): ObjectLine[] {
    const named = objects.length > 1;
    const lines: ObjectLine[] = objects.flatMap((object) => {
        const of = named ? ` (${object.name})` : '';

        return [
            {
                kind: 'vessel',
                key: `vessel-${object.id}`,
                id: object.id,
                label: `Vessel${of}`,
                colour: swatchFor(object.colour).label,
            },
            {
                kind: 'decorative',
                key: `plinth-${object.id}`,
                label: `Plinth${of}`,
                note: 'decorative',
            },
        ];
    });

    if (signature === 'arch') {
        lines.push({
            kind: 'decorative',
            key: 'arch',
            label: 'Arch',
            note: 'decorative signature',
        });
    }

    return lines;
}

/** What the live region says once the room has loaded. */
export function loadAnnouncement(count: number): string {
    const objects = count === 1 ? '1 object' : `${count} objects`;

    return `Studio room loaded. ${objects}. Press ? for keyboard help.`;
}

/**
 * Says the load announcement the first time it is called and never again,
 * so a re-render or a second "settled" doesn't repeat it.
 */
export function createLoadAnnouncement(
    announce: (message: string) => void,
): (count: number) => void {
    let said = false;

    return (count) => {
        if (said) {
            return;
        }
        said = true;
        announce(loadAnnouncement(count));
    };
}
