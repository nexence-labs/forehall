<?php

return [

    /*
    | The room route: GET {prefix}/{room}, where {room} is the room's slug.
    | Turn it off to register your own route to the ShowRoom controller.
    | `verified` only has an effect when the app's User requires email
    | verification (implements MustVerifyEmail); otherwise it lets everyone
    | through. Give the app's broadcasting auth route the same middleware.
    */
    'routes' => [
        'enabled' => true,
        'prefix' => 'rooms',
        'middleware' => ['web', 'auth', 'verified'],
        'name' => 'forehall.rooms.show',
        // PUT {prefix}/{room}/objects/{object}: moves one object.
        'move_name' => 'forehall.rooms.objects.move',
        // PUT {prefix}/{room}/objects/{object}/colour: sets one object's
        // palette colour (clay, moss, ink, sand, rose or chalk).
        'colour_name' => 'forehall.rooms.objects.colour',
    ],

    /*
    | Moving objects. Each move is saved, then sent to everyone else in the
    | room. Values outside these bounds are refused with a 422.
    */
    'moves' => [
        'per_minute' => 120,
        'max_position' => 1000,
        'max_scale' => 100,
    ],

    /*
    | The room's presence channel. Members see each other's opaque id and a
    | "Guest" label. Turn on show_names to also share each user's name.
    | Email is never shared.
    */
    'presence' => [
        'enabled' => true,
        'show_names' => false,
    ],

    /*
    | The Inertia page component the room route renders.
    */
    'inertia' => [
        'component' => 'rooms/show',
    ],

    /*
    | The room DefaultRoom::ensure() and DefaultRoomSeeder create.
    */
    'default_room' => [
        'slug' => 'default',
        'name' => 'Default room',
    ],

];
