<?php

namespace Forehall\Laravel\Tests\Fixtures;

use Forehall\Laravel\Concerns\BroadcastsAsParticipant;
use Illuminate\Auth\MustVerifyEmail as MustVerifyEmailTrait;
use Illuminate\Contracts\Auth\MustVerifyEmail;
use Illuminate\Foundation\Auth\User as Authenticatable;

/** An app's user, as the starter has it: verifiable, broadcasting as a participant. */
class User extends Authenticatable implements MustVerifyEmail
{
    use BroadcastsAsParticipant;
    use MustVerifyEmailTrait;

    protected $table = 'users';

    protected $guarded = [];

    public static function make(string $name = 'Ada Example', bool $verified = true): self
    {
        return self::query()->create([
            'name' => $name,
            'email' => strtolower(str_replace(' ', '.', $name)).'@example.test',
            'password' => 'not-a-real-password',
            'email_verified_at' => $verified ? now() : null,
        ]);
    }
}
