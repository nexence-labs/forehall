import type { ThreeEvent } from '@react-three/fiber';
import {
    createContext,
    useContext,
    useEffect,
    useMemo,
    useState,
    type ReactNode,
} from 'react';

// Click-to-select for the default controls: clicking a Selectable selects it,
// clicking empty space (or pressing Escape) clears the selection. Enter or
// Space on the focused Space selects the first Selectable, as a click would.

export type Selection = {
    selected: string | null;
    select: (id: string | null) => void;
};

const SelectionContext = createContext<Selection>({
    selected: null,
    select: () => {},
});

/** The Selectables mounted in a Space, in mount order. Internal. */
export type SelectableRegistry = {
    register: (id: string) => () => void;
    first: () => string | null;
};

function createRegistry(): SelectableRegistry {
    const ids: string[] = [];

    return {
        register(id) {
            ids.push(id);

            return () => {
                const at = ids.indexOf(id);
                if (at !== -1) {
                    ids.splice(at, 1);
                }
            };
        },
        first: () => ids[0] ?? null,
    };
}

const RegistryContext = createContext<SelectableRegistry>(createRegistry());

export function SelectionProvider({ children }: { children: ReactNode }) {
    const [selected, select] = useState<string | null>(null);
    const value = useMemo(() => ({ selected, select }), [selected]);
    const [registry] = useState(createRegistry);

    return (
        <RegistryContext.Provider value={registry}>
            <SelectionContext.Provider value={value}>
                {children}
            </SelectionContext.Provider>
        </RegistryContext.Provider>
    );
}

/** The Selectables registered with the nearest Space. Internal. */
export function useSelectableRegistry(): SelectableRegistry {
    return useContext(RegistryContext);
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
    const { register } = useSelectableRegistry();

    useEffect(() => register(id), [register, id]);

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
