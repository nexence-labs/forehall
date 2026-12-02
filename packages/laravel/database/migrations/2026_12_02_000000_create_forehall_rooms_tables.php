<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('forehall_rooms', function (Blueprint $table) {
            $table->id();
            $table->string('slug')->unique();
            $table->string('name');
            $table->timestamps();
        });

        Schema::create('forehall_room_objects', function (Blueprint $table) {
            $table->id();
            $table->foreignId('room_id')
                ->constrained('forehall_rooms')
                ->cascadeOnDelete();
            $table->string('name');
            // Position, rotation (Euler, radians) and scale: see Transform.
            $table->json('transform');
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('forehall_room_objects');
        Schema::dropIfExists('forehall_rooms');
    }
};
