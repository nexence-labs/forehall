// @forehall/presence public API.

export {
    createRoomPresence,
    type EchoLike,
    type Member,
    type ObjectMove,
    type ObjectPreview,
    type PresenceChannelLike,
    type PresenceState,
    type RoomPresence,
    type RoomPresenceOptions,
} from './presence.js';

export {
    DEFAULT_BOUNDS,
    parseTransform,
    type Transform,
    type TransformBounds,
    type Vector,
} from './transform.js';

export { useRoomPresence, type UseRoomPresence } from './useRoomPresence.js';
