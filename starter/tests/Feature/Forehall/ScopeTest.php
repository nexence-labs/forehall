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

it("points APP_URL at Sail's default port, where the README opens the app", function () {
    $env = file_get_contents(base_path('.env.example'));
    $compose = file_get_contents(base_path('compose.yaml'));

    // Passkeys check the browser's origin against APP_URL.
    expect($env)->toContain("APP_URL=http://localhost\n")
        ->and($compose)->toContain("'\${APP_PORT:-80}:80'");
});
