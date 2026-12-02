<?php

// S2 ships a solo room: presence, Reverb and Echo arrive in S3.
it('has no realtime packages yet', function () {
    $composer = file_get_contents(base_path('composer.json'));
    $package = file_get_contents(base_path('package.json'));

    foreach (['laravel/reverb', 'pusher/pusher-php-server'] as $name) {
        expect($composer)->not->toContain($name);
    }

    foreach (['laravel-echo', 'pusher-js', '@forehall/presence'] as $name) {
        expect($package)->not->toContain($name);
    }
});

it('seeds no user and ships no real secrets in .env.example', function () {
    $env = file_get_contents(base_path('.env.example'));

    expect($env)->toContain("APP_KEY=\n")
        ->toContain("SENTRY_LARAVEL_DSN=\n")
        ->toContain('SENTRY_SEND_DEFAULT_PII=false');
});
