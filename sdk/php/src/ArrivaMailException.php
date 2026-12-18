<?php

declare(strict_types=1);

namespace ArrivaMail;

/**
 * Typed ArrivaMail API error.
 *
 * Parsed from the server's error body:
 *   { "error": { "code", "message", "next_action", "request_id", "details"? } }
 *
 * The message is the standard exception message (getMessage()); the string
 * error code lives in $errorCode (also readable as ->code via __get, since
 * \Exception already owns a protected $code — the HTTP status is passed to
 * the parent constructor, so getCode() returns the status). Snake-case
 * aliases ->next_action and ->request_id are available via __get as well.
 * Network failures use $errorCode = "network_error" and $status = 0.
 */
class ArrivaMailException extends \Exception
{
    /** HTTP status code, or 0 for a network / client-side failure. */
    public int $status;

    /** Machine-readable error code, e.g. "missing_api_key", "network_error". */
    public string $errorCode;

    /** What the caller should do next, per the server (null when absent). */
    public ?string $nextAction;

    /** Server request id for support / log correlation (null when absent). */
    public ?string $requestId;

    /** Optional structured details from the server (null when absent). */
    public mixed $details;

    /**
     * @param array{status?: int, code?: string, message?: string, nextAction?: ?string, requestId?: ?string, details?: mixed} $opts
     */
    public function __construct(array $opts = [])
    {
        $this->status = $opts['status'] ?? 0;
        $this->errorCode = $opts['code'] ?? 'network_error';
        $this->nextAction = $opts['nextAction'] ?? null;
        $this->requestId = $opts['requestId'] ?? null;
        $this->details = $opts['details'] ?? null;

        parent::__construct($opts['message'] ?? $this->errorCode, $this->status);
    }

    /** Build from a decoded { "error": { ... } } response body. */
    public static function fromErrorBody(int $status, mixed $data, string $method, string $path): self
    {
        $err = (is_array($data) && isset($data['error']) && is_array($data['error']))
            ? $data['error']
            : [];

        return new self([
            'status' => $status,
            'code' => isset($err['code']) ? (string) $err['code'] : 'http_' . $status,
            'message' => isset($err['message'])
                ? (string) $err['message']
                : 'ArrivaMail: HTTP ' . $status . ' on ' . $method . ' ' . $path,
            'nextAction' => isset($err['next_action']) ? (string) $err['next_action'] : null,
            'requestId' => isset($err['request_id']) ? (string) $err['request_id'] : null,
            'details' => $err['details'] ?? null,
        ]);
    }

    /**
     * Aliases matching the wire shape / the other SDKs:
     * ->code, ->next_action, ->request_id.
     */
    public function __get(string $name): mixed
    {
        return match ($name) {
            'code' => $this->errorCode,
            'next_action' => $this->nextAction,
            'request_id' => $this->requestId,
            default => null,
        };
    }

    public function __isset(string $name): bool
    {
        return in_array($name, ['code', 'next_action', 'request_id'], true);
    }
}
