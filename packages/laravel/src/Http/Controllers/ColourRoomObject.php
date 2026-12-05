<?php

namespace Forehall\Laravel\Http\Controllers;

use Forehall\Laravel\Events\ObjectColoured;
use Forehall\Laravel\Models\Room;
use Forehall\Laravel\Models\RoomObject;
use Forehall\Laravel\Palette;
use Forehall\Laravel\Participant;
use Illuminate\Contracts\Auth\Authenticatable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\Rule;
use Throwable;

/**
 * Saves an object's new palette colour, then tells everyone else in the
 * room. It counts up the same revision as a move, so clients order colour
 * changes and moves together. As with moves, the save is the truth: a
 * failed broadcast is logged and the change still stands.
 */
class ColourRoomObject
{
    public function __invoke(Request $request, Room $room, RoomObject $object): JsonResponse
    {
        Gate::authorize('move', $room);

        /** @var array{colour: string} $input */
        $input = $request->validate([
            'colour' => ['bail', 'required', 'string', Rule::enum(Palette::class)],
        ]);

        $colour = Palette::from($input['colour']);

        $object = $object->getConnection()->transaction(function () use ($object, $colour): RoomObject {
            $locked = RoomObject::query()->lockForUpdate()->findOrFail($object->id);
            $locked->colour = $colour;
            $locked->revision = $locked->revision + 1;
            $locked->save();

            return $locked;
        });

        /** @var Authenticatable $user */
        $user = $request->user();

        $this->broadcast(new ObjectColoured(
            $room->presenceChannel(),
            $object->id,
            $object->colour,
            $object->revision,
            Participant::id($user),
        ));

        return new JsonResponse([
            'object' => [
                'id' => $object->id,
                'colour' => $object->colour->value,
                'revision' => $object->revision,
            ],
        ]);
    }

    private function broadcast(ObjectColoured $event): void
    {
        // Leaves out the sender, by the X-Socket-ID header the client sends.
        $event->dontBroadcastToCurrentUser();

        try {
            event($event);
        } catch (Throwable $exception) {
            Log::warning('Forehall saved a colour change but could not broadcast it.', [
                'channel' => $event->channel,
                'object_id' => $event->objectId,
                'revision' => $event->revision,
                'error' => $exception->getMessage(),
            ]);
        }
    }
}
