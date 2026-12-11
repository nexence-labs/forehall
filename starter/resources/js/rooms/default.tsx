import { roomLook } from '@/forehall.config';
import { buildArchGeometry } from '@/lib/arch-geometry';
import { INTRO, introPosition, shouldPlayIntro } from '@/lib/intro-ease';
import { buildMarkerMesh, showMarkers } from '@/lib/marker-mesh';
import {
    accentWarnings,
    ARCH_ROUGHNESS,
    SHELL_ROUGHNESS,
    STUDIO_TOKENS,
    studioPalette,
    type LightRig,
    type Scheme,
    type StudioPalette,
} from '@/lib/room-palette';
import { resolveSignature } from '@/lib/room-signature';
import {
    blobAlpha,
    buildShell,
    DEFAULT_PLINTH,
    DEFAULT_VESSEL,
    plinthProfile,
    plinthShade,
    STUDIO_CAMERA,
    STUDIO_ORBIT,
    vesselProfile,
    type ArchSize,
    type Rgb,
} from '@/lib/studio-geometry';
import {
    Environment,
    Lightformer,
    OrbitControls,
    Outlines,
} from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import {
    createContext,
    Suspense,
    useContext,
    useEffect,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
    useSyncExternalStore,
    type ReactNode,
} from 'react';
import {
    BufferAttribute,
    BufferGeometry,
    Color,
    DataTexture,
    LatheGeometry,
    LinearFilter,
    NeutralToneMapping,
    Vector2,
} from 'three';

// The starter's default room: the plain studio (room look v2). A shell
// (floor, cove and wall in one mesh), and for each room object a plinth
// with the vessel on it and a soft contact blob. Lit by a one-off
// environment and one directional light: no shadow maps, no post-processing,
// no texture files. `roomLook.signature` adds a signature piece (the arch,
// or your own); `roomLook.intro` eases the camera in when the room first
// appears. Both are on by default. Part of the lazy 3D chunk: only
// components/room/room-canvas.tsx imports this file.
//
// Draw calls: shell 1, the arch (when on) 1, the presence markers (when
// anyone else is here) 1, and per object plinth, blob and vessel 3, plus the
// selection outline (selected only) 1.

for (const warning of accentWarnings(roomLook.accent)) {
    console.warn(`[forehall] ${warning}`);
}

const signature = resolveSignature(roomLook.signature);

/** The vessel's selection outline, in metres. */
const OUTLINE_THICKNESS = 0.012;
const BLOB_SIZE = 0.5;
const BLOB_OPACITY = 0.45;

// Light or dark, as the starter's appearance setting resolved it:
// initializeTheme and useAppearance put `dark` on <html>, following the
// system scheme when the setting is "system".
function readScheme(): Scheme {
    return document.documentElement.classList.contains('dark')
        ? 'dark'
        : 'light';
}

function subscribeScheme(onChange: () => void): () => void {
    const observer = new MutationObserver(onChange);
    observer.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['class'],
    });

    return () => observer.disconnect();
}

function useScheme(): Scheme {
    return useSyncExternalStore(subscribeScheme, readScheme, () => 'light');
}

const PaletteContext = createContext<StudioPalette>(
    studioPalette('light', roomLook.accent),
);

/** Linear RGB, for vertex colours. */
function linear(hex: string): Rgb {
    const color = new Color(hex);

    return [color.r, color.g, color.b];
}

/** Disposes a geometry or texture made in a memo once it is replaced. */
function useDisposed(resource: { dispose(): void }): void {
    useEffect(() => () => resource.dispose(), [resource]);
}

/** The studio's tone mapping: Neutral keeps the palette's hues. */
function NeutralTone() {
    const getState = useThree((state) => state.get);

    useLayoutEffect(() => {
        const { gl } = getState();
        const previous = gl.toneMapping;
        gl.toneMapping = NeutralToneMapping;

        return () => {
            gl.toneMapping = previous;
        };
    }, [getState]);

    return null;
}

/**
 * A soft top-left key, a dim fill strip and an overhead panel, rendered
 * into the environment once at mount (no HDR download), and one directional
 * light without shadows.
 */
function StudioLights({ rig }: { rig: LightRig }) {
    return (
        <>
            <Environment
                resolution={256}
                frames={1}
                environmentIntensity={rig.environmentIntensity}
            >
                <Lightformer
                    form="rect"
                    intensity={2.5}
                    position={[-4, 5, 3]}
                    scale={[4, 3, 1]}
                    target={[0, 0, 0]}
                />
                <Lightformer
                    form="rect"
                    intensity={0.6}
                    position={[5, 1.5, 1]}
                    scale={[1, 4, 1]}
                    target={[0, 0, 0]}
                />
                <Lightformer
                    form="rect"
                    intensity={1.2}
                    position={[0, 6, 0]}
                    scale={[5, 5, 1]}
                    target={[0, 0, 0]}
                />
            </Environment>
            <directionalLight
                position={[-3, 5, 4]}
                intensity={rig.keyIntensity}
                color={rig.keyColor}
            />
        </>
    );
}

