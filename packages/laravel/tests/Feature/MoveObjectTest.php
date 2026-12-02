<?php

use Forehall\Laravel\DefaultRoom;
use Forehall\Laravel\Events\ObjectMoved;
use Forehall\Laravel\Models\Room;
use Forehall\Laravel\Models\RoomObject;
use Forehall\Laravel\Participant;
use Forehall\Laravel\Tests\Fixtures\User;
use Forehall\Laravel\Transform;
use Illuminate\Broadcasting\Broadcasters\Broadcaster;
use Illuminate\Broadcasting\BroadcastException;
use Illuminate\Support\Facades\Broadcast;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Log;
use Orchestra\Testbench\Factories\UserFactory;

function moved(): array
{
    return ['position' => [1, 0.5, -2], 'rotation' => [0, 1.5708, 0], 'scale' => [1, 1, 1]];
}

function cube(): RoomObject
{
    return DefaultRoom::ensure()->objects()->firstOrFail()->refresh();
}

function moveUrl(RoomObject $object): string
{
    return route('forehall.rooms.objects.move', ['room' => 'default', 'object' => $object->id]);
}

it('saves a move, counts it and sends it to everyone else in the room', function () {
    Event::fake([ObjectMoved::class]);
    $object = cube();
    $user = User::make();

    $this->actingAs($user)
        ->putJson(moveUrl($object), ['transform' => moved()], ['X-Socket-ID' => '1234.5678'])
        ->assertOk()
        ->assertExactJson(['object' => ['id' => $object->id, 'transform' => moved(), 'revision' => 1]]);

    $object->refresh();
    expect($object->transform)->toEqual(Transform::fromArray(moved()))
        ->and($object->revision)->toBe(1);

    Event::assertDispatchedTimes(ObjectMoved::class, 1);
    Event::assertDispatched(ObjectMoved::class, function (ObjectMoved $event) use ($object, $user) {
        return $event->socket === '1234.5678' // The mover is left out.
            && $event->broadcastOn()->name === 'presence-forehall.rooms.default'
            && $event->broadcastAs() === 'object.moved'
            && $event->broadcastWith() === [
                'object_id' => $object->id,
                'transform' => Transform::fromArray(moved())->toArray(),
                'revision' => 1,
                'sender' => Participant::id($user),
            ];
    });
});

it('sends no name, email or user id with a move', function () {
    Event::fake([ObjectMoved::class]);
    $user = User::make('Ada Example');

    $this->actingAs($user)->putJson(moveUrl(cube()), ['transform' => moved()])->assertOk();

    Event::assertDispatched(ObjectMoved::class, function (ObjectMoved $event) use ($user) {
        $payload = json_encode($event->broadcastWith());

        return ! str_contains($payload, 'Ada')
            && ! str_contains($payload, 'example.test')
            && $event->broadcastWith()['sender'] !== (string) $user->id;
    });
});

it('keeps the later of two moves', function () {
    Event::fake([ObjectMoved::class]);
    $object = cube();
    $later = ['position' => [3, 0, 3], 'rotation' => [0, 0, 0], 'scale' => [2, 2, 2]];

    $this->actingAs(User::make())->putJson(moveUrl($object), ['transform' => moved()])->assertOk();
    $this->putJson(moveUrl($object), ['transform' => $later])->assertOk()->assertJsonPath('object.revision', 2);

    $object->refresh();
    expect($object->transform)->toEqual(Transform::fromArray($later))
        ->and($object->revision)->toBe(2);
});

it('refuses a bad transform and saves and sends nothing', function (mixed $transform) {
    Event::fake([ObjectMoved::class]);
    $object = cube();

    $this->actingAs(User::make())
        ->putJson(moveUrl($object), ['transform' => $transform])
        ->assertUnprocessable()
        ->assertJsonValidationErrors('transform');

    $object->refresh();
    expect($object->transform)->toEqual(Transform::identity())
        ->and($object->revision)->toBe(0);
    Event::assertNotDispatched(ObjectMoved::class);
})->with([
    'missing' => [null],
    'not an object' => ['up'],
    'missing scale' => [['position' => [0, 0, 0], 'rotation' => [0, 0, 0]]],
    'a string number' => [['position' => ['1', 0, 0], 'rotation' => [0, 0, 0], 'scale' => [1, 1, 1]]],
    'two numbers' => [['position' => [1, 0], 'rotation' => [0, 0, 0], 'scale' => [1, 1, 1]]],
    'position out of bounds' => [['position' => [0, 1001, 0], 'rotation' => [0, 0, 0], 'scale' => [1, 1, 1]]],
    'scale out of bounds' => [['position' => [0, 0, 0], 'rotation' => [0, 0, 0], 'scale' => [1, 101, 1]]],
]);

