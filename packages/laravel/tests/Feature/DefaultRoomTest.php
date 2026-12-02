<?php

use Forehall\Laravel\Database\Seeders\DefaultRoomSeeder;
use Forehall\Laravel\DefaultRoom;
use Forehall\Laravel\Models\Room;
use Forehall\Laravel\Models\RoomObject;
use Forehall\Laravel\Transform;

it('creates the default room with one object', function () {
    $room = DefaultRoom::ensure();

    expect($room->slug)->toBe('default')
        ->and($room->name)->toBe('Default room')
        ->and($room->objects)->toHaveCount(1)
        ->and($room->objects->first()?->transform)->toEqual(Transform::identity());
});

it('leaves one room and one object when seeded twice', function () {
    $this->seed(DefaultRoomSeeder::class);
    $this->seed(DefaultRoomSeeder::class);

    expect(Room::query()->count())->toBe(1)
        ->and(RoomObject::query()->count())->toBe(1);
});

it('keeps a default room that already has objects as it is', function () {
    $room = Room::query()->create(['slug' => 'default', 'name' => 'Renamed']);
    $room->objects()->create(['name' => 'Chair', 'transform' => Transform::identity()]);

    DefaultRoom::ensure();

    expect($room->fresh()?->name)->toBe('Renamed')
        ->and($room->objects()->pluck('name')->all())->toBe(['Chair']);
});

it('uses the configured slug and name', function () {
    config(['forehall.default_room' => ['slug' => 'lobby', 'name' => 'Lobby']]);

    expect(DefaultRoom::ensure()->only(['slug', 'name']))
        ->toBe(['slug' => 'lobby', 'name' => 'Lobby']);
});
