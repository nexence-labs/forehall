<?php

namespace Forehall\Laravel;

use Illuminate\Contracts\Auth\Authenticatable;
use RuntimeException;

/**
 * How a user appears to others in a room: an opaque id and a label. The id
 * is derived from the user's id with the app key, so other participants
 * can't read or guess the real one. Email is never shared; the name only
 * when `forehall.presence.show_names` is on.
 */
final class Participant
{
    public static function id(Authenticatable $user): string
    {
        $identifier = $user->getAuthIdentifier();

        if (! is_int($identifier) && ! is_string($identifier)) {
            throw new RuntimeException('Forehall needs a user id that is an integer or a string.');
        }

        $key = config('app.key');

        if (! is_string($key) || $key === '') {
            throw new RuntimeException('Forehall needs an app key to make participant ids. Run php artisan key:generate.');
        }

        return substr(hash_hmac('sha256', 'forehall-participant:'.$identifier, $key), 0, 24);
    }

    public static function label(Authenticatable $user): string
    {
        return 'Guest '.strtoupper(substr(self::id($user), 0, 4));
    }

    /**
     * What other members of a room's presence channel see.
     *
     * @return array{id: string, label: string, name?: string}
     */
    public static function member(Authenticatable $user): array
    {
        $member = ['id' => self::id($user), 'label' => self::label($user)];

        $name = data_get($user, 'name');

        if (config('forehall.presence.show_names', false) === true && is_string($name) && $name !== '') {
            $member['name'] = $name;
        }

        return $member;
    }
}
