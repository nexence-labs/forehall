<?php

// forehall/laravel settings for this app. See packages/laravel/README.md.

return [

    'routes' => [
        'enabled' => true,
        'prefix' => 'rooms',
        // `verified` only bites when FOREHALL_EMAIL_VERIFICATION is on: with
        // it off, every user counts as verified (App\Models\User).
        'middleware' => ['web', 'auth', 'verified'],
        'name' => 'forehall.rooms.show',
    ],

    'inertia' => [
        'component' => 'rooms/show',
    ],

    'default_room' => [
        'slug' => 'default',
        'name' => 'Default room',
    ],

];
