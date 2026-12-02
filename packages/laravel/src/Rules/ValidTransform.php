<?php

namespace Forehall\Laravel\Rules;

use Closure;
use Forehall\Laravel\InvalidTransform;
use Forehall\Laravel\Transform;
use Illuminate\Contracts\Validation\ValidationRule;

/** Validates request input as a Transform: three parts of three finite numbers. */
class ValidTransform implements ValidationRule
{
    public function validate(string $attribute, mixed $value, Closure $fail): void
    {
        try {
            Transform::fromArray($value);
        } catch (InvalidTransform) {
            $fail('The :attribute must have a position, rotation and scale, each three finite numbers.');
        }
    }
}
