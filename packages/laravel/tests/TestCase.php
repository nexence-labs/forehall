<?php

namespace Forehall\Laravel\Tests;

use Forehall\Laravel\ForehallServiceProvider;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Broadcast;
use Inertia\ServiceProvider as InertiaServiceProvider;
use Orchestra\Testbench\Attributes\WithMigration;
use Orchestra\Testbench\TestCase as Orchestra;

#[WithMigration]
abstract class TestCase extends Orchestra
{
    use RefreshDatabase;

    protected function getPackageProviders($app): array
    {
        return [InertiaServiceProvider::class, ForehallServiceProvider::class];
    }

    protected function defineEnvironment($app): void
    {
        $app['config']->set('database.default', 'testing');
        $app['config']->set('app.key', 'base64:'.base64_encode(str_repeat('k', 32)));
        // The page components live in the app, not in this package.
        $app['config']->set('inertia.testing.ensure_pages_exist', false);
        $app['config']->set('view.paths', [__DIR__.'/views']);
        // As the starter has it. Users who don't implement MustVerifyEmail
        // (Testbench's own) pass, as they do when verification is off.
        $app['config']->set('forehall.routes.middleware', ['web', 'auth', 'verified']);
        // Pusher's protocol, as Reverb speaks it. Signing channel auth needs
        // no server; nothing connects to this host.
        $app['config']->set('broadcasting.default', 'pusher');
        $app['config']->set('broadcasting.connections.pusher', [
            'driver' => 'pusher',
            'key' => 'test-key',
            'secret' => 'test-secret',
            'app_id' => 'test-app',
            'options' => ['host' => '127.0.0.1', 'port' => 9, 'scheme' => 'http', 'useTLS' => false],
        ]);
    }

    protected function defineRoutes($router): void
    {
        // The auth middleware sends guests to the app's named login route.
        $router->get('/login', fn () => 'login')->name('login');
        $router->get('/email/verify', fn () => 'verify')->name('verification.notice');

        // Only `web`, so the tests show the channel itself refuses guests.
        Broadcast::routes(['middleware' => ['web']]);
    }
}
