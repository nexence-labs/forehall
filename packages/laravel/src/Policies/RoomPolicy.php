<?php

namespace Forehall\Laravel\Policies;

use Forehall\Laravel\Models\Room;
use Illuminate\Contracts\Auth\Authenticatable;

/**
 * Who may enter a room. For v0.1 that is anyone signed in: the default room
 * is shared. This is the one place to tighten it later.
 */
class RoomPolicy
{
    public function view(?Authenticatable $user, Room $room): bool
    {
        return $user !== null;
    }
}
