<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('forehall_room_objects', function (Blueprint $table) {
            // Counts the moves. Clients use it to ignore events older than
            // the state they hold; timestamps are too coarse for that.
            $table->unsignedBigInteger('revision')->default(0)->after('transform');
        });
    }

    public function down(): void
    {
        Schema::table('forehall_room_objects', function (Blueprint $table) {
            $table->dropColumn('revision');
        });
    }
};
