<?php

namespace Forehall\Laravel;

use Forehall\Laravel\Models\Room;
use Illuminate\Support\Facades\DB;

/** The room every new app starts with. */
final class DefaultRoom
{
    /**
     * Creates the default room with one object, or returns it if it exists.
     * Running it again never adds a second room or object.
     */
    public static function ensure(): Room
    {
        return DB::transaction(function (): Room {
            /** @var string $slug */
            $slug = config('forehall.default_room.slug', 'default');
            /** @var string $name */
            $name = config('forehall.default_room.name', 'Default room');

            $room = Room::query()->firstOrCreate(['slug' => $slug], ['name' => $name]);

            if (! $room->objects()->exists()) {
                $room->objects()->create([
                    'name' => 'Cube',
                    'transform' => Transform::identity(),
                ]);
            }

            return $room;
        });
    }
}
