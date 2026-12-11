// @vitest-environment jsdom
import { Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import {
    isTypingTarget,
    isZoomableControls,
    keyboardAction,
    ZOOM_STEP,
    zoomCamera,
} from './keyboard.js';

function controlsAt(min = 3.2, max = 7) {
    return {
        target: new Vector3(0, 0.95, 0),
        minDistance: min,
        maxDistance: max,
        update: vi.fn(),
        dispatchEvent: vi.fn(),
    };
}

describe('keyboardAction', () => {
    it('maps Enter and Space to activate', () => {
        expect(keyboardAction('Enter')).toBe('activate');
        expect(keyboardAction(' ')).toBe('activate');
    });

    it('maps +, = and - to zoom', () => {
        expect(keyboardAction('+')).toBe('zoom-in');
        expect(keyboardAction('=')).toBe('zoom-in');
        expect(keyboardAction('-')).toBe('zoom-out');
    });

    it('leaves Tab unmapped', () => {
        expect(keyboardAction('Tab')).toBeNull();
    });
});

describe('isTypingTarget', () => {
    it('is true for form fields and contenteditable', () => {
        const input = document.createElement('input');
        const textarea = document.createElement('textarea');
        const select = document.createElement('select');
        const editable = document.createElement('div');
        editable.contentEditable = 'true';
        // jsdom doesn't compute isContentEditable.
        Object.defineProperty(editable, 'isContentEditable', { value: true });

        expect(isTypingTarget(input)).toBe(true);
        expect(isTypingTarget(textarea)).toBe(true);
        expect(isTypingTarget(select)).toBe(true);
        expect(isTypingTarget(editable)).toBe(true);
    });

    it('is false for the room and its buttons', () => {
        expect(isTypingTarget(document.createElement('div'))).toBe(false);
        expect(isTypingTarget(document.createElement('button'))).toBe(false);
        expect(isTypingTarget(null)).toBe(false);
    });
});

describe('zoomCamera', () => {
    it('moves the camera 0.4 m along its line to the target', () => {
        const controls = controlsAt();
        const camera = { position: new Vector3(0, 0.95, 5.2) };

        expect(zoomCamera(camera, controls, -ZOOM_STEP)).toBeCloseTo(4.8);
        expect(camera.position.z).toBeCloseTo(4.8);
        expect(camera.position.y).toBeCloseTo(0.95);

        expect(zoomCamera(camera, controls, ZOOM_STEP)).toBeCloseTo(5.2);
        expect(controls.update).toHaveBeenCalledTimes(2);
        expect(controls.dispatchEvent).toHaveBeenCalledWith({
            type: 'start',
        });
        expect(controls.dispatchEvent).toHaveBeenCalledWith({ type: 'end' });
    });

    it('clamps to the controls’ distance limits', () => {
        const controls = controlsAt(3.2, 7);
        const near = { position: new Vector3(0, 0.95, 3.4) };
        const far = { position: new Vector3(0, 0.95, 6.8) };

        expect(zoomCamera(near, controls, -ZOOM_STEP)).toBeCloseTo(3.2);
        expect(near.position.distanceTo(controls.target)).toBeCloseTo(3.2);
        expect(zoomCamera(near, controls, -ZOOM_STEP)).toBeCloseTo(3.2);

        expect(zoomCamera(far, controls, ZOOM_STEP)).toBeCloseTo(7);
        expect(far.position.distanceTo(controls.target)).toBeCloseTo(7);
    });

    it('recognises orbit-like controls only', () => {
        expect(isZoomableControls(controlsAt())).toBe(true);
        expect(isZoomableControls(null)).toBe(false);
        expect(isZoomableControls({ update() {} })).toBe(false);
    });
});
