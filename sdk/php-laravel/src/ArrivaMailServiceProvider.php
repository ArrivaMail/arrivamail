<?php

namespace ArrivaMail\Laravel;

use ArrivaMail\Client;
use ArrivaMail\Laravel\Transport\ArrivaMailTransport;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\ServiceProvider;

/**
 * ArrivaMail service provider.
 *
 * Binds the base PHP client as a container singleton built from
 * config/arrivamail.php, and registers the "arrivamail" mailer
 * transport (Mail::extend), so both work:
 *
 *   // config/mail.php:  'arrivamail' => ['transport' => 'arrivamail']
 *   Mail::mailer('arrivamail')->to($user)->send($mailable);
 *
 *   // anywhere: the full agent surface (inboxes, waits, jobs)
 *   $client = app(Client::class);
 *   $code = $client->waitForCode($inboxId)['code'] ?? null;
 */
class ArrivaMailServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->mergeConfigFrom(__DIR__ . '/../config/arrivamail.php', 'arrivamail');

        $this->app->singleton(Client::class, function ($app): Client {
            $cfg = $app['config']['arrivamail'] ?? [];
            return new Client([
                'apiKey' => $cfg['api_key'] ?? null,
                'baseUrl' => $cfg['base_url'] ?? null,
            ]);
        });
        $this->app->alias(Client::class, 'arrivamail');
    }

    public function boot(): void
    {
        $this->publishes([
            __DIR__ . '/../config/arrivamail.php' => config_path('arrivamail.php'),
        ], 'arrivamail-config');

        Mail::extend('arrivamail', function (array $config): ArrivaMailTransport {
            $cfg = $this->app['config']['arrivamail'] ?? [];
            return new ArrivaMailTransport(
                $this->app->make(Client::class),
                $cfg['from_inbox_id'] ?? null,
                $cfg['from_address'] ?? null,
            );
        });
    }
}
