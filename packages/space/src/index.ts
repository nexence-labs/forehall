// @forehall/space public API.

export { Space, type SpaceProps } from './Space.js';

export {
    Selectable,
    useSelection,
    type SelectableProps,
    type Selection,
} from './selection.js';

export {
    defaultRendererPolicy,
    type RendererBackend,
    type RendererDecision,
    type RendererPolicy,
    type RendererPolicyInput,
} from './policy.js';

export {
    DEFAULT_TIER_SETTINGS,
    MOTIONS,
    TIER_ORDER,
    createFrameBudget,
    createFrameCap,
    detectTier,
    lowerTier,
    parseMotion,
    slowerOf,
    tierFor,
    type Detected,
    type DeviceFacts,
    type FrameBudget,
    type FrameCap,
    type Motion,
    type RunningTier,
    type Tier,
    type TierSettings,
} from './quality.js';

export { readDeviceFacts, type DeviceEnvironment } from './device.js';

export {
    KEYBOARD_MAP,
    ZOOM_STEP,
    keyboardAction,
    type KeyboardAction,
} from './keyboard.js';

export {
    FRAME_BUDGET,
    FRAME_WINDOW,
    WARMUP_MS,
    createFrameTimes,
    estimateTextureBytes,
    formatBytes,
    overFrameBudget,
    readRendererStats,
    type RendererInfo,
    type RendererStats,
    type TextureSize,
} from './stats.js';

export type { ControlsPreset } from './scene.js';
