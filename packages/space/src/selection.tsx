import type { ThreeEvent } from '@react-three/fiber';
import {
    createContext,
    useContext,
    useMemo,
    useState,
    type ReactNode,
} from 'react';

// Click-to-select for the default controls: clicking a Selectable selects it,
// clicking empty space (or pressing Escape) clears the selection.

export type Selection = {
    selected: string | null;
    select: (id: string | null) => void;
};

const SelectionContext = createContext<Selection>({
    selected: null,
    select: () => {},
});

export function SelectionProvider({ children }: { children: ReactNode }) {
    const [selected, select] = useState<string | null>(null);
    const value = useMemo(() => ({ selected, select }), [selected]);

    return (
        <SelectionContext.Provider value={value}>
            {children}
        </SelectionContext.Provider>
    );
}

/** The selected id, and a setter, for anything inside a Space. */
export function useSelection(): Selection {
    return useContext(SelectionContext);
}

export type SelectableProps = {
    id: string;
    children: ReactNode;
};

/** Wraps objects so a click selects them as one. */
export function Selectable({ id, children }: SelectableProps) {
    const { select } = useSelection();

    return (
        <group
            name={id}
            onClick={(event: ThreeEvent<MouseEvent>) => {
                event.stopPropagation();
                select(id);
            }}
        >
            {children}
        </group>
    );
}
