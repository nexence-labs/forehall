<?php

use App\Models\User;
use Forehall\Laravel\DefaultRoom;
use Illuminate\Auth\Notifications\VerifyEmail;
use Illuminate\Support\Env;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Route;

/** Boots the app again with these .env values, the way a deploy would. */
function bootWithEnv(array $env): void
{
    foreach ($env as $key => $value) {
        putenv("{$key}={$value}");
        $_ENV[$key] = $_SERVER[$key] = $value;
    }

    // Laravel's env reader lets .env overwrite variables it loaded itself
    // earlier. A fresh reader leaves the values set above alone, as a real
    // environment variable would be.
    Env::disablePutenv();
    Env::enablePutenv();

    test()->refreshApplication();
    test()->artisan('migrate');
}

afterEach(function () {
    foreach (['FOREHALL_REGISTRATION', 'FOREHALL_EMAIL_VERIFICATION', 'FOREHALL_PASSKEYS'] as $key) {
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

it('lets unverified users into the room while email verification is off', function () {
    DefaultRoom::ensure();

    $this->actingAs(User::factory()->unverified()->create())
        ->get('/rooms/default')
        ->assertOk();
});

it('keeps unverified users out of the room when email verification is on', function () {
    bootWithEnv(['FOREHALL_EMAIL_VERIFICATION' => 'true']);
    DefaultRoom::ensure();

    $this->actingAs(User::factory()->unverified()->create())
        ->get('/rooms/default')
        ->assertRedirect(route('verification.notice'));

    $this->actingAs(User::factory()->create())
        ->get('/rooms/default')
        ->assertOk();
});

it('offers the verification link on the profile page only when the switch is on', function () {
    $user = User::factory()->unverified()->create();

    $this->actingAs($user)->get(route('profile.edit'))
        ->assertInertia(fn ($page) => $page->where('mustVerifyEmail', false));

    bootWithEnv(['FOREHALL_EMAIL_VERIFICATION' => 'true']);
    $user = User::factory()->unverified()->create();

    $this->actingAs($user)->get(route('profile.edit'))
        ->assertInertia(fn ($page) => $page->where('mustVerifyEmail', true));
});

it('offers passkeys on the sign-in pages only when the switch is on', function () {
    $this->get(route('login'))
        ->assertInertia(fn ($page) => $page->where('canUsePasskeys', false));
    $this->actingAs(User::factory()->create())->get(route('password.confirm'))
        ->assertInertia(fn ($page) => $page->where('canUsePasskeys', false));

    bootWithEnv(['FOREHALL_PASSKEYS' => 'true']);

    $this->get(route('login'))
        ->assertInertia(fn ($page) => $page->where('canUsePasskeys', true));
    $this->actingAs(User::factory()->create())->get(route('password.confirm'))
        ->assertInertia(fn ($page) => $page->where('canUsePasskeys', true));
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
