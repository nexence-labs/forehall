<?php

namespace Forehall\Laravel\Casts;

use Forehall\Laravel\InvalidTransform;
use Forehall\Laravel\Transform;
use Illuminate\Contracts\Database\Eloquent\CastsAttributes;
use Illuminate\Database\Eloquent\Model;

/**
 * Stores a Transform as JSON. Invalid values are refused on the way in and
 * on the way out, so a bad row never reaches a page as NaN.
 *
 * @implements CastsAttributes<Transform|null, Transform|array<string, mixed>|null>
 */
class AsTransform implements CastsAttributes
{
    /** @param  array<string, mixed>  $attributes */
    public function get(Model $model, string $key, mixed $value, array $attributes): ?Transform
    {
        if ($value === null) {
            return null;
        }

        if (! is_string($value)) {
            throw new InvalidTransform("The stored {$key} is not JSON.");
        }

        return Transform::fromArray(json_decode($value, true, flags: JSON_THROW_ON_ERROR));
    }

    /**
     * @param  array<string, mixed>  $attributes
     * @return array<string, string|null>
     */
    public function set(Model $model, string $key, mixed $value, array $attributes): array
    {
        if ($value === null) {
            return [$key => null];
        }

        $transform = $value instanceof Transform ? $value : Transform::fromArray($value);

        return [$key => json_encode($transform, JSON_THROW_ON_ERROR | JSON_PRESERVE_ZERO_FRACTION)];
    }
}
