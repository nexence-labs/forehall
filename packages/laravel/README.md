# forehall/laravel

Rooms for Forehall apps on Laravel: the models, a policy and an Inertia room
route that a Forehall starter renders with `@forehall/space`.

**Status:** alpha, not yet on Packagist. The API will change. For now it is
used from inside the Forehall monorepo through a Composer path repository.

## What it adds

- **Models.** `Room` (found by `slug` in URLs) and `RoomObject` (a name and a
  `Transform`: position, rotation in radians, and scale, each three finite
  numbers, stored as JSON).
- **Migrations** for `forehall_rooms` and `forehall_room_objects`, loaded
  automatically. Publish them with `php artisan vendor:publish --tag=forehall-migrations`
  if you want copies.
- **A default room.** `DefaultRoom::ensure()`, or
  `Forehall\Laravel\Database\Seeders\DefaultRoomSeeder`, creates the room
  `default` with one cube. Running it again changes nothing.
- **A policy.** `RoomPolicy` lets anyone signed in into a room and keeps
  guests out. In v0.1 every signed-in user shares the default room.
- **A route.** `GET /rooms/{room}` (named `forehall.rooms.show`, behind
  `web` and `auth`) renders the Inertia page `rooms/show` with these props:

    ```json
    {
        "room": { "slug": "default", "name": "Default room" },
        "objects": [
            {
                "id": 1,
                "name": "Cube",
                "transform": {
                    "position": [0, 0, 0],
                    "rotation": [0, 0, 0],
                    "scale": [1, 1, 1]
                }
            }
        ]
    }
    ```

    The props never include users: not the viewer, and not anyone else.

- **Validation.** `Forehall\Laravel\Rules\ValidTransform` checks request input
  as a transform. Saving a model with a bad transform throws
  `InvalidTransform`.

It works with your app's own user model: nothing here refers to `App\Models\User`.

## Configuration

Publish `config/forehall.php` with `php artisan vendor:publish --tag=forehall-config`
to change the route prefix, middleware, route name, page component or the
default room's slug and name. Set `forehall.routes.enabled` to `false` to
register the `ShowRoom` controller on a route of your own.

## Requirements

PHP 8.4, Laravel 13 and `inertiajs/inertia-laravel` 3.

## Development

```bash
composer install
composer test      # Pest, through Orchestra Testbench
composer lint      # Pint
composer analyse   # Larastan
```

## Licence

MIT. See [LICENSE](./LICENSE). The software is provided "as is", without
warranty of any kind.
