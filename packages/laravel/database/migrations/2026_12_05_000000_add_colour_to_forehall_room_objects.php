<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('forehall_room_objects', function (Blueprint $table) {
            // A palette token (see Palette), not a free colour. Existing
            // objects become clay. Colour changes count up `revision` too.
            $table->string('colour', 16)->default('clay')->after('revision');
        });
    }

    public function down(): void
    {
        Schema::table('forehall_room_objects', function (Blueprint $table) {
            $table->dropColumn('colour');
        });
    }
};
