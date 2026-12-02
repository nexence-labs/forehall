import type { SVGAttributes } from 'react';

/** A plain cube: Forehall's placeholder mark until the room art lands. */
export default function AppLogoIcon(props: SVGAttributes<SVGElement>) {
    return (
        <svg
            {...props}
            viewBox="0 0 100 100"
            xmlns="http://www.w3.org/2000/svg"
        >
            <polygon points="50,8 90,30 50,52 10,30" opacity="0.85" />
            <polygon points="10,30 50,52 50,94 10,72" opacity="0.65" />
            <polygon points="90,30 50,52 50,94 90,72" />
        </svg>
    );
}
