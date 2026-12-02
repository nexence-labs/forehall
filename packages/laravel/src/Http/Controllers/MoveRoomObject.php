<?php

namespace Forehall\Laravel\Http\Controllers;

use Closure;
use Forehall\Laravel\Events\ObjectMoved;
use Forehall\Laravel\InvalidTransform;
use Forehall\Laravel\Models\Room;
use Forehall\Laravel\Models\RoomObject;
use Forehall\Laravel\Participant;
use Forehall\Laravel\Rules\ValidTransform;
use Forehall\Laravel\Transform;
use Illuminate\Contracts\Auth\Authenticatable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Log;
use Throwable;

/**
 * Saves an object's new transform, then tells everyone else in the room.
 * The save is the truth: if the broadcast fails, the move still stands and
 * the failure is logged. Others catch up when they next load the room.
 */
class MoveRoomObject
{
    public function __invoke(Request $request, Room $room, RoomObject $object): JsonResponse
    {
        Gate::authorize('move', $room);

        /** @var array{transform: array<string, mixed>} $input */
        $input = $request->validate([
            'transform' => ['bail', 'required', 'array', new ValidTransform, $this->withinBounds()],
        ]);

        $transform = Transform::fromArray($input['transform']);

        $object = $object->getConnection()->transaction(function () use ($object, $transform): RoomObject {
            $locked = RoomObject::query()->lockForUpdate()->findOrFail($object->id);
            $locked->transform = $transform;
            $locked->revision = $locked->revision + 1;
            $locked->save();

            return $locked;
        });

        /** @var Authenticatable $user */
        $user = $request->user();

        $this->broadcast(new ObjectMoved(
            $room->presenceChannel(),
            $object->id,
            $object->transform,
            $object->revision,
            Participant::id($user),
        ));

        return new JsonResponse([
            'object' => [
                'id' => $object->id,
                'transform' => $object->transform->toArray(),
                'revision' => $object->revision,
            ],
        ]);
    }

    private function withinBounds(): Closure
    {
        $maxPosition = self::bound('forehall.moves.max_position', 1000.0);
        $maxScale = self::bound('forehall.moves.max_scale', 100.0);

        return function (string $attribute, mixed $value, Closure $fail) use ($maxPosition, $maxScale): void {
            try {
                $transform = Transform::fromArray($value);
            } catch (InvalidTransform) {
                return; // ValidTransform has already failed it.
            }

            foreach ($transform->position as $number) {
                if (abs($number) > $maxPosition) {
                    $fail("The :attribute position must be within {$maxPosition} of the room's centre.");

                    return;
                }
            }

            foreach ($transform->scale as $number) {
                if (abs($number) > $maxScale) {
                    $fail("The :attribute scale must be at most {$maxScale}.");

                    return;
                }
            }
        };
    }

    private static function bound(string $key, float $default): float
    {
        $value = config($key, $default);

        return is_int($value) || is_float($value) ? (float) $value : $default;
    }

    private function broadcast(ObjectMoved $event): void
    {
        // Leaves out the mover, by the X-Socket-ID header the client sends.
        $event->dontBroadcastToCurrentUser();

        try {
            event($event);
        } catch (Throwable $exception) {
            Log::warning('Forehall saved a move but could not broadcast it.', [
                'channel' => $event->channel,
                'object_id' => $event->objectId,
                'revision' => $event->revision,
                'error' => $exception->getMessage(),
            ]);
        }
    }
}
