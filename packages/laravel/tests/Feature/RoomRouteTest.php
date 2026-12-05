<?php

use Forehall\Laravel\DefaultRoom;
use Forehall\Laravel\Transform;
use Inertia\Testing\AssertableInertia as Assert;
use Orchestra\Testbench\Factories\UserFactory;

it('sends a guest to the login page', function () {
    DefaultRoom::ensure();

    $this->get('/rooms/default')->assertRedirect('/login');
});

it('shows a signed-in user the room and its objects', function () {
    $room = DefaultRoom::ensure();
    $object = $room->objects()->firstOrFail();
    $object->update(['transform' => new Transform([1, 2.5, -3], [0, 1.5708, 0], [2, 2, 2])]);

    $this->actingAs(UserFactory::new()->create())
        ->get(route('forehall.rooms.show', $room))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('rooms/show')
            ->where('room', ['slug' => 'default', 'name' => 'Default room'])
            ->has('objects', 1)
            ->where('objects.0', [
                'id' => $object->id,
                'name' => 'Cube',
                // As the page receives it: JSON drops a whole float's ".0".
                'transform' => [
                    'position' => [1, 2.5, -3],
                    'rotation' => [0, 1.5708, 0],
                    'scale' => [2, 2, 2],
                ],
                'revision' => 0,
                'colour' => 'clay',
            ]));
});

it('returns 404 for a room that does not exist', function () {
    $this->actingAs(UserFactory::new()->create())
        ->get('/rooms/nowhere')
        ->assertNotFound();
});

it('never puts other users in the room props', function () {
    $room = DefaultRoom::ensure();
    $other = UserFactory::new()->create(['name' => 'Other Person', 'email' => 'other@example.test']);
    $viewer = UserFactory::new()->create(['name' => 'The Viewer', 'email' => 'viewer@example.test']);

    $response = $this->actingAs($viewer)->get(route('forehall.rooms.show', $room));

    $props = json_encode($response->viewData('page')['props']);

    expect($props)
        ->not->toContain('other@example.test')
        ->not->toContain('Other Person')
        ->not->toContain('viewer@example.test')
        ->not->toContain('The Viewer')
        ->and(array_keys($response->viewData('page')['props']))
        ->not->toContain('user', 'users', 'auth');

    $response->assertInertia(fn (Assert $page) => $page
        ->has('room', fn (Assert $room) => $room->hasAll(['slug', 'name']))
        ->has('objects.0', fn (Assert $object) => $object->hasAll(['id', 'name', 'transform', 'colour', 'revision'])));

    expect($other->id)->not->toBe($viewer->id);
});

it('puts verified on the room routes by default', function () {
    // TestCase sets the middleware for every other test, so read the
    // package's own default from its config file.
    $defaults = require __DIR__.'/../../config/forehall.php';

    expect($defaults['routes']['middleware'])->toBe(['web', 'auth', 'verified']);
});