/** Floor, cove and wall: one mesh, one material, vertex colours and AO. */
function Shell({ palette }: { palette: StudioPalette }) {
    const { floor, wall } = palette;
    const { aoStrength } = palette.rig;
    const geometry = useMemo(() => {
        const shell = buildShell(linear(floor), linear(wall), aoStrength);
        const built = new BufferGeometry();
        built.setAttribute('position', new BufferAttribute(shell.positions, 3));
        built.setAttribute('color', new BufferAttribute(shell.colors, 3));
        built.setIndex(new BufferAttribute(shell.indices, 1));
        built.computeVertexNormals();

        return built;
    }, [floor, wall, aoStrength]);
    useDisposed(geometry);

    return (
        <mesh name="Shell" geometry={geometry}>
            <meshStandardMaterial
                vertexColors
                roughness={SHELL_ROUGHNESS}
                metalness={0}
            />
        </mesh>
    );
}

function lathe(points: [number, number][], segments: number): LatheGeometry {
    return new LatheGeometry(
        points.map(([radius, y]) => new Vector2(radius, y)),
        segments,
    );
}

/** The plinth, slightly darker at its foot (vertex colours). */
function usePlinthGeometry(): LatheGeometry {
    const geometry = useMemo(() => {
        const built = lathe(plinthProfile(), DEFAULT_PLINTH.radialSegments);
        const position = built.getAttribute('position');
        const shade = new Float32Array(position.count * 3);
        for (let i = 0; i < position.count; i++) {
            shade.fill(plinthShade(position.getY(i)), i * 3, i * 3 + 3);
        }
        built.setAttribute('color', new BufferAttribute(shade, 3));

        return built;
    }, []);
    useDisposed(geometry);

    return geometry;
}

function useVesselGeometry(): LatheGeometry {
    const geometry = useMemo(
        () => lathe(vesselProfile(), DEFAULT_VESSEL.radialSegments),
        [],
    );
    useDisposed(geometry);

    return geometry;
}

/** The soft contact shadow's texture, made at runtime: no file. */
function useBlobTexture(): DataTexture {
    const texture = useMemo(() => {
        const made = new DataTexture(blobAlpha(64), 64, 64);
        made.magFilter = LinearFilter;
        made.minFilter = LinearFilter;
        made.needsUpdate = true;

        return made;
    }, []);
    useDisposed(texture);

    return texture;
}

/** Decorative: it takes no pointer events and isn't hit by raycasts. */
function noRaycast(): void {}

/** The Nexence arch, in the accent colour. One mesh, one draw call. */
function Arch({ size, colour }: { size: ArchSize; colour: string }) {
    const geometry = useMemo(() => buildArchGeometry(size), [size]);
    useDisposed(geometry);

    return (
        <mesh name="Arch" geometry={geometry} raycast={noRaycast}>
            <meshStandardMaterial
                color={colour}
                roughness={ARCH_ROUGHNESS}
                metalness={0}
            />
        </mesh>
    );
}

/** The signature piece roomLook.signature asks for, if any. */
function SignaturePiece({ accent }: { accent: string }) {
    switch (signature.kind) {
        case 'arch':
            return <Arch size={signature.arch} colour={accent} />;
        case 'custom': {
            const Custom = signature.component;

            return (
                <Suspense fallback={null}>
                    <Custom accent={accent} />
                </Suspense>
            );
        }
        default:
            return null;
    }
}

/**
 * One small sphere per other visitor (up to 8), at fixed places in an arc
 * behind the plinth: one InstancedMesh, one draw call, about 2,800
 * triangles at the cap. Decorative: no pointer events, no raycasts, and no
 * motion, so there is nothing to reduce.
 */
function PresenceMarkers({ count, colour }: { count: number; colour: string }) {
    const mesh = useMemo(() => buildMarkerMesh(), []);

    useEffect(
        () => () => {
            mesh.geometry.dispose();
            mesh.material.dispose();
            mesh.dispose();
        },
        [mesh],
    );

    useLayoutEffect(() => {
        showMarkers(mesh, count);
    }, [mesh, count]);

    useLayoutEffect(() => {
        mesh.material.color.set(colour);
    }, [mesh, colour]);

    return <primitive object={mesh} />;
}

/**
 * One room object as the studio shows it: a plinth on the floor, the vessel
 * on it, and a soft blob under the vessel. The vessel takes its palette
 * colour (`#RRGGBB`, the same in light and dark). Selected, it gets an
 * accent outline; selection never changes its colour.
 */
