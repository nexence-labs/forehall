<?php

namespace App\Console\Commands;

use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use Illuminate\Support\Str;

/**
 * Fills in this app's Reverb id, key and secret in .env, so none is ever
 * shared through .env.example. Values already set are kept.
 */
#[Signature('forehall:reverb-keys {--force : Replace values that are already set}')]
#[Description('Generate the Reverb app id, key and secret in .env')]
class ReverbKeys extends Command
{
    public function handle(): int
    {
        $path = $this->laravel->environmentFilePath();

        if (! is_file($path)) {
            $this->components->error('No .env file. Copy .env.example to .env first.');

            return self::FAILURE;
        }

        $env = (string) file_get_contents($path);

        $values = [
            'REVERB_APP_ID' => (string) random_int(100_000, 999_999),
            'REVERB_APP_KEY' => Str::lower(Str::random(20)),
            'REVERB_APP_SECRET' => Str::lower(Str::random(32)),
        ];

        $changed = [];

        foreach ($values as $name => $value) {
            $pattern = '/^'.$name.'=(.*)$/m';

            if (preg_match($pattern, $env, $match) === 1) {
                if (trim($match[1], " \t\"'") !== '' && ! $this->option('force')) {
                    continue;
                }

                $env = (string) preg_replace($pattern, $name.'='.$value, $env, 1);
            } else {
                $env = rtrim($env, "\n")."\n".$name.'='.$value."\n";
            }

            $changed[] = $name;
        }

        file_put_contents($path, $env);

        if ($changed === []) {
            $this->components->info('Reverb keys are already set. Use --force to replace them.');
        } else {
            $this->components->info('Set '.implode(', ', $changed).' in .env.');
        }

        return self::SUCCESS;
    }
}
