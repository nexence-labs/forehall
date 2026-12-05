<?php

use Forehall\Laravel\DefaultRoom;
use Forehall\Laravel\Palette;
use Forehall\Laravel\Transform;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

it('creates the room tables', function () {
    expect(Schema::hasColumns('forehall_rooms', ['id', 'slug', 'name']))->toBeTrue()
        ->and(Schema::hasColumns('forehall_room_objects', ['id', 'room_id', 'name', 'transform', 'revision', 'colour']))->toBeTrue();
});

it('migrates once after an app publishes the migrations', function () {
    $published = [
        database_path('migrations/2026_12_02_000000_create_forehall_rooms_tables.php'),
        database_path('migrations/2026_12_02_100000_add_revision_to_forehall_room_objects.php'),
        database_path('migrations/2026_12_05_000000_add_colour_to_forehall_room_objects.php'),
    ];

    try {
        $this->artisan('vendor:publish', ['--tag' => 'forehall-migrations'])->assertSuccessful();

        foreach ($published as $file) {
            expect(file_exists($file))->toBeTrue();
        }

        $migrator = app('migrator');
        $names = array_keys($migrator->getMigrationFiles(
            array_merge([database_path('migrations')], $migrator->paths()),
        ));

        expect(array_values(array_filter($names, fn (string $name) => str_contains($name, 'forehall'))))
            ->toBe([
                '2026_12_02_000000_create_forehall_rooms_tables',
                '2026_12_02_100000_add_revision_to_forehall_room_objects',
                '2026_12_05_000000_add_colour_to_forehall_room_objects',
            ]);

        // The tables exist already; a second copy would fail here.
        $this->artisan('migrate')->assertSuccessful();
    } finally {
        foreach ($published as $file) {
            if (file_exists($file)) {
                unlink($file);
            }
        }
    }
});

it('starts existing objects at revision 0', function () {
    $room = DefaultRoom::ensure();

    expect($room->objects()->firstOrFail()->refresh()->revision)->toBe(0);
});

it('starts existing objects as clay', function () {
    $room = DefaultRoom::ensure();

    // Written straight to the table, as rows from before the migration are.
    DB::table('forehall_room_objects')->insert([
        'room_id' => $room->id,
        'name' => 'Old ball',
        'transform' => json_encode(Transform::identity()->toArray()),
    ]);

    expect(DB::table('forehall_room_objects')->where('name', 'Old ball')->value('colour'))->toBe('clay')
        ->and($room->objects()->firstOrFail()->refresh()->colour)->toBe(Palette::Clay);
});
