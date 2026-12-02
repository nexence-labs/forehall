import { describe, expect, it } from 'vitest';
import { DEFAULT_BOUNDS, parseTransform } from './transform.js';

const ok = { position: [1, 2, 3], rotation: [0, 1.5, 0], scale: [1, 1, 1] };

describe('parseTransform', () => {
    it('reads a valid transform', () => {
        expect(parseTransform(ok)).toEqual(ok);
    });

    it.each([
        ['null', null],
        ['a string', 'up'],
        ['missing scale', { position: [0, 0, 0], rotation: [0, 0, 0] }],
        ['two numbers', { ...ok, position: [1, 2] }],
        ['four numbers', { ...ok, rotation: [0, 0, 0, 0] }],
        ['a string number', { ...ok, scale: ['1', 1, 1] }],
        ['NaN', { ...ok, position: [Number.NaN, 0, 0] }],
        ['infinity', { ...ok, rotation: [0, Number.POSITIVE_INFINITY, 0] }],
        ['an object vector', { ...ok, position: { x: 1, y: 2, z: 3 } }],
    ])('drops %s', (_, value) => {
        expect(parseTransform(value)).toBeNull();
    });

    it('clamps position and scale to the bounds, and leaves rotation', () => {
        expect(
            parseTransform({
                position: [2000, -2000, 5],
                rotation: [100, 0, 0],
                scale: [500, 1, -500],
            }),
        ).toEqual({
            position: [1000, -1000, 5],
            rotation: [100, 0, 0],
            scale: [100, 1, -100],
        });
    });

    it('matches the server defaults', () => {
        expect(DEFAULT_BOUNDS).toEqual({ maxPosition: 1000, maxScale: 100 });
    });
});
