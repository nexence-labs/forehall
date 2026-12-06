<?php

use Forehall\Laravel\DefaultRoom;
use Forehall\Laravel\Events\ObjectColoured;
use Forehall\Laravel\Events\ObjectMoved;
use Forehall\Laravel\Models\Room;
use Forehall\Laravel\Models\RoomObject;
use Forehall\Laravel\Palette;
use Forehall\Laravel\Participant;
use Forehall\Laravel\Tests\Fixtures\User;
use Forehall\Laravel\Transform;
use Illuminate\Support\Facades\Event;

function paintedCube(): RoomObject
{
    return DefaultRoom::ensure()->objects()->firstOrFail()->refresh();
}

function colourUrl(RoomObject $object): string
{
    return route('forehall.rooms.objects.colour', ['room' => 'default', 'object' => $object->id]);
}

it('starts an object as clay', function () {
    expect(paintedCube()->colour)->toBe(Palette::Clay)
        ->and(Palette::DEFAULT)->toBe(Palette::Clay)
        ->and((new RoomObject)->colour)->toBe(Palette::Clay);
});

it('has exactly the six palette tokens', function () {
    expect(array_map(fn (Palette $colour) => $colour->value, Palette::cases()))
        ->toBe(['clay', 'moss', 'ink', 'sand', 'rose', 'chalk']);
});

it('saves a colour, counts it and sends it to everyone else in the room', function () {
    Event::fake([ObjectColoured::class]);
    $object = paintedCube();
    $user = User::make();

    $this->actingAs($user)
        ->putJson(colourUrl($object), ['colour' => 'moss'], ['X-Socket-ID' => '1234.5678'])
        ->assertOk()
        ->assertExactJson(['object' => ['id' => $object->id, 'colour' => 'moss', 'revision' => 1]]);

    $object->refresh();
    expect($object->colour)->toBe(Palette::Moss)
        ->and($object->revision)->toBe(1)
        ->and($object->transform)->toEqual(Transform::identity());

    Event::assertDispatchedTimes(ObjectColoured::class, 1);
    Event::assertDispatched(ObjectColoured::class, function (ObjectColoured $event) use ($object, $user) {
        return $event->socket === '1234.5678'
            && $event->broadcastOn()->name === 'presence-forehall.rooms.default'
            && $event->broadcastAs() === 'object.coloured'
            && $event->broadcastWith() === [
                'object_id' => $object->id,
                'colour' => 'moss',
                'revision' => 1,
                'sender' => Participant::id($user),
            ];
    });
});

it('shares one revision between moves and colour changes', function () {
    Event::fake([ObjectColoured::class, ObjectMoved::class]);
    $object = paintedCube();
    $transform = ['position' => [1, 0, 0], 'rotation' => [0, 0, 0], 'scale' => [1, 1, 1]];
    $moveUrl = route('forehall.rooms.objects.move', ['room' => 'default', 'object' => $object->id]);
    $this->actingAs(User::make());

    $this->putJson($moveUrl, ['transform' => $transform])->assertJsonPath('object.revision', 1);
    $this->putJson(colourUrl($object), ['colour' => 'ink'])->assertJsonPath('object.revision', 2);
    $this->putJson($moveUrl, ['transform' => $transform])->assertJsonPath('object.revision', 3);
    $this->putJson(colourUrl($object), ['colour' => 'rose'])->assertJsonPath('object.revision', 4);

    // A client holding revision 4 ignores the earlier events by their
    // revision, whichever kind they are.
    Event::assertDispatched(ObjectMoved::class, fn (ObjectMoved $event) => $event->revision === 3);
    Event::assertDispatched(ObjectColoured::class, fn (ObjectColoured $event) => $event->revision === 2);

    $object->refresh();
    expect($object->colour)->toBe(Palette::Rose)
        ->and($object->revision)->toBe(4);
});

it('refuses an unknown or out-of-palette colour and saves and sends nothing', function (mixed $colour) {
    Event::fake([ObjectColoured::class]);
    $object = paintedCube();

    $this->actingAs(User::make())
        ->putJson(colourUrl($object), ['colour' => $colour])
        ->assertUnprocessable()
        ->assertJsonValidationErrors('colour');

    $object->refresh();
    expect($object->colour)->toBe(Palette::Clay)
        ->and($object->revision)->toBe(0);
    Event::assertNotDispatched(ObjectColoured::class);
})->with([
    'missing' => [null],
    'empty' => [''],
    'unknown token' => ['teal'],
    'a hex colour' => ['#ff0000'],
    'a display name' => ['Clay'],
    'a number' => [1],
    'a list' => [['clay']],
]);

it('takes a padded token as that token, because Laravel trims request strings', function () {
    Event::fake([ObjectColoured::class]);
    $object = paintedCube();

    $this->actingAs(User::make())
        ->putJson(colourUrl($object), ['colour' => ' moss '])
        ->assertOk()
        ->assertJsonPath('object.colour', 'moss');

    expect($object->refresh()->colour)->toBe(Palette::Moss);
});

it('refuses a guest', function () {
    Event::fake([ObjectColoured::class]);
    $object = paintedCube();

    $this->putJson(colourUrl($object), ['colour' => 'moss'])->assertUnauthorized();

    expect($object->refresh()->revision)->toBe(0);
    Event::assertNotDispatched(ObjectColoured::class);
});

it('returns 404 for an object in another room', function () {
    Event::fake([ObjectColoured::class]);
    DefaultRoom::ensure();
    $other = Room::query()->create(['slug' => 'other', 'name' => 'Other']);
    $object = $other->objects()->create(['name' => 'Ball', 'transform' => Transform::identity()]);

    $this->actingAs(User::make())
        ->putJson(route('forehall.rooms.objects.colour', ['room' => 'default', 'object' => $object->id]), ['colour' => 'moss'])
        ->assertNotFound();

    expect($object->refresh()->colour)->toBe(Palette::Clay);
});

it('shares the move rate limit', function () {
    Event::fake([ObjectColoured::class, ObjectMoved::class]);
    config(['forehall.moves.per_minute' => 2]);
    $object = paintedCube();
    $this->actingAs(User::make());

    $this->putJson(route('forehall.rooms.objects.move', ['room' => 'default', 'object' => $object->id]), [
        'transform' => ['position' => [0, 0, 0], 'rotation' => [0, 0, 0], 'scale' => [1, 1, 1]],
    ])->assertOk();
    $this->putJson(colourUrl($object), ['colour' => 'sand'])->assertOk();
    $this->putJson(colourUrl($object), ['colour' => 'chalk'])->assertTooManyRequests();

    expect($object->refresh()->colour)->toBe(Palette::Sand);
});
