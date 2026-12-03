<?php

namespace Forehall\Laravel\Policies;

use Forehall\Laravel\Models\Room;
use Illuminate\Contracts\Auth\Authenticatable;

/**
 * Who may enter a room and who may move its objects. For v0.1 both are
 * anyone signed in: the default room is shared.
 *
 * Before an app adds a room that isn't meant for everyone, it must replace
 * this policy (Gate::policy(Room::class, ...)). Until then every signed-in
 * user can open that room, join its presence channel and move its objects.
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
