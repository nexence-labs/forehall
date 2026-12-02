<?php

namespace Forehall\Laravel\Events;

use Forehall\Laravel\Transform;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PresenceChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;

/**
 * An object's saved transform, sent to the room's other participants. It's
 * broadcast straight away, so no queue worker is needed. Clients ignore an
 * event whose revision is older than the one they hold.
 */
class ObjectMoved implements ShouldBroadcastNow
{
    use InteractsWithSockets;

    public function __construct(
        public readonly string $channel,
        public readonly int $objectId,
        public readonly Transform $transform,
        public readonly int $revision,
        public readonly string $sender,
    ) {}

    public function broadcastOn(): PresenceChannel
    {
        return new PresenceChannel($this->channel);
    }

    public function broadcastAs(): string
    {
        return 'object.moved';
    }

    /**
     * No names or email: the sender is the opaque participant id.
     *
     * @return array{object_id: int, transform: array<string, array{0: float, 1: float, 2: float}>, revision: int, sender: string}
     */
    public function broadcastWith(): array
    {
        return [
            'object_id' => $this->objectId,
            'transform' => $this->transform->toArray(),
            'revision' => $this->revision,
            'sender' => $this->sender,
        ];
    }
}
