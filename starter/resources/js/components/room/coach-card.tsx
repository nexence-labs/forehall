import { roomLook } from '@/forehall.config';
import { TIP_STEPS, type TipStep } from '@/lib/coach-tips';
import { ON_ACCENT } from '@/lib/room-palette';
import type { CSSProperties } from 'react';

// The three-step coach card (room look v2 appendix, section 7). A non-modal
// dialog: it never takes focus, so a visitor can keep using the room with it
// open. Bottom-centre of the 3D view on desktop, a bottom sheet on small
// screens, always on an opaque surface. Never taller than the 3D view it
// sits in (which shrinks when the colour panel opens on a small screen): it
// scrolls instead of being cut off. Never wider than it either: with the
// colour panel docked beside it, the view can be narrower than the card.

const accentVars = {
    '--room-accent-light': roomLook.accent.light,
    '--room-accent-dark': roomLook.accent.dark,
    '--room-on-accent-light': ON_ACCENT.light,
    '--room-on-accent-dark': ON_ACCENT.dark,
} as CSSProperties;

const focusRing =
    'outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[var(--room-accent-light)] focus-visible:ring-offset-white dark:focus-visible:ring-[var(--room-accent-dark)] dark:focus-visible:ring-offset-[#14151A]';

export type CoachCardProps = {
    step: TipStep;
    onNext: () => void;
    onBack: () => void;
    onSkip: () => void;
    /**
     * Shrink to one row at the top of the 3D view on small screens: the
     * colour panel is open below the view and says what to do, and the
     * vessel sits low in the frame, so this keeps it in sight. Desktop is
     * unchanged.
     */
    compact?: boolean;
};

export function CoachCard({
    step,
    onNext,
    onBack,
    onSkip,
    compact = false,
}: CoachCardProps) {
    const { heading, body } = TIP_STEPS[step];
    const small = (classes: string) => (compact ? classes : '');

    return (
        <div
            role="dialog"
            aria-modal="false"
            aria-labelledby="coach-card-heading"
            style={accentVars}
            className={`absolute inset-x-0 bottom-0 z-10 max-h-full overflow-y-auto overscroll-contain border-t border-black/10 bg-white p-4 text-[#1B1B1F] shadow-lg md:inset-x-auto md:bottom-4 md:left-1/2 md:max-h-[calc(100%-2rem)] md:w-96 md:max-w-[calc(100%-2rem)] md:-translate-x-1/2 md:rounded-xl md:border dark:border-white/10 dark:bg-[#14151A] dark:text-[#F2F2F4] ${small('max-md:top-0 max-md:bottom-auto max-md:flex max-md:items-center max-md:gap-3 max-md:border-t-0 max-md:border-b max-md:py-2')}`}
        >
            <div className={small('max-md:min-w-0 max-md:flex-1')}>
                <p className="text-xs text-[#52525B] dark:text-[#A1A1AA]">
                    Step {step} of 3
                </p>
                <h2
                    id="coach-card-heading"
                    className="mt-1 text-base font-semibold"
                >
                    {heading}
                </h2>
            </div>
            <p className={`mt-1 text-sm ${small('max-md:hidden')}`}>{body}</p>
            <div
                className={`mt-3 flex justify-end gap-2 ${small('max-md:mt-0 max-md:shrink-0')}`}
            >
                {step > 1 ? (
                    <button
                        type="button"
                        onClick={onBack}
                        className={`min-h-11 rounded-md border border-black/15 px-4 text-sm font-medium hover:bg-black/5 dark:border-white/20 dark:hover:bg-white/10 ${focusRing}`}
                    >
                        Back
                    </button>
                ) : null}
                <button
                    type="button"
                    onClick={onNext}
                    className={`min-h-11 rounded-md bg-[var(--room-accent-light)] px-4 text-sm font-medium text-[var(--room-on-accent-light)] dark:bg-[var(--room-accent-dark)] dark:text-[var(--room-on-accent-dark)] ${focusRing}`}
                >
                    {step === 3 ? 'Done' : 'Next'}
                </button>
            </div>
            <div className={`mt-1 flex justify-end ${small('max-md:hidden')}`}>
                <button
                    type="button"
                    onClick={onSkip}
                    className={`min-h-11 rounded-md px-1 text-sm underline ${focusRing}`}
                >
                    Skip tips
                </button>
            </div>
        </div>
    );
}
