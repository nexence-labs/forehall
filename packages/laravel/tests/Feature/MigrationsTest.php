<?php

use Illuminate\Support\Facades\Schema;

it('creates the room tables', function () {
    expect(Schema::hasColumns('forehall_rooms', ['id', 'slug', 'name']))->toBeTrue()
        ->and(Schema::hasColumns('forehall_room_objects', ['id', 'room_id', 'name', 'transform']))->toBeTrue();
});
