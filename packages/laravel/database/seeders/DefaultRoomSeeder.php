<?php

namespace Forehall\Laravel\Database\Seeders;

use Forehall\Laravel\DefaultRoom;
use Illuminate\Database\Seeder;

/** Creates the default room and its first object. Safe to run again. */
class DefaultRoomSeeder extends Seeder
{
    public function run(): void
    {
        DefaultRoom::ensure();
    }
}
