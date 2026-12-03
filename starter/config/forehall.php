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

    // Members of a room see each other's opaque id and a "Guest" label.
    // FOREHALL_PRESENCE_SHOW_NAMES=true also shows each user's name to
    // everyone in the room. Email is never shared.
    'presence' => [
        'enabled' => true,
        'show_names' => (bool) env('FOREHALL_PRESENCE_SHOW_NAMES', false),
    ],

    'inertia' => [
        'component' => 'rooms/show',
    ],

    'default_room' => [
        'slug' => 'default',
        'name' => 'Default room',
    ],

];
