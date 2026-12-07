<?php

use App\Models\User;
use Forehall\Laravel\DefaultRoom;
use Inertia\Testing\AssertableInertia as Assert;

beforeEach(function () {
    $this->seed();
});

it('seeds the default room and no users', function () {
    expect(DefaultRoom::ensure()->objects()->count())->toBe(1)
        ->and(User::query()->count())->toBe(0);
});

it('sends a guest to the login page', function () {
    $this->get('/rooms/default')->assertRedirect('/login');
});

it('lands a new user in the default room after registering', function () {
    $this->post(route('register.store'), [
        'name' => 'New Person',
        'email' => 'new@example.test',
        'password' => 'a-long-enough-password',
        'password_confirmation' => 'a-long-enough-password',
    ])->assertRedirect('/rooms/default');

    $this->assertAuthenticated();

    $this->get('/rooms/default')
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('rooms/show')
            ->where('room.slug', 'default')
            ->where('objects.0.name', 'Cube')
            ->has('objects.0.transform.position', 3));
});

it('lands a returning user in the default room after signing in', function () {
    $user = User::factory()->create();

    $this->post(route('login.store'), [
        'email' => $user->email,
        'password' => 'password',
    ])->assertRedirect('/rooms/default');
});

it('signs a user out', function () {
    $this->actingAs(User::factory()->create())
        ->post(route('logout'))
        ->assertRedirect('/');

    $this->assertGuest();
    $this->get('/rooms/default')->assertRedirect('/login');
});

it('shows the room to every signed-in user, without anyone else in the props', function () {
    $other = User::factory()->create(['name' => 'Someone Else', 'email' => 'else@example.test']);

    $response = $this->actingAs(User::factory()->create())->get('/rooms/default')->assertOk();

    expect(json_encode($response->viewData('page')['props']))
        ->not->toContain('else@example.test')
        ->not->toContain('Someone Else');
});

it('flags a local app, for the room\'s developer hints only', function (string $env, bool $local) {
    $this->app['env'] = $env;

    $this->actingAs(User::factory()->create())
        ->get('/rooms/default')
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page->where('isLocal', $local));
})->with([
    'local' => ['local', true],
    'production' => ['production', false],
    'testing' => ['testing', false],
]);