it('refuses a non-finite number', function () {
    Event::fake([ObjectMoved::class]);
    $object = cube();

    // JSON can't spell infinity, but 1e999 decodes to it.
    $body = '{"transform":{"position":[1e999,0,0],"rotation":[0,0,0],"scale":[1,1,1]}}';

    $this->actingAs(User::make())
        ->call('PUT', moveUrl($object), [], [], [], [
            'CONTENT_TYPE' => 'application/json',
            'HTTP_ACCEPT' => 'application/json',
        ], $body)
        ->assertUnprocessable();

    expect($object->refresh()->revision)->toBe(0);
    Event::assertNotDispatched(ObjectMoved::class);
});

it('keeps the bounds configurable', function () {
    Event::fake([ObjectMoved::class]);
    config(['forehall.moves.max_position' => 5]);

    $this->actingAs(User::make())
        ->putJson(moveUrl(cube()), ['transform' => ['position' => [6, 0, 0], 'rotation' => [0, 0, 0], 'scale' => [1, 1, 1]]])
        ->assertUnprocessable();
});

it('falls back to the default bounds when the config is not a number', function () {
    Event::fake([ObjectMoved::class]);
    config(['forehall.moves.max_position' => 'far']);
    $this->actingAs(User::make());

    $this->putJson(moveUrl(cube()), ['transform' => ['position' => [999, 0, 0], 'rotation' => [0, 0, 0], 'scale' => [1, 1, 1]]])
        ->assertOk();
    $this->putJson(moveUrl(cube()), ['transform' => ['position' => [1001, 0, 0], 'rotation' => [0, 0, 0], 'scale' => [1, 1, 1]]])
        ->assertUnprocessable();
});

it('refuses a guest', function () {
    Event::fake([ObjectMoved::class]);
    $object = cube();

    $this->putJson(moveUrl($object), ['transform' => moved()])->assertUnauthorized();

    expect($object->refresh()->revision)->toBe(0);
    Event::assertNotDispatched(ObjectMoved::class);
});

it('refuses an unverified user while verification is on', function () {
    Event::fake([ObjectMoved::class]);
    $object = cube();

    $this->actingAs(User::make(verified: false))
        ->putJson(moveUrl($object), ['transform' => moved()])
        ->assertForbidden();

    expect($object->refresh()->revision)->toBe(0);
});

it('lets in a user the app does not ask to verify', function () {
    Event::fake([ObjectMoved::class]);

    // Testbench's user doesn't implement MustVerifyEmail, as when the
    // starter's verification switch is off.
    $this->actingAs(UserFactory::new()->unverified()->create())
        ->putJson(moveUrl(cube()), ['transform' => moved()])
        ->assertOk();
});

it('returns 404 for an object in another room', function () {
    Event::fake([ObjectMoved::class]);
    DefaultRoom::ensure();
    $other = Room::query()->create(['slug' => 'other', 'name' => 'Other']);
    $object = $other->objects()->create(['name' => 'Ball', 'transform' => Transform::identity()]);

    $this->actingAs(User::make())
        ->putJson(route('forehall.rooms.objects.move', ['room' => 'default', 'object' => $object->id]), ['transform' => moved()])
        ->assertNotFound();
});

it('limits how often one user can move', function () {
    Event::fake([ObjectMoved::class]);
    config(['forehall.moves.per_minute' => 2]);
    $object = cube();
    $this->actingAs(User::make());

    $this->putJson(moveUrl($object), ['transform' => moved()])->assertOk();
    $this->putJson(moveUrl($object), ['transform' => moved()])->assertOk();
    $this->putJson(moveUrl($object), ['transform' => moved()])->assertTooManyRequests();

    expect($object->refresh()->revision)->toBe(2);
});

it('keeps the move and logs it when the broadcast fails', function () {
    Broadcast::extend('unreachable', fn () => new class extends Broadcaster
    {
        public function auth($request)
        {
            return null;
        }

        public function validAuthenticationResponse($request, $result)
        {
            return null;
        }

        public function broadcast(array $channels, $event, array $payload = [])
        {
            throw new BroadcastException('Connection refused');
        }
    });
    config([
        'broadcasting.connections.unreachable' => ['driver' => 'unreachable'],
        'broadcasting.default' => 'unreachable',
    ]);
    Log::spy();
    $object = cube();

    $this->actingAs(User::make())
        ->putJson(moveUrl($object), ['transform' => moved()])
        ->assertOk()
        ->assertJsonPath('object.revision', 1);

    expect($object->refresh()->revision)->toBe(1);
    Log::shouldHaveReceived('warning')
        ->once()
        ->withArgs(fn (string $message, array $context) => str_contains($message, 'could not broadcast')
            && $context['revision'] === 1
            && $context['error'] === 'Connection refused');
});
