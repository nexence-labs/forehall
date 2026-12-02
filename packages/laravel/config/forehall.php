<?php

return [

    /*
    | The room route: GET {prefix}/{room}, where {room} is the room's slug.
    | Turn it off to register your own route to the ShowRoom controller.
    */
    'routes' => [
        'enabled' => true,
        'prefix' => 'rooms',
        'middleware' => ['web', 'auth'],
        'name' => 'forehall.rooms.show',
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
