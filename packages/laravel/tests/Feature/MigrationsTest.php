<?php

use Illuminate\Support\Facades\Schema;

it('creates the room tables', function () {
    expect(Schema::hasColumns('forehall_rooms', ['id', 'slug', 'name']))->toBeTrue()
        ->and(Schema::hasColumns('forehall_room_objects', ['id', 'room_id', 'name', 'transform']))->toBeTrue();
});

it('migrates once after an app publishes the migrations', function () {
    $published = database_path('migrations/2026_12_02_000000_create_forehall_rooms_tables.php');

    try {
        $this->artisan('vendor:publish', ['--tag' => 'forehall-migrations'])->assertSuccessful();

        expect(file_exists($published))->toBeTrue();

        $migrator = app('migrator');
        $names = array_keys($migrator->getMigrationFiles(
            array_merge([database_path('migrations')], $migrator->paths()),
        ));

        expect(array_values(array_filter($names, fn (string $name) => str_contains($name, 'forehall'))))
            ->toBe(['2026_12_02_000000_create_forehall_rooms_tables']);

        // The tables exist already; a second copy would fail here.
        $this->artisan('migrate')->assertSuccessful();
    } finally {
        if (file_exists($published)) {
            unlink($published);
        }
    }
});
