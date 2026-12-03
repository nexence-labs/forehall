<?php

use Forehall\Laravel\DefaultRoom;
use Forehall\Laravel\Models\Room;
use Forehall\Laravel\Participant;
use Forehall\Laravel\Tests\Fixtures\User;
use Illuminate\Support\Facades\Gate;
use Illuminate\Testing\TestResponse;

function joinRoom(string $slug = 'default'): TestResponse
{
    return test()->postJson('/broadcasting/auth', [
        'socket_id' => '1234.5678',
        'channel_name' => 'presence-forehall.rooms.'.$slug,
    ]);
}

/** @return array{user_id: string, user_info: array<string, string>} */
function channelData(TestResponse $response): array
{
    return json_decode($response->assertOk()->json('channel_data'), true);
}

it('lets a signed-in user join the room', function () {
    DefaultRoom::ensure();
    $user = User::make();

    $this->actingAs($user);
    $data = channelData(joinRoom());

    expect($data['user_info'])->toBe(['id' => Participant::id($user), 'label' => Participant::label($user)]);
});

it('refuses a guest', function () {
    DefaultRoom::ensure();

    joinRoom()->assertForbidden();
});

it('refuses a room that does not exist', function () {
    $this->actingAs(User::make());

    joinRoom('nowhere')->assertForbidden();
});

it('shows other members an opaque id and a label, never the email, name or user id', function () {
    DefaultRoom::ensure();
    $user = User::make('Ada Example');

    $this->actingAs($user);
    $response = joinRoom();
    $data = channelData($response);

    expect(array_keys($data['user_info']))->toBe(['id', 'label'])
        ->and($data['user_info']['label'])->toStartWith('Guest ')
        // Laravel sends the user id to every member; the trait swaps it.
        ->and($data['user_id'])->toBe(Participant::id($user))
        ->and($data['user_id'])->not->toBe((string) $user->id)
        ->and($response->getContent())
        ->not->toContain('Ada')
        ->not->toContain('example.test');
});

it('adds only the name when show_names is on', function () {
    config(['forehall.presence.show_names' => true]);
    DefaultRoom::ensure();
    $user = User::make('Ada Example');

    $this->actingAs($user);
    $response = joinRoom();

    expect(channelData($response)['user_info'])->toBe([
        'id' => Participant::id($user),
        'label' => Participant::label($user),
        'name' => 'Ada Example',
    ])->and($response->getContent())->not->toContain('example.test');
});

it('asks the room policy who may join', function () {
    DefaultRoom::ensure();
    Gate::policy(Room::class, DenyingPolicy::class);

    $this->actingAs(User::make());

    joinRoom()->assertForbidden();
});

/** A stricter app policy, to show the channel follows it. */
class DenyingPolicy
{
    public function view(): bool
    {
        return false;
    }
}

it('refuses a room the app policy does not allow, even when the user may join another', function () {
    DefaultRoom::ensure();
    Room::query()->create(['slug' => 'other', 'name' => 'Other']);
    Gate::policy(Room::class, DefaultRoomOnlyPolicy::class);

    $this->actingAs(User::make());

    joinRoom('default')->assertOk();
    joinRoom('other')->assertForbidden();
});

it('gives a person the same participant id in every room today', function () {
    // Documented in the README: ids aren't scoped per room yet, so someone
    // in two rooms can be recognised across them.
    DefaultRoom::ensure();
    Room::query()->create(['slug' => 'other', 'name' => 'Other']);
    $user = User::make();

    $this->actingAs($user);

    expect(channelData(joinRoom('other'))['user_id'])
        ->toBe(channelData(joinRoom('default'))['user_id'])
        ->toBe(Participant::id($user));
});

it('refuses to make participant ids without an app key', function () {
    config(['app.key' => '']);

    Participant::id(User::make());
})->throws(RuntimeException::class, 'app key');

/** An app that has made a private room: only the default room is open. */
class DefaultRoomOnlyPolicy
{
    public function view(mixed $user, Room $room): bool
    {
        return $room->slug === 'default';
    }
}
