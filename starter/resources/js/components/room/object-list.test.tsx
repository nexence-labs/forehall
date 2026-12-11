// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { objectLines } from '../../lib/room-objects';
import { ObjectList } from './object-list';

// React only runs act() without warnings when this is set.
(
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const vessel = { id: 7, name: 'Cube', colour: 'clay' as const };

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
    host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
});

afterEach(() => {
    act(() => root.unmount());
    host.remove();
});

function items(): string[] {
    return [...host.querySelectorAll('li > span')].map(
        (span) => span.textContent ?? '',
    );
}

describe('ObjectList', () => {
    it('lists the vessel, plinth and arch, with Select on the vessel only', () => {
        act(() =>
            root.render(
                <ObjectList
                    lines={objectLines([vessel], 'arch')}
                    open={false}
                    onSelect={() => {}}
                />,
            ),
        );

        expect(host.querySelector('h2')?.textContent).toBe('Studio room');
        expect(host.querySelectorAll('ul > li')).toHaveLength(3);
        expect(items()).toEqual([
            'Vessel: selectable. Colour: Clay.',
            'Plinth: decorative.',
            'Arch: decorative signature.',
        ]);
        const buttons = host.querySelectorAll('button');
        expect(buttons).toHaveLength(1);
        expect(buttons[0]?.textContent).toBe('Select');
    });

    it('has no arch line when the signature is off', () => {
        act(() =>
            root.render(
                <ObjectList
                    lines={objectLines([vessel], 'none')}
                    open={false}
                    onSelect={() => {}}
                />,
            ),
        );

        expect(items()).toEqual([
            'Vessel: selectable. Colour: Clay.',
            'Plinth: decorative.',
        ]);
    });

    it('selects the vessel from its Select button', () => {
        const onSelect = vi.fn();
        act(() =>
            root.render(
                <ObjectList
                    lines={objectLines([vessel], 'arch')}
                    open={false}
                    onSelect={onSelect}
                />,
            ),
        );

        act(() => host.querySelector('button')?.click());

        expect(onSelect).toHaveBeenCalledExactlyOnceWith(7);
    });

    it('updates the colour name when the colour changes', () => {
        const render = (colour: 'clay' | 'moss') =>
            act(() =>
                root.render(
                    <ObjectList
                        lines={objectLines([{ ...vessel, colour }], 'arch')}
                        open={false}
                        onSelect={() => {}}
                    />,
                ),
            );

        render('clay');
        render('moss');

        expect(items()[0]).toBe('Vessel: selectable. Colour: Moss.');
    });

    it('stays in the page when hidden, and shows when open', () => {
        const render = (open: boolean) =>
            act(() =>
                root.render(
                    <ObjectList
                        lines={objectLines([vessel], 'arch')}
                        open={open}
                        onSelect={() => {}}
                    />,
                ),
            );

        render(false);
        const section = host.querySelector('section');
        expect(section?.className).toContain('sr-only');

        render(true);
        expect(host.querySelector('section')?.className).not.toContain(
            'sr-only',
        );
    });
});
