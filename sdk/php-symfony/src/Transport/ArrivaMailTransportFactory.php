<?php

declare(strict_types=1);

namespace ArrivaMail\Symfony\Transport;

use ArrivaMail\Client;
use Symfony\Component\Mailer\Exception\UnsupportedSchemeException;
use Symfony\Component\Mailer\Transport\AbstractTransportFactory;
use Symfony\Component\Mailer\Transport\Dsn;
use Symfony\Component\Mailer\Transport\TransportInterface;

/**
 * Symfony Mailer transport factory for the "arrivamail" DSN scheme:
 *
 *   MAILER_DSN=arrivamail://API_KEY@default
 *
 * The DSN user is the ArrivaMail API key. Optional query options:
 *   inbox_id — send from this inbox id (else the message's From
 *              address, or the `from` option, decides)
 *   from     — a fixed From address (one of the account's inbox
 *              addresses)
 *   base_url — API host override (local development / self-hosted);
 *              defaults to https://api.arrivamail.com
 *
 * Register the factory as a service tagged "mailer.transport_factory"
 * (see this package's README) and FrameworkBundle routes the DSN to
 * it like any built-in transport.
 */
class ArrivaMailTransportFactory extends AbstractTransportFactory
{
    /**
     * Symfony Mailer 8 removed create() from AbstractTransportFactory —
     * factories implement it themselves. On 6.4/7 this overrides the
     * inherited create() with the same behaviour (scheme check, then
     * doCreate), so one class serves all supported majors.
     */
    public function create(#[\SensitiveParameter] Dsn $dsn): TransportInterface
    {
        return $this->doCreate($dsn);
    }

    protected function doCreate(Dsn $dsn): TransportInterface
    {
        if ('arrivamail' !== $dsn->getScheme()) {
            throw new UnsupportedSchemeException($dsn, 'arrivamail', $this->getSupportedSchemes());
        }

        $apiKey = $dsn->getUser();
        if (null === $apiKey || '' === $apiKey) {
            throw new \InvalidArgumentException('The ArrivaMail DSN must carry the API key as its user: arrivamail://API_KEY@default');
        }

        $client = new Client([
            'apiKey' => $apiKey,
            'baseUrl' => $dsn->getOption('base_url'),
        ]);

        return new ArrivaMailTransport(
            $client,
            $dsn->getOption('inbox_id'),
            $dsn->getOption('from'),
        );
    }

    protected function getSupportedSchemes(): array
    {
        return ['arrivamail'];
    }
}