export function StudioPiece({
    selected,
    colour,
}: {
    selected: boolean;
    colour: string;
}) {
    const palette = useContext(PaletteContext);
    const plinth = usePlinthGeometry();
    const vessel = useVesselGeometry();
    const blob = useBlobTexture();
    const top = DEFAULT_PLINTH.height;

    return (
        <>
            <mesh name="Plinth" geometry={plinth}>
                <meshStandardMaterial
                    vertexColors
                    color={palette.plinth}
                    roughness={STUDIO_TOKENS.plinth.roughness}
                    metalness={0}
                />
            </mesh>
            <mesh
                name="Contact shadow"
                position-y={top + 0.001}
                rotation-x={-Math.PI / 2}
            >
                <planeGeometry args={[BLOB_SIZE, BLOB_SIZE]} />
                <meshStandardMaterial
                    color="#000000"
                    alphaMap={blob}
                    transparent
                    opacity={BLOB_OPACITY}
                    depthWrite={false}
                    metalness={0}
                />
            </mesh>
            <mesh name="Vessel" geometry={vessel} position-y={top}>
                <meshStandardMaterial
                    color={colour}
                    roughness={STUDIO_TOKENS.vessel.roughness}
                    metalness={0}
                />
                {selected ? (
                    <Outlines
                        thickness={OUTLINE_THICKNESS}
                        color={palette.accent}
                    />
                ) : null}
            </mesh>
        </>
    );
}

/**
 * Orbit within the studio: never behind the cove, never under the floor,
 * no panning, around the vessel.
 */
export function StudioControls() {
    return (
        <OrbitControls
            makeDefault
            target={STUDIO_CAMERA.target}
            enableDamping
            enablePan={false}
            {...STUDIO_ORBIT}
        />
    );
}

function prefersReducedMotion(): boolean {
    return (
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
    );
}

type ControlsEvents = {
    addEventListener(type: 'start', listener: () => void): void;
    removeEventListener(type: 'start', listener: () => void): void;
};

/**
 * The intro ease (`roomLook.intro`): on the first frame the camera starts
 * 1.3 times further out than the default view and eases in over 1.5 s,
 * along the same line, so the orbit limits hold throughout. It doesn't
 * play for reduced motion, and stops where it is as soon as the visitor
 * presses on the canvas or zooms.
 */
export function StudioIntro() {
    const camera = useThree((state) => state.camera);
    const controls = useThree(
        (state) => state.controls,
    ) as unknown as ControlsEvents | null;
    const canvas = useThree((state) => state.gl.domElement);
    const [play] = useState(() =>
        shouldPlayIntro({
            enabled: roomLook.intro,
            reducedMotion: prefersReducedMotion(),
        }),
    );
    const intro = useRef({ elapsed: 0, done: !play });

    // Before the first frame, so the default view never flashes first.
    useLayoutEffect(() => {
        if (play) {
            camera.position.set(...introPosition(0));
        }
    }, [play, camera]);

    useEffect(() => {
        if (!play) {
            return;
        }

        const stop = () => {
            intro.current.done = true;
        };
        canvas.addEventListener('pointerdown', stop);
        canvas.addEventListener('wheel', stop, { passive: true });
        controls?.addEventListener('start', stop);

        return () => {
            canvas.removeEventListener('pointerdown', stop);
            canvas.removeEventListener('wheel', stop);
            controls?.removeEventListener('start', stop);
        };
    }, [play, canvas, controls]);

    useFrame((_, delta) => {
        const state = intro.current;
        if (state.done) {
            return;
        }

        // A long first frame (or a hidden tab) shouldn't skip the ease.
        state.elapsed += Math.min(delta, 0.1);
        camera.position.set(...introPosition(state.elapsed));
        if (state.elapsed >= INTRO.duration) {
            state.done = true;
        }
    });

    return null;
}

/**
 * The plain studio. `children` are the room's objects (StudioPiece), inside
 * the palette for the current light or dark scheme. `markers` is how many
 * presence markers to show: one per other visitor, 0 when alone or offline.
 */
export function StudioRoom({
    markers = 0,
    children,
}: {
    markers?: number;
    children: ReactNode;
}) {
    const scheme = useScheme();
    const palette = useMemo(
        () => studioPalette(scheme, roomLook.accent),
        [scheme],
    );

    return (
        <PaletteContext.Provider value={palette}>
            <color attach="background" args={[palette.wall]} />
            <NeutralTone />
            <StudioLights rig={palette.rig} />
            <Shell palette={palette} />
            <SignaturePiece accent={palette.accent} />
            <PresenceMarkers count={markers} colour={palette.accent} />
            {children}
        </PaletteContext.Provider>
    );
}
