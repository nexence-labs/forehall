import { useFrame } from '@react-three/fiber';
import { useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { Mesh } from 'three';
import {
    parseMotion,
    readDeviceFacts,
    Selectable,
    Space,
    useSelection,
    type RendererDecision,
} from '../../src/index.js';

// Manual-check page for @forehall/space. Query options:
//   ?webgl=off    pretend the device has no WebGL2 (shows the poster)
//   ?motion=lite  Motion choice: full (default), lite or off
//   ?overlay=0    hide the dev overlay
const params = new URLSearchParams(location.search);
const facts =
    params.get('webgl') === 'off'
        ? { ...readDeviceFacts(), webgl2: false }
        : undefined;
const motion = parseMotion(params.get('motion'));
const overlay = params.get('overlay') !== '0';

function Cube() {
    const mesh = useRef<Mesh>(null);
    const { selected } = useSelection();

    useFrame((_, delta) => {
        if (mesh.current) {
            mesh.current.rotation.y += delta * 0.5;
        }
    });

    return (
        <Selectable id="cube">
            <mesh ref={mesh}>
                <boxGeometry args={[1.5, 1.5, 1.5]} />
                <meshStandardMaterial
                    color={selected === 'cube' ? '#f4b942' : '#5b8def'}
                />
            </mesh>
        </Selectable>
    );
}

function Poster() {
    return (
        <div
            style={{
                display: 'grid',
                placeItems: 'center',
                height: '100%',
                textAlign: 'center',
            }}
        >
            <div>
                <svg
                    width="160"
                    height="160"
                    viewBox="0 0 100 100"
                    role="img"
                    aria-label="A blue cube"
                >
                    <polygon points="50,10 88,30 50,50 12,30" fill="#7da5f3" />
                    <polygon points="12,30 50,50 50,92 12,72" fill="#5b8def" />
                    <polygon points="88,30 50,50 50,92 88,72" fill="#3f6fd1" />
                </svg>
                <p>The 3D view is off on this device. This is its poster.</p>
            </div>
        </div>
    );
}

function App() {
    const [decision, setDecision] = useState<RendererDecision | null>(null);

    return (
        <div
            style={{ display: 'flex', flexDirection: 'column', height: '100%' }}
        >
            <header style={{ padding: '12px 16px', fontSize: 14 }}>
                <strong>@forehall/space</strong> cube example ·{' '}
                {decision
                    ? `${decision.kind} (${decision.tier}): ${decision.reason}`
                    : 'starting'}
                <br />
                Drag to orbit, scroll to zoom, click the cube to select it,
                click empty space or press Escape to clear.
            </header>
            <main style={{ flex: 1, minHeight: 0 }}>
                <Space
                    label="A spinning cube"
                    poster={<Poster />}
                    facts={facts}
                    motion={motion}
                    devOverlay={overlay}
                    onDecision={setDecision}
                >
                    <ambientLight intensity={0.6} />
                    <directionalLight position={[3, 5, 2]} intensity={1.5} />
                    <Cube />
                </Space>
            </main>
        </div>
    );
}

createRoot(document.getElementById('root')!).render(<App />);
