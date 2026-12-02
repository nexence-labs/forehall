<?php

use App\Models\User;
use Illuminate\Support\Facades\DB;

afterEach(function () {
    putenv('FOREHALL_REGISTRATION');
    unset($_ENV['FOREHALL_REGISTRATION'], $_SERVER['FOREHALL_REGISTRATION']);
});

it('keeps writes after a reboot inside a transaction that is rolled back', function () {
    bootWithEnv(['FOREHALL_REGISTRATION' => 'true']);

    // Without this, on Postgres the user below is committed and later tests
    // see it.
    expect(DB::transactionLevel())->toBeGreaterThanOrEqual(1);

    User::factory()->create(['email' => 'reboot@example.test']);
});

it('starts the next test with nothing a reboot left behind', function () {
    expect(User::query()->where('email', 'reboot@example.test')->exists())->toBeFalse();
});
