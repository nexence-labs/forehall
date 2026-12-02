<?php

// S3 adds presence on purpose: Reverb, Echo and @forehall/presence. This
// replaced S2's check that there were no realtime packages.
it('ships presence on Reverb, with Echo and pusher-js pinned', function () {
    $composer = json_decode(file_get_contents(base_path('composer.json')), true);
    $package = json_decode(file_get_contents(base_path('package.json')), true);

    expect($composer['require'])->toHaveKey('laravel/reverb')
        ->and($package['dependencies'])->toMatchArray([
            '@forehall/presence' => 'workspace:*',
            'laravel-echo' => '2.6.3',
            'pusher-js' => '8.6.0',
        ]);
});

it('runs Reverb as its own Sail service on a configurable port', function () {
    $compose = file_get_contents(base_path('compose.yaml'));

    expect($compose)->toContain('  reverb:')
        ->toContain("'\${FORWARD_REVERB_PORT:-8080}:8080'")
        ->toContain('artisan reverb:start');
});

it('never allows every origin to connect to Reverb', function () {
    expect(config('reverb.apps.apps.0.allowed_origins'))->toBe(['localhost'])
        ->not->toContain('*');
});

it('seeds no user and ships no real secrets in .env.example', function () {
    $env = file_get_contents(base_path('.env.example'));

    expect($env)->toContain("APP_KEY=\n")
        ->toContain("SENTRY_LARAVEL_DSN=\n")
        ->toContain('SENTRY_SEND_DEFAULT_PII=false')
        // The setup step generates these; none is shared.
        ->toContain("REVERB_APP_ID=\n")
        ->toContain("REVERB_APP_KEY=\n")
        ->toContain("REVERB_APP_SECRET=\n")
        ->toContain('REVERB_ALLOWED_ORIGINS=localhost')
        ->not->toContain('REVERB_ALLOWED_ORIGINS=*');
});

it("points APP_URL at Sail's default port, where the README opens the app", function () {
    $env = file_get_contents(base_path('.env.example'));
    $compose = file_get_contents(base_path('compose.yaml'));

    // Passkeys check the browser's origin against APP_URL.
    expect($env)->toContain("APP_URL=http://localhost\n")
        ->and($compose)->toContain("'\${APP_PORT:-80}:80'");
});
