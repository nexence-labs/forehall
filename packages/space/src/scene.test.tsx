import { useThree } from '@react-three/fiber';
import ReactThreeTestRenderer from '@react-three/test-renderer';
import { useEffect } from 'react';
import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { SpaceScene, type ZoomFn } from './scene.js';
import { Selectable, SelectionProvider, useSelection } from './selection.js';

// A light R3F smoke test: the scene mounts the app's children inside a real
// R3F reconciler (no WebGL needed).
describe('SpaceScene', () => {
    it('mounts its children', async () => {
        const renderer = await ReactThreeTestRenderer.create(
            <SpaceScene fps={60} controls="none">
                <mesh name="cube">
                    <boxGeometry />
                    <meshStandardMaterial />
                </mesh>
            </SpaceScene>,
        );

        const cube = renderer.scene.findByProps({ name: 'cube' });
        expect(cube.type).toBe('Mesh');
    });

    it('selects a Selectable on click', async () => {
        let selected: string | null = null;

        function Spy() {
            selected = useSelection().selected;

            return null;
        }

        const renderer = await ReactThreeTestRenderer.create(
            <SelectionProvider>
                <Spy />
                <SpaceScene fps={60} controls="none">
                    <Selectable id="cube">
                        <mesh>
                            <boxGeometry />
                        </mesh>
                    </Selectable>
                </SpaceScene>
            </SelectionProvider>,
        );

        const group = renderer.scene.findByProps({ name: 'cube' });
        await renderer.fireEvent(group, 'click', {
            stopPropagation: () => {},
        });

        expect(selected).toBe('cube');
    });

    it('lends the keyboard a zoom within the default controls’ limits', async () => {
        const zoomRef: { current: ZoomFn | null } = { current: null };
        const target = new Vector3(0, 0.95, 0);
        let position = new Vector3();

        // Stand-in default controls, as an app's own makeDefault controls.
        function Controls() {
            const set = useThree((state) => state.set);
            const camera = useThree((state) => state.camera);

            useEffect(() => {
                camera.position.set(0, 0.95, 5.2);
                position = camera.position;
                set({
                    controls: {
                        target,
                        minDistance: 3.2,
                        maxDistance: 7,
                        update: () => {},
                    } as never,
                });
            }, [camera, set]);

            return null;
        }

        const renderer = await ReactThreeTestRenderer.create(
            <SpaceScene fps={60} controls="none" zoomRef={zoomRef}>
                <Controls />
            </SpaceScene>,
        );
        const distance = () => position.distanceTo(target);

        expect(zoomRef.current).not.toBeNull();
        expect(zoomRef.current!(-0.4)).toBe(true);
        expect(distance()).toBeCloseTo(4.8);

        for (let i = 0; i < 10; i++) {
            zoomRef.current!(0.4);
        }
        expect(distance()).toBeCloseTo(7);

        await renderer.unmount();
        expect(zoomRef.current).toBeNull();
    });
});
