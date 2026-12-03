<?php

namespace Forehall\Laravel;

use Illuminate\Contracts\Auth\Authenticatable;
use RuntimeException;

/**
 * How a user appears to others in a room: a pseudonymous id and a label.
 *
 * The id is an HMAC of the user's id keyed with the app key, so other
 * participants can't turn it back into the user id. The app's operator can
 * still link it to the account (they hold the key and the users table), so
 * for them it is personal information, not anonymous data. Today the same
 * person has the same id in every room, and changing APP_KEY changes every
 * id. Email is never shared; the name only when
 * `forehall.presence.show_names` is on.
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
