<?php

use App\Models\User;
use Forehall\Laravel\DefaultRoom;
use Forehall\Laravel\Participant;
use Illuminate\Support\Env;
use Illuminate\Testing\TestResponse;

const PRESENCE_ENV = [
    'BROADCAST_CONNECTION' => 'reverb',
    'REVERB_APP_ID' => '123456',
    'REVERB_APP_KEY' => 'test-key',
    'REVERB_APP_SECRET' => 'test-secret',
    // Nothing listens here: signing channel auth needs no server.
    'REVERB_HOST' => '127.0.0.1',
    'REVERB_PORT' => '9',
    'REVERB_SCHEME' => 'http',
];

/** Boots the app again with Reverb configured, plus these .env values. */
function bootPresence(array $env = []): void
{
    foreach ([...PRESENCE_ENV, ...$env] as $key => $value) {
        putenv("{$key}={$value}");
        $_ENV[$key] = $_SERVER[$key] = $value;
    }

    Env::disablePutenv();
    Env::enablePutenv();

    test()->refreshApplication();
    test()->artisan('migrate');
    DefaultRoom::ensure();
}

function joinDefaultRoom(): TestResponse
{
    return test()->postJson('/broadcasting/auth', [
        'socket_id' => '1234.5678',
        'channel_name' => 'presence-forehall.rooms.default',
    ]);
}

afterEach(function () {
    foreach ([...array_keys(PRESENCE_ENV), 'FOREHALL_EMAIL_VERIFICATION', 'FOREHALL_PRESENCE_SHOW_NAMES'] as $key) {
        putenv($key);
        unset($_ENV[$key], $_SERVER[$key]);
    }
});

it('lets a signed-in user join the room with an opaque id and a label only', function () {
    bootPresence();
    $user = User::factory()->create(['name' => 'Ada Example', 'email' => 'ada@example.test']);

    $this->actingAs($user);
    $response = joinDefaultRoom()->assertOk();
    $data = json_decode($response->json('channel_data'), true);

    expect($data['user_id'])->toBe(Participant::id($user))
        ->and($data['user_id'])->not->toBe((string) $user->id)
        ->and($data['user_info'])->toBe(['id' => Participant::id($user), 'label' => Participant::label($user)])
        ->and($response->getContent())->not->toContain('Ada')->not->toContain('example.test');
});

it('refuses a guest', function () {
    bootPresence();

    joinDefaultRoom()->assertUnauthorized();
});

it('needs a verified email while verification is on', function () {
    bootPresence(['FOREHALL_EMAIL_VERIFICATION' => 'true']);

    $this->actingAs(User::factory()->unverified()->create());
    joinDefaultRoom()->assertForbidden();

    $this->actingAs(User::factory()->create());
    joinDefaultRoom()->assertOk();
});

it('lets an unverified user in while verification is off', function () {
    bootPresence();

    $this->actingAs(User::factory()->unverified()->create());
    joinDefaultRoom()->assertOk();
});

it('shows names only when FOREHALL_PRESENCE_SHOW_NAMES is on', function () {
    bootPresence(['FOREHALL_PRESENCE_SHOW_NAMES' => 'true']);
    $user = User::factory()->create(['name' => 'Ada Example', 'email' => 'ada@example.test']);

    $this->actingAs($user);
    $response = joinDefaultRoom()->assertOk();

    expect(json_decode($response->json('channel_data'), true)['user_info'])
        ->toBe(['id' => Participant::id($user), 'label' => Participant::label($user), 'name' => 'Ada Example'])
        ->and($response->getContent())->not->toContain('example.test');
});

it('saves a move even when Reverb is not running', function () {
    bootPresence();
    $object = DefaultRoom::ensure()->objects()->firstOrFail();
    $transform = ['position' => [1, 0, 2], 'rotation' => [0, 0, 0], 'scale' => [1, 1, 1]];

    $this->actingAs(User::factory()->create())
        ->putJson(route('forehall.rooms.objects.move', ['room' => 'default', 'object' => $object->id]), ['transform' => $transform])
        ->assertOk()
        ->assertJsonPath('object.revision', 1);

    expect($object->refresh()->revision)->toBe(1);
});

it('refuses a move from an unverified user while verification is on', function () {
    bootPresence(['FOREHALL_EMAIL_VERIFICATION' => 'true']);
    $object = DefaultRoom::ensure()->objects()->firstOrFail();

    $this->actingAs(User::factory()->unverified()->create())
        ->putJson(route('forehall.rooms.objects.move', ['room' => 'default', 'object' => $object->id]), [
            'transform' => ['position' => [1, 0, 2], 'rotation' => [0, 0, 0], 'scale' => [1, 1, 1]],
        ])
        ->assertForbidden();

    expect($object->refresh()->revision)->toBe(0);
});

it('keeps the room working when Reverb has no keys yet', function () {
    bootPresence(['REVERB_APP_KEY' => '', 'REVERB_APP_SECRET' => '', 'REVERB_APP_ID' => '']);

    $this->actingAs(User::factory()->create())
        ->get('/rooms/default')
        ->assertOk();
});
