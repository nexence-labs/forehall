<?php

use App\Models\User;
use Illuminate\Auth\Notifications\VerifyEmail;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Route;

/** Boots the app again with these .env values, the way a deploy would. */
function bootWithEnv(array $env): void
{
    foreach ($env as $key => $value) {
        putenv("{$key}={$value}");
        $_ENV[$key] = $_SERVER[$key] = $value;
    }

    test()->refreshApplication();
    test()->artisan('migrate');
}

afterEach(function () {
    foreach (['FOREHALL_REGISTRATION', 'FOREHALL_EMAIL_VERIFICATION'] as $key) {
        putenv($key);
        unset($_ENV[$key], $_SERVER[$key]);
    }
});

it('has registration on by default', function () {
    expect(Route::has('register'))->toBeTrue();
    $this->get('/register')->assertOk();
});

it('turns registration off with one setting', function () {
    bootWithEnv(['FOREHALL_REGISTRATION' => 'false']);

    expect(Route::has('register'))->toBeFalse();
    $this->get('/register')->assertNotFound();
    $this->post('/register', [
        'name' => 'Blocked',
        'email' => 'blocked@example.test',
        'password' => 'a-long-enough-password',
        'password_confirmation' => 'a-long-enough-password',
    ])->assertNotFound();

    expect(User::query()->count())->toBe(0);
});

it('treats users as verified and sends no mail while email verification is off', function () {
    Notification::fake();

    $user = User::factory()->unverified()->create();
    $user->sendEmailVerificationNotification();

    expect($user->hasVerifiedEmail())->toBeTrue();
    Notification::assertNothingSent();
});

it('requires verification when email verification is turned on', function () {
    bootWithEnv(['FOREHALL_EMAIL_VERIFICATION' => 'true']);
    Notification::fake();

    $user = User::factory()->unverified()->create();
    $user->sendEmailVerificationNotification();

    expect($user->hasVerifiedEmail())->toBeFalse();
    Notification::assertSentTo($user, VerifyEmail::class);
});

it('throttles repeated failed sign-ins', function () {
    $user = User::factory()->create();

    foreach (range(1, 5) as $attempt) {
        $this->post(route('login.store'), ['email' => $user->email, 'password' => 'wrong'])
            ->assertSessionHasErrors('email');
    }

    // Fortify's login limiter allows five tries a minute. Even the right
    // password is refused after that.
    $this->post(route('login.store'), ['email' => $user->email, 'password' => 'password'])
        ->assertTooManyRequests();

    $this->assertGuest();
});
