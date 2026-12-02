<?php

namespace Database\Seeders;

use Forehall\Laravel\Database\Seeders\DefaultRoomSeeder;
use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    /**
     * Seed the application's database: the default room and its first
     * object. No users or passwords are seeded; register in the app.
     */
    public function run(): void
    {
        $this->call(DefaultRoomSeeder::class);
    }
}
