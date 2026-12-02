<?php

namespace App\Models;

use Database\Factories\UserFactory;
use Forehall\Laravel\Concerns\BroadcastsAsParticipant;
use Illuminate\Contracts\Auth\MustVerifyEmail;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Illuminate\Support\Carbon;
use Laravel\Fortify\Contracts\PasskeyUser;
use Laravel\Fortify\Features;
use Laravel\Fortify\PasskeyAuthenticatable;
use Laravel\Fortify\TwoFactorAuthenticatable;

/**
 * @property int $id
 * @property string $name
 * @property string $email
 * @property Carbon|null $email_verified_at
 * @property string $password
 * @property string|null $two_factor_secret
 * @property string|null $two_factor_recovery_codes
 * @property Carbon|null $two_factor_confirmed_at
 * @property string|null $remember_token
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 */
#[Fillable(['name', 'email', 'password'])]
#[Hidden(['password', 'two_factor_secret', 'two_factor_recovery_codes', 'remember_token'])]
class User extends Authenticatable implements MustVerifyEmail, PasskeyUser
{
    // Rooms' presence channels show an opaque id instead of the user's id.
    use BroadcastsAsParticipant;

    /** @use HasFactory<UserFactory> */
    use HasFactory, Notifiable, PasskeyAuthenticatable, TwoFactorAuthenticatable;

    /**
     * Email verification is a Fortify switch (FOREHALL_EMAIL_VERIFICATION).
     * While it's off, everyone counts as verified, so the `verified`
     * middleware never sends a user to a verification page that isn't there.
     */
    public function hasVerifiedEmail(): bool
    {
        return ! Features::enabled(Features::emailVerification()) || parent::hasVerifiedEmail();
    }

    /** Sends no verification mail while the switch is off. */
    public function sendEmailVerificationNotification(): void
    {
        if (Features::enabled(Features::emailVerification())) {
            parent::sendEmailVerificationNotification();
        }
    }

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
            /* @chisel-2fa */
            'two_factor_confirmed_at' => 'datetime',
            /* @end-chisel-2fa */
        ];
    }
}
