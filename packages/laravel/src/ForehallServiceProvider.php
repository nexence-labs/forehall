<?php

namespace Forehall\Laravel;

use Forehall\Laravel\Http\Controllers\ShowRoom;
use Forehall\Laravel\Models\Room;
use Forehall\Laravel\Policies\RoomPolicy;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\ServiceProvider;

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

        $this->registerRoutes();
    }

    private function registerRoutes(): void
    {
        if (! config('forehall.routes.enabled', true) || $this->app->routesAreCached()) {
            return;
        }

        /** @var array<int, string> $middleware */
        $middleware = config('forehall.routes.middleware', ['web', 'auth']);
        /** @var string $prefix */
        $prefix = config('forehall.routes.prefix', 'rooms');
        /** @var string $name */
        $name = config('forehall.routes.name', 'forehall.rooms.show');

        Route::middleware($middleware)
            ->prefix($prefix)
            ->group(function () use ($name): void {
                Route::get('{room}', ShowRoom::class)->name($name);
            });
    }
}
