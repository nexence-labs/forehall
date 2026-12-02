<?php

namespace Forehall\Laravel\Broadcasting;

use Forehall\Laravel\Models\Room;
use Forehall\Laravel\Participant;
use Illuminate\Contracts\Auth\Authenticatable;
use Illuminate\Support\Facades\Gate;

/**
 * The room's presence channel. Whoever may view the room may join, and
 * other members see only what Participant::member() returns.
 */
class RoomChannel
{
    /** @return array{id: string, label: string, name?: string}|false */
    public function join(Authenticatable $user, Room $room): array|false
    {
        if (! Gate::forUser($user)->allows('view', $room)) {
            return false;
        }

        return Participant::member($user);
    }
}
