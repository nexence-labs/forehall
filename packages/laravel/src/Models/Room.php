<?php

namespace Forehall\Laravel\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * A shared 3D space. Rooms are found by slug in URLs.
 *
 * @property int $id
 * @property string $slug
 * @property string $name
 */
class Room extends Model
{
    protected $table = 'forehall_rooms';

    protected $fillable = ['slug', 'name'];

    /** The presence channel pattern; Echo joins it as `forehall.rooms.{slug}`. */
    public const string PRESENCE_CHANNEL = 'forehall.rooms.{room}';

    public function presenceChannel(): string
    {
        return 'forehall.rooms.'.$this->slug;
    }

    public function getRouteKeyName(): string
    {
        return 'slug';
    }

    /** @return HasMany<RoomObject, $this> */
    public function objects(): HasMany
    {
        return $this->hasMany(RoomObject::class);
    }
}
