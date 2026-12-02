<?php

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Env;
use Tests\TestCase;

// The kit's class-based tests set up their own TestCase; this applies to the
// Pest files under tests/Feature/Forehall.
pest()->extend(TestCase::class)->use(RefreshDatabase::class)->in('Feature/Forehall');

/**
 * Boots the app again with these .env values, the way a deploy would.
 *
 * The new app opens a new database connection, outside the transaction
 * RefreshDatabase started. Without a transaction of its own, whatever a test
 * writes after this is committed and leaks into later tests on Postgres
 * (SQLite in memory hides it: the new connection is a new database).
 *
 * @param  array<string, string>  $env
 */
function bootWithEnv(array $env): void
{
    foreach ($env as $key => $value) {
        putenv("{$key}={$value}");
        $_ENV[$key] = $_SERVER[$key] = $value;
    }

    // Laravel's env reader lets .env overwrite variables it loaded itself
    // earlier. A fresh reader leaves the values set above alone, as a real
    // environment variable would be.
    Env::disablePutenv();
    Env::enablePutenv();

    test()->refreshApplication();
    test()->artisan('migrate');
    test()->beginDatabaseTransaction();
}
