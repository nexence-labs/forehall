<?php

use Illuminate\Support\Facades\Route;
use Laravel\Fortify\Features;

Route::inertia('/', 'welcome', [
    'canRegister' => Features::enabled(Features::registration()),
])->name('home');

// The room route, /rooms/{room}, comes from forehall/laravel
// (config/forehall.php). Signing in lands on /rooms/default.

require __DIR__.'/settings.php';
