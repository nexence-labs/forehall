<?php

namespace Forehall\Laravel;

use Forehall\Laravel\Broadcasting\RoomChannel;
use Forehall\Laravel\Http\Controllers\ColourRoomObject;
use Forehall\Laravel\Http\Controllers\MoveRoomObject;
use Forehall\Laravel\Http\Controllers\ShowRoom;
use Forehall\Laravel\Models\Room;
use Forehall\Laravel\Policies\RoomPolicy;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Broadcast;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\ServiceProvider;
use Throwable;

class ForehallServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->mergeConfigFrom(__DIR__.'/../config/forehall.php', 'forehall');
    }

    public function boot(): void
    {
        $this->loadMigrationsFrom(__DIR__.'/../database/migrations');

        if ($this->app->runningInConsole()) {
            $this->publishes([
                __DIR__.'/../config/forehall.php' => config_path('forehall.php'),
            ], 'forehall-config');

            // Published under the same file names, not re-dated as
            // publishesMigrations() would: the migrator treats files with
            // the same name as one migration, so the app's copy replaces the
            // one loaded above instead of creating the tables a second time.
            $this->publishes([
                __DIR__.'/../database/migrations' => database_path('migrations'),
            ], 'forehall-migrations');
        }

        Gate::policy(Room::class, RoomPolicy::class);

        RateLimiter::for('forehall-moves', function (Request $request): Limit {
            $perMinute = config('forehall.moves.per_minute', 120);
            $user = $request->user();

            return Limit::perMinute(is_int($perMinute) ? $perMinute : 120)
                ->by($user !== null ? 'user:'.Participant::id($user) : 'ip:'.$request->ip());
        });

        $this->registerRoutes();
        $this->registerChannels();
    }

    private function registerChannels(): void
    {
        if (! config('forehall.presence.enabled', true)) {
            return;
        }

        // The app's broadcasting auth route (withBroadcasting) carries its
        // own middleware; give it the same as the room route.
        try {
            Broadcast::channel(Room::PRESENCE_CHANNEL, RoomChannel::class);
        } catch (Throwable $exception) {
            // A broadcaster that can't start (Reverb with no key yet, say)
            // must not take the whole app down: rooms run solo meanwhile.
            Log::warning('Forehall could not register the room presence channel; rooms run without presence.', [
                'error' => $exception->getMessage(),
            ]);
        }
    }

    private function registerRoutes(): void
    {
        if (! config('forehall.routes.enabled', true) || $this->app->routesAreCached()) {
            return;
        }

        /** @var array<int, string> $middleware */
        $middleware = config('forehall.routes.middleware', ['web', 'auth', 'verified']);
        /** @var string $prefix */
        $prefix = config('forehall.routes.prefix', 'rooms');
        /** @var string $name */
        $name = config('forehall.routes.name', 'forehall.rooms.show');
        /** @var string $moveName */
        $moveName = config('forehall.routes.move_name', 'forehall.rooms.objects.move');
        /** @var string $colourName */
        $colourName = config('forehall.routes.colour_name', 'forehall.rooms.objects.colour');

        Route::middleware($middleware)
            ->prefix($prefix)
            ->group(function () use ($name, $moveName, $colourName): void {
                Route::get('{room}', ShowRoom::class)->name($name);

                // Scoped: the object must belong to the room in the URL.
                Route::put('{room}/objects/{object}', MoveRoomObject::class)
                    ->middleware('throttle:forehall-moves')
                    ->scopeBindings()
                    ->name($moveName);

                // Shares the move rate limit: both change the same object.
                Route::put('{room}/objects/{object}/colour', ColourRoomObject::class)
                    ->middleware('throttle:forehall-moves')
                    ->scopeBindings()
                    ->name($colourName);
            });
    }
}
