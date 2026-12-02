<?php

namespace Forehall\Laravel\Policies;

use Forehall\Laravel\Models\Room;
use Illuminate\Contracts\Auth\Authenticatable;

/**
 * Who may enter a room and who may move its objects. For v0.1 both are
 * anyone signed in: the default room is shared. This is the one place to
 * tighten them later.
 */
class RoomPolicy
{
    /** Also decides who may join the room's presence channel. */
    public function view(?Authenticatable $user, Room $room): bool
    {
        return $user !== null;
    }

    public function move(?Authenticatable $user, Room $room): bool
    {
        return $user !== null;
    }
}
