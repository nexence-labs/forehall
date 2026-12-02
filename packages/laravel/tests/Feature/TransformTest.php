<?php

use Forehall\Laravel\DefaultRoom;
use Forehall\Laravel\InvalidTransform;
use Forehall\Laravel\Models\RoomObject;
use Forehall\Laravel\Rules\ValidTransform;
use Forehall\Laravel\Transform;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;

$valid = [
    'position' => [0, 1, 2],
    'rotation' => [0.0, 0.5, 0.0],
    'scale' => [1, 1, 1],
];

it('reads a valid transform as floats', function () use ($valid) {
    expect(Transform::fromArray($valid)->toArray())->toBe([
        'position' => [0.0, 1.0, 2.0],
        'rotation' => [0.0, 0.5, 0.0],
        'scale' => [1.0, 1.0, 1.0],
    ]);
});

it('refuses a bad transform', function (mixed $input) {
    Transform::fromArray($input);
})->throws(InvalidTransform::class)->with([
    'not an array' => 'position',
    'missing position' => [['rotation' => [0, 0, 0], 'scale' => [1, 1, 1]]],
    'missing scale' => [['position' => [0, 0, 0], 'rotation' => [0, 0, 0]]],
    'two numbers' => [['position' => [0, 0], 'rotation' => [0, 0, 0], 'scale' => [1, 1, 1]]],
    'four numbers' => [['position' => [0, 0, 0, 0], 'rotation' => [0, 0, 0], 'scale' => [1, 1, 1]]],
    'keyed vector' => [['position' => ['x' => 0, 'y' => 0, 'z' => 0], 'rotation' => [0, 0, 0], 'scale' => [1, 1, 1]]],
    'a numeric string' => [['position' => ['1', 0, 0], 'rotation' => [0, 0, 0], 'scale' => [1, 1, 1]]],
    'a boolean' => [['position' => [true, 0, 0], 'rotation' => [0, 0, 0], 'scale' => [1, 1, 1]]],
    'a null' => [['position' => [null, 0, 0], 'rotation' => [0, 0, 0], 'scale' => [1, 1, 1]]],
    'NaN' => [['position' => [NAN, 0, 0], 'rotation' => [0, 0, 0], 'scale' => [1, 1, 1]]],
    'infinity' => [['position' => [0, 0, 0], 'rotation' => [INF, 0, 0], 'scale' => [1, 1, 1]]],
    'minus infinity' => [['position' => [0, 0, 0], 'rotation' => [0, 0, 0], 'scale' => [1, 1, -INF]]],
]);

it('rejects a bad transform in request validation', function (mixed $transform) {
    $validator = Validator::make(['transform' => $transform], ['transform' => ['required', new ValidTransform]]);

    expect($validator->fails())->toBeTrue()
        ->and($validator->errors()->first('transform'))->toContain('finite numbers');
})->with([
    'missing rotation' => [['position' => [0, 0, 0], 'scale' => [1, 1, 1]]],
    'infinity' => [['position' => [INF, 0, 0], 'rotation' => [0, 0, 0], 'scale' => [1, 1, 1]]],
    'NaN' => [['position' => [0, 0, 0], 'rotation' => [0, NAN, 0], 'scale' => [1, 1, 1]]],
]);

it('passes a valid transform in request validation', function () use ($valid) {
    expect(Validator::make(['transform' => $valid], ['transform' => [new ValidTransform]])->passes())->toBeTrue();
});

it('checks a transform built with new as well', function () {
    new Transform([0, 0, 0], [0, 0, NAN], [1, 1, 1]);
})->throws(InvalidTransform::class);

it('refuses to save an object with a non-finite transform', function () {
    $room = DefaultRoom::ensure();

    $room->objects()->create([
        'name' => 'Broken',
        'transform' => ['position' => [INF, 0, 0], 'rotation' => [0, 0, 0], 'scale' => [1, 1, 1]],
    ]);
})->throws(InvalidTransform::class);

it('stores a transform as JSON and reads it back', function () use ($valid) {
    $object = DefaultRoom::ensure()->objects()->create(['name' => 'Box', 'transform' => $valid]);

    $stored = DB::table('forehall_room_objects')->where('id', $object->id)->value('transform');

    expect(json_decode($stored, true))->toBe([
        'position' => [0.0, 1.0, 2.0],
        'rotation' => [0.0, 0.5, 0.0],
        'scale' => [1.0, 1.0, 1.0],
    ])->and(RoomObject::query()->findOrFail($object->id)->transform)->toEqual(Transform::fromArray($valid));
});

it('refuses a stored row that was corrupted outside the model', function () {
    $object = DefaultRoom::ensure()->objects()->firstOrFail();
    DB::table('forehall_room_objects')->where('id', $object->id)
        ->update(['transform' => '{"position":[0,0],"rotation":[0,0,0],"scale":[1,1,1]}']);

    RoomObject::query()->findOrFail($object->id)->transform;
})->throws(InvalidTransform::class);
