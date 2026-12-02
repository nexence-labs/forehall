<?php

beforeEach(function () {
    $this->envDir = sys_get_temp_dir().'/forehall-reverb-keys-'.bin2hex(random_bytes(4));
    mkdir($this->envDir);
    $this->app->useEnvironmentPath($this->envDir);
    $this->envFile = $this->envDir.'/.env';
});

afterEach(function () {
    @unlink($this->envFile);
    @rmdir($this->envDir);
});

function envValue(string $file, string $name): ?string
{
    return preg_match('/^'.$name.'=(.*)$/m', file_get_contents($file), $m) === 1 ? $m[1] : null;
}

it('fills in blank Reverb keys and leaves the rest of .env alone', function () {
    file_put_contents($this->envFile, "APP_NAME=Forehall\nREVERB_APP_ID=\nREVERB_APP_KEY=\nREVERB_APP_SECRET=\nREVERB_HOST=reverb\n");

    $this->artisan('forehall:reverb-keys')->assertSuccessful();

    expect(envValue($this->envFile, 'REVERB_APP_ID'))->toMatch('/^\d{6}$/')
        ->and(envValue($this->envFile, 'REVERB_APP_KEY'))->toMatch('/^[a-z0-9]{20}$/')
        ->and(envValue($this->envFile, 'REVERB_APP_SECRET'))->toMatch('/^[a-z0-9]{32}$/')
        ->and(envValue($this->envFile, 'APP_NAME'))->toBe('Forehall')
        ->and(envValue($this->envFile, 'REVERB_HOST'))->toBe('reverb');
});

it('keeps keys that are already set unless forced', function () {
    file_put_contents($this->envFile, "REVERB_APP_ID=111111\nREVERB_APP_KEY=mykey\nREVERB_APP_SECRET=mysecret\n");

    $this->artisan('forehall:reverb-keys')->assertSuccessful();
    expect(envValue($this->envFile, 'REVERB_APP_KEY'))->toBe('mykey');

    $this->artisan('forehall:reverb-keys', ['--force' => true])->assertSuccessful();
    expect(envValue($this->envFile, 'REVERB_APP_KEY'))->not->toBe('mykey')
        ->and(envValue($this->envFile, 'REVERB_APP_SECRET'))->not->toBe('mysecret');
});

it('adds the keys when .env has no lines for them', function () {
    file_put_contents($this->envFile, "APP_NAME=Forehall\n");

    $this->artisan('forehall:reverb-keys')->assertSuccessful();

    expect(envValue($this->envFile, 'REVERB_APP_KEY'))->toMatch('/^[a-z0-9]{20}$/');
});

it('fails without a .env file', function () {
    $this->artisan('forehall:reverb-keys')->assertFailed();
});
