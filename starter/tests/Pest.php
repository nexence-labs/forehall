<?php

use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

// The kit's class-based tests set up their own TestCase; this applies to the
// Pest files under tests/Feature/Forehall.
pest()->extend(TestCase::class)->use(RefreshDatabase::class)->in('Feature/Forehall');
