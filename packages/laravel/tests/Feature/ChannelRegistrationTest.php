<?php

use Forehall\Laravel\DefaultRoom;
use Forehall\Laravel\ForehallServiceProvider;
use Forehall\Laravel\Models\Room;
use Illuminate\Support\Facades\Log;
use Orchestra\Testbench\Factories\UserFactory;

it('keeps the app running when the broadcaster cannot start', function () {
    // Reverb with no key yet: Pusher's client refuses a null key.
    config([
        'broadcasting.default' => 'reverb',
        'broadcasting.connections.reverb' => ['driver' => 'reverb', 'key' => null, 'secret' => null, 'app_id' => null],
    ]);
    app('Illuminate\Broadcasting\BroadcastManager')->purge();
    Log::spy();

    (new ForehallServiceProvider(app()))->boot();

    Log::shouldHaveReceived('warning')
        ->withArgs(fn (string $message) => str_contains($message, 'presence channel'))
        ->once();

    $this->actingAs(UserFactory::new()->create())
        ->get(route('forehall.rooms.show', DefaultRoom::ensure()))
        ->assertOk();
});

it('registers the presence channel when the broadcaster works', function () {
    $channels = app('Illuminate\Broadcasting\BroadcastManager')->driver()->getChannels();

    expect($channels->keys()->all())->toContain(Room::PRESENCE_CHANNEL);
});
