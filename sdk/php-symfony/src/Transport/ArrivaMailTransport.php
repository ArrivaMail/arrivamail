<?php

declare(strict_types=1);

namespace ArrivaMail\Symfony\Transport;

use ArrivaMail\ArrivaMailException;
use ArrivaMail\Client;
use Symfony\Component\Mailer\SentMessage;
use Symfony\Component\Mailer\Transport\AbstractTransport;
use Symfony\Component\Mime\Email;
use Symfony\Component\Mime\Part\DataPart;

/**
 * Symfony Mailer transport for ArrivaMail (scheme "arrivamail",
 * created by ArrivaMailTransportFactory from the MAILER_DSN, or
 * constructed directly — see this package's README).
 *
 * Maps a Symfony Email onto POST /v1/messages/send through the base
 * PHP client: recipients, subject, text/html bodies and attachments
 * (as base64, the API's inline shape). The field mapping is the same
 * one the shipped Laravel transport (sdk/php-laravel) applies. The
 * sending inbox resolves in this order: X-ArrivaMail-Inbox-Id header
 * on the message, the transport's configured inbox id, the
 * transport's configured from address, and finally the message's own
 * From address (which the API accepts when it is one of the account's
 * inbox addresses).
 *
 * ArrivaMail refusals (typed errors: cap, guardrail approval, …) are
 * rethrown as ArrivaMailException so Symfony Mailer's failure
 * handling — and your logs — see the API's code and next_action, not
 * a transport mystery.
 */
class ArrivaMailTransport extends AbstractTransport
{
    public function __construct(
        private Client $client,
        private ?string $fromInboxId = null,
        private ?string $fromAddress = null,
    ) {
        parent::__construct();
    }

    protected function doSend(SentMessage $message): void
    {
        $email = $message->getOriginalMessage();
        if (!$email instanceof Email) {
            throw new ArrivaMailException(['code' => 'validation_failed', 'message' => 'ArrivaMail transport can only send Symfony Email messages.']);
        }

        $addresses = static fn (?array $list): array => array_map(
            static fn ($a): string => $a->getAddress(),
            $list ?? []
        );

        $headers = $email->getHeaders();
        $inboxId = $this->fromInboxId;
        if ($headers->has('X-ArrivaMail-Inbox-Id')) {
            $inboxId = $headers->get('X-ArrivaMail-Inbox-Id')?->getBodyAsString() ?: $inboxId;
        }

        $payload = [
            'to' => $addresses($email->getTo()),
            'cc' => $addresses($email->getCc()),
            'bcc' => $addresses($email->getBcc()),
            'subject' => $email->getSubject() ?? '',
            'text' => $email->getTextBody(),
            'html' => $email->getHtmlBody(),
        ];
        // The API takes one Reply-To address; a contact form needs it.
        $replyTo = $addresses($email->getReplyTo());
        if ($replyTo) {
            $payload['reply_to'] = $replyTo[0];
        }
        if ($inboxId) {
            $payload['fromInboxId'] = $inboxId;
        } else {
            $from = $email->getFrom();
            $payload['from'] = $this->fromAddress ?? ($from ? $from[0]->getAddress() : null);
        }

        $attachments = [];
        foreach ($email->getAttachments() as $part) {
            if ($part instanceof DataPart) {
                $attachment = [
                    'filename' => $part->getFilename() ?? 'attachment',
                    'content_type' => $part->getMediaType() . '/' . $part->getMediaSubtype(),
                    'content_base64' => base64_encode($part->getBody()),
                ];
                // An embedded picture is shown in the body through its cid.
                $name = $part->getName();
                if ($name !== null && str_contains((string) $email->getHtmlBody(), 'cid:' . $name)) {
                    $attachment['content_id'] = $name;
                } elseif ($part->hasContentId()) {
                    $attachment['content_id'] = $part->getContentId();
                }
                $attachments[] = $attachment;
            }
        }
        if ($attachments) {
            $payload['attachments'] = $attachments;
        }

        $payload = array_filter($payload, static fn ($v) => $v !== null && $v !== []);
        $this->client->send($payload);
    }

    public function __toString(): string
    {
        return 'arrivamail';
    }
}
