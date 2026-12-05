import { roomLook } from '@/forehall.config';
import { ON_ACCENT } from '@/lib/room-palette';
import { swatchFor, VESSEL_SWATCHES } from '@/lib/vessel-colours';
import type { PaletteToken } from '@forehall/presence';
import { Check, X } from 'lucide-react';
import { useRef, type CSSProperties, type KeyboardEvent } from 'react';

// The "Make it yours" panel (room look v2 appendix, section 7): the vessel's
// six colours, a reset, and a closed "For developers" note. Right side on
// desktop, a bottom sheet on small screens, always on an opaque surface,
// never over-promising: it says nothing about saving or syncing.

/** The accent pair as CSS variables, so `dark:` can pick the right one. */
const accentVars = {
    '--room-accent-light': roomLook.accent.light,
    '--room-accent-dark': roomLook.accent.dark,
    '--room-on-accent-light': ON_ACCENT.light,
    '--room-on-accent-dark': ON_ACCENT.dark,
} as CSSProperties;

const focusRing =
    'outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[var(--room-accent-light)] focus-visible:ring-offset-white dark:focus-visible:ring-[var(--room-accent-dark)] dark:focus-visible:ring-offset-[#14151A]';

export type ColourPanelProps = {
    colour: PaletteToken;
    onChoose: (colour: PaletteToken) => void;
    onClose: () => void;
};

export function ColourPanel({ colour, onChoose, onClose }: ColourPanelProps) {
    const swatches = useRef<Array<HTMLButtonElement | null>>([]);
    const current = VESSEL_SWATCHES.findIndex((s) => s.token === colour);

    // A radio group: arrow keys move and choose, Tab leaves the group.
    const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
        const step =
            event.key === 'ArrowRight' || event.key === 'ArrowDown'
                ? 1
                : event.key === 'ArrowLeft' || event.key === 'ArrowUp'
                  ? -1
                  : 0;

        if (step === 0) {
            return;
        }

        event.preventDefault();
        const count = VESSEL_SWATCHES.length;
        const next = (Math.max(current, 0) + step + count) % count;
        onChoose(VESSEL_SWATCHES[next]!.token);
        swatches.current[next]?.focus();
    };

    return (
        <section
            aria-labelledby="colour-panel-heading"
            style={accentVars}
            className="absolute inset-x-0 bottom-0 z-10 max-h-[70%] overflow-y-auto rounded-t-xl border-t border-black/10 bg-white p-4 text-[#1B1B1F] shadow-lg md:inset-y-0 md:right-0 md:left-auto md:max-h-none md:w-80 md:rounded-none md:border-t-0 md:border-l dark:border-white/10 dark:bg-[#14151A] dark:text-[#F2F2F4]"
        >
            <div className="flex items-start justify-between gap-2">
                <div className="flex flex-col gap-1">
                    <h2
                        id="colour-panel-heading"
                        className="text-base font-semibold"
                    >
                        Make it yours
                    </h2>
                    <span className="w-fit rounded-full border border-black/15 px-2 py-0.5 text-xs text-[#52525B] dark:border-white/20 dark:text-[#A1A1AA]">
                        Selected: Vessel
                    </span>
                </div>
                <button
                    type="button"
                    aria-label="Close panel"
                    onClick={onClose}
                    className={`flex size-11 items-center justify-center rounded-md hover:bg-black/5 dark:hover:bg-white/10 ${focusRing}`}
                >
                    <X aria-hidden className="size-5" />
                </button>
            </div>

            <div
                role="radiogroup"
                aria-label="Vessel colour"
                onKeyDown={onKeyDown}
                className="mt-4 grid grid-cols-3 gap-3"
            >
                {VESSEL_SWATCHES.map((swatch, index) => {
                    const checked = swatch.token === colour;

                    return (
                        <button
                            key={swatch.token}
                            ref={(element) => {
                                swatches.current[index] = element;
                            }}
                            type="button"
                            role="radio"
                            aria-checked={checked}
                            tabIndex={
                                checked || (current === -1 && index === 0)
                                    ? 0
                                    : -1
                            }
                            onClick={() => onChoose(swatch.token)}
                            className={`flex flex-col items-center gap-1 rounded-md p-1 ${focusRing}`}
                        >
                            <span
                                aria-hidden
                                style={{ backgroundColor: swatch.hex }}
                                className={`flex size-11 items-center justify-center rounded-full border ${
                                    checked
                                        ? 'border-2 border-[var(--room-accent-light)] dark:border-[var(--room-accent-dark)]'
                                        : 'border-black/15 dark:border-white/20'
                                }`}
                            >
                                {checked ? (
                                    <span className="flex size-6 items-center justify-center rounded-full bg-white text-[#1B1B1F]">
                                        <Check className="size-4" />
                                    </span>
                                ) : null}
                            </span>
                            <span className="text-sm">{swatch.label}</span>
                        </button>
                    );
                })}
            </div>

            <button
                type="button"
                onClick={() => onChoose('clay')}
                className={`mt-4 min-h-11 w-full rounded-md bg-[var(--room-accent-light)] px-3 text-sm font-medium text-[var(--room-on-accent-light)] dark:bg-[var(--room-accent-dark)] dark:text-[var(--room-on-accent-dark)] ${focusRing}`}
            >
                Reset to {swatchFor('clay').label}
            </button>

            <details className="mt-4 text-sm">
                <summary
                    className={`min-h-11 cursor-pointer content-center rounded-md ${focusRing}`}
                >
                    For developers
                </summary>
                <ul className="mt-2 flex list-none flex-col gap-2 text-[#52525B] dark:text-[#A1A1AA]">
                    <li>
                        Edit <code>resources/js/forehall.config.ts</code> to
                        restyle or remove the arch.
                    </li>
                    <li>
                        Add your own objects next to the vessel in{' '}
                        <code>resources/js/rooms/default.tsx</code>.
                    </li>
                    <li>
                        Read the docs: the{' '}
                        <a
                            href="https://github.com/nexence-labs/forehall"
                            className={`underline ${focusRing}`}
                        >
                            monorepo README
                        </a>
                        .
                    </li>
                </ul>
            </details>
        </section>
    );
}
