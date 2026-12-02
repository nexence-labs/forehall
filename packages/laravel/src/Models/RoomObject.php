<?php

namespace Forehall\Laravel\Models;

use Forehall\Laravel\Casts\AsTransform;
use Forehall\Laravel\Transform;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Something placed in a room.
 *
 * @property int $id
 * @property int $room_id
 * @property string $name
 * @property Transform $transform
 * @property int $revision How many times it has been moved.
 */
class RoomObject extends Model
{
    protected $table = 'forehall_room_objects';

    protected $fillable = ['name', 'transform'];

    protected function casts(): array
    {
        return ['transform' => AsTransform::class, 'revision' => 'integer'];
    }

    /** @return BelongsTo<Room, $this> */
    public function room(): BelongsTo
    {
        return $this->belongsTo(Room::class);
    }
}
