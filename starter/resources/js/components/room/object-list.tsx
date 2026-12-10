import { lineText, type ObjectLine } from '../../lib/room-objects';

// The room's objects as a list (room look v2 appendix, section 8). It is
// always in the page, so screen readers can read it and Tab reaches its
// Select button; "List objects" shows it on screen too. Hidden, it still
// shows while something in it has focus, so a keyboard user can see where
// they are. Relative imports, so its test runs without the `@/` alias.

export const OBJECT_LIST_ID = 'room-object-list';

export function ObjectList({
    lines,
    open,
    onSelect,
}: {
    lines: readonly ObjectLine[];
    /** Shown on screen ("List objects" is on); always read either way. */
    open: boolean;
    /** Selects the vessel, as clicking it in the 3D view does. */
    onSelect: (id: number) => void;
}) {
    return (
        <section
            id={OBJECT_LIST_ID}
            aria-labelledby={`${OBJECT_LIST_ID}-heading`}
            className={
                open
                    ? 'rounded-lg border border-input p-3 text-sm'
                    : 'sr-only focus-within:not-sr-only focus-within:rounded-lg focus-within:border focus-within:border-input focus-within:p-3 focus-within:text-sm'
            }
        >
            <h2 id={`${OBJECT_LIST_ID}-heading`} className="font-semibold">
                Studio room
            </h2>
            <ul className="mt-1 flex flex-col gap-1">
                {lines.map((line) => (
                    <li key={line.key} className="flex items-center gap-2">
                        <span>{lineText(line)}</span>
                        {line.kind === 'vessel' ? (
                            <button
                                type="button"
                                aria-label={`Select ${line.label}`}
                                onClick={() => onSelect(line.id)}
                                className="min-h-11 rounded-md border border-input px-3 text-sm font-medium hover:bg-accent"
                            >
                                Select
                            </button>
                        ) : null}
                    </li>
                ))}
            </ul>
        </section>
    );
}
