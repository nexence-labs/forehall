<?php

namespace Forehall\Laravel;

use Illuminate\Contracts\Support\Arrayable;
use JsonSerializable;

/**
 * Where an object sits in a room: position, rotation (Euler angles in
 * radians, XYZ order, as three.js uses) and scale, each three finite numbers.
 *
 * @phpstan-type Vector array{0: float, 1: float, 2: float}
 * @phpstan-type TransformArray array{position: Vector, rotation: Vector, scale: Vector}
 *
 * @implements Arrayable<string, Vector>
 */
final readonly class Transform implements Arrayable, JsonSerializable
{
    public const array PARTS = ['position', 'rotation', 'scale'];

    /** @var Vector */
    public array $position;

    /** @var Vector */
    public array $rotation;

    /** @var Vector */
    public array $scale;

    /**
     * @param  array<mixed>  $position
     * @param  array<mixed>  $rotation
     * @param  array<mixed>  $scale
     *
     * @throws InvalidTransform when a part isn't three finite numbers
     */
    public function __construct(array $position, array $rotation, array $scale)
    {
        $this->position = self::vector('position', $position);
        $this->rotation = self::vector('rotation', $rotation);
        $this->scale = self::vector('scale', $scale);
    }

    public static function identity(): self
    {
        return new self([0.0, 0.0, 0.0], [0.0, 0.0, 0.0], [1.0, 1.0, 1.0]);
    }

    /**
     * Builds a transform from untrusted input.
     *
     * @throws InvalidTransform when a part is missing, isn't a list of three
     *                          numbers, or holds NaN or an infinity
     */
    public static function fromArray(mixed $value): self
    {
        if (! is_array($value)) {
            throw new InvalidTransform('A transform must be an object with position, rotation and scale.');
        }

        $parts = [];

        foreach (self::PARTS as $part) {
            if (! array_key_exists($part, $value)) {
                throw new InvalidTransform("The transform is missing its {$part}.");
            }

            $vector = $value[$part];

            if (! is_array($vector)) {
                throw new InvalidTransform("The transform's {$part} must be a list of three numbers.");
            }

            $parts[$part] = $vector;
        }

        return new self($parts['position'], $parts['rotation'], $parts['scale']);
    }

    /**
     * @param  array<mixed>  $value
     * @return Vector
     */
    private static function vector(string $part, array $value): array
    {
        if (! array_is_list($value) || count($value) !== 3) {
            throw new InvalidTransform("The transform's {$part} must be a list of three numbers.");
        }

        $vector = [];

        foreach ($value as $number) {
            // Strings and booleans are refused, not coerced: a transform
            // comes from JSON, where numbers are numbers.
            if (! is_int($number) && ! is_float($number)) {
                throw new InvalidTransform("The transform's {$part} must be a list of three numbers.");
            }

            if (! is_finite((float) $number)) {
                throw new InvalidTransform("The transform's {$part} must hold finite numbers.");
            }

            $vector[] = (float) $number;
        }

        /** @var Vector $vector */
        return $vector;
    }

    /** @return TransformArray */
    public function toArray(): array
    {
        return [
            'position' => $this->position,
            'rotation' => $this->rotation,
            'scale' => $this->scale,
        ];
    }

    /** @return TransformArray */
    public function jsonSerialize(): array
    {
        return $this->toArray();
    }
}
