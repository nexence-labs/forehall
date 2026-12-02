import ReactThreeTestRenderer from '@react-three/test-renderer';
import { describe, expect, it } from 'vitest';
import { SpaceScene } from './scene.js';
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
});
