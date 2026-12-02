<?php

namespace Forehall\Laravel\Concerns;

use Forehall\Laravel\Participant;
use Illuminate\Contracts\Auth\Authenticatable;

/**
 * Add to your user model. Laravel puts the user's id in presence channel
 * data, where every member can read it; with this trait it sends the opaque
 * participant id instead.
 *
 * @phpstan-require-implements Authenticatable
 */
trait BroadcastsAsParticipant
{
    public function getAuthIdentifierForBroadcasting(): string
    {
        return Participant::id($this);
    }
}
