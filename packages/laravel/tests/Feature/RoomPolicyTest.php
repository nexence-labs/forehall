<?php

use Forehall\Laravel\DefaultRoom;
use Illuminate\Support\Facades\Gate;
use Orchestra\Testbench\Factories\UserFactory;

it('denies guests', function () {
    expect(Gate::forUser(null)->denies('view', DefaultRoom::ensure()))->toBeTrue();
});

it('lets any signed-in user into the room', function () {
    $user = UserFactory::new()->create();

    expect(Gate::forUser($user)->allows('view', DefaultRoom::ensure()))->toBeTrue();
});
