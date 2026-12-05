<?php

namespace Forehall\Laravel\Events;

use Forehall\Laravel\Palette;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PresenceChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;

/**
 * An object's saved colour, sent to the room's other participants. It
 * shares the object's revision with ObjectMoved, so clients ignore either
 * event when it is older than the revision they hold.
 */
class ObjectColoured implements ShouldBroadcastNow
{
    use InteractsWithSockets;

    public function __construct(
        public readonly string $channel,
        public readonly int $objectId,
        public readonly Palette $colour,
        public readonly int $revision,
        public readonly string $sender,
    ) {}

    public function broadcastOn(): PresenceChannel
    {
        return new PresenceChannel($this->channel);
    }

    public function broadcastAs(): string
    {
        return 'object.coloured';
    }

    /**
     * No names or email: the sender is the opaque participant id.
     *
     * @return array{object_id: int, colour: string, revision: int, sender: string}
     */
    public function broadcastWith(): array
    {
        return [
            'object_id' => $this->objectId,
            'colour' => $this->colour->value,
            'revision' => $this->revision,
            'sender' => $this->sender,
        ];
    }
}
