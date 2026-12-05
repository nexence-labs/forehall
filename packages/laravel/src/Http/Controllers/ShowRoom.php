<?php

namespace Forehall\Laravel\Http\Controllers;

use Forehall\Laravel\Models\Room;
use Forehall\Laravel\Models\RoomObject;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Renders a room. The props hold the room and its objects only: nothing
 * about who else is signed in or has visited.
 */
class ShowRoom
{
    public function __invoke(Room $room): Response
    {
        Gate::authorize('view', $room);

        $objects = $room->objects()->orderBy('id')->get()->map(
            fn (RoomObject $object): array => [
                'id' => $object->id,
                'name' => $object->name,
                'transform' => $object->transform->toArray(),
                'revision' => $object->revision,
                'colour' => $object->colour->value,
            ],
        );

        /** @var string $component */
        $component = config('forehall.inertia.component', 'rooms/show');

        return Inertia::render($component, [
            'room' => ['slug' => $room->slug, 'name' => $room->name],
            'objects' => $objects->all(),
        ]);
    }
}
