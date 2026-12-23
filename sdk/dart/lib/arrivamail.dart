/// ArrivaMail Dart client — thin, zero-dependency (dart:io HttpClient
/// + dart:convert). Follows the cross-language SDK contract
/// (sdk/SDK_CONTRACT.md): the same operations, the same typed errors.
///
/// ```dart
/// final am = ArrivaMail(apiKey: 'ak_live_…');
/// final inbox = await am.createInbox();
/// // use inbox['address'] in a third-party signup, then:
/// final result = await am.waitForCode(inbox['id'] as String);
/// print(result['code']); // already extracted as JSON
/// ```
library;

import 'dart:async';
import 'dart:convert';
import 'dart:io';

/// A typed ArrivaMail API error: the API's `{error:{code, message,
/// next_action}}` shape, carried — never a bare status code.
class ArrivaMailException implements Exception {
  ArrivaMailException(this.status, this.code, this.message, this.nextAction);

  final int status;
  final String code;
  final String message;
  final String? nextAction;

  @override
  String toString() =>
      'ArrivaMailException($status $code): $message'
      '${nextAction == null ? '' : ' — next: $nextAction'}';
}

/// One path segment, escaped.
String _enc(String segment) => Uri.encodeComponent(segment);

/// Refuse to send a key over plain http, except to this machine.
String _secureBase(String raw) {
  final u = Uri.tryParse(raw);
  final local =
      u != null && const ['localhost', '127.0.0.1', '::1'].contains(u.host);
  if (u == null ||
      u.host.isEmpty ||
      !(u.scheme == 'https' || (u.scheme == 'http' && local))) {
    throw ArrivaMailException(
        0,
        'insecure_base_url',
        'baseUrl must use https (plain http is accepted only for localhost), '
            'so an API key is never sent unencrypted.',
        'Use https://api.arrivamail.com.');
  }
  return raw;
}

class ArrivaMail {
  ArrivaMail({
    String? apiKey,
    String baseUrl = 'https://api.arrivamail.com',
    Duration timeout = const Duration(seconds: 140),
  })  : apiKey = apiKey ?? Platform.environment['ARRIVAMAIL_API_KEY'],
        baseUrl = _secureBase(baseUrl.replaceAll(RegExp(r'/+$'), '')),
        timeout = timeout;

  final String? apiKey;
  final String baseUrl;
  final Duration timeout;

  // Per inbox created by this client: the instant after which mail is new.
  // Starts at creation and moves to each message a wait returns, so a code
  // that lands before the wait begins is never missed and a code already
  // returned is never returned twice.
  final Map<String, String> _marks = {};
  void _mark(Object? inboxId, Object? at) {
    if (inboxId is! String || at is! String) return;
    if (_marks.length >= 10000) _marks.clear();
    _marks[inboxId] = at;
  }

  Future<Map<String, dynamic>> request(
    String method,
    String path, {
    Map<String, dynamic>? body,
    Map<String, String>? query,
    bool noAuth = false,
  }) async {
    final uri = Uri.parse('$baseUrl$path').replace(queryParameters: query);
    final client = HttpClient()..connectionTimeout = timeout;
    try {
      final req = await client.openUrl(method, uri);
      // The API never redirects; a 3xx is an error, never followed.
      req.followRedirects = false;
      req.headers.set(HttpHeaders.userAgentHeader, 'arrivamail-dart/0.2.0');
      req.headers.contentType = ContentType.json;
      if (!noAuth && (apiKey == null || apiKey!.isEmpty)) {
        throw ArrivaMailException(0, 'missing_api_key',
            'ArrivaMail: apiKey is required.', 'Set ARRIVAMAIL_API_KEY.');
      }
      if (!noAuth) {
        req.headers.set(HttpHeaders.authorizationHeader, 'Bearer $apiKey');
      }
      if (body != null) req.write(jsonEncode(body));
      final res = await req.close().timeout(timeout);
      final text = await res.transform(utf8.decoder).join().timeout(timeout);
      final decoded = text.isEmpty ? <String, dynamic>{} : jsonDecode(text);
      final map = decoded is Map<String, dynamic>
          ? decoded
          : <String, dynamic>{'data': decoded};
      if (res.statusCode < 200 || res.statusCode >= 300) {
        final err = (map['error'] as Map<String, dynamic>?) ?? const {};
        throw ArrivaMailException(
          res.statusCode,
          (err['code'] as String?) ?? 'http_${res.statusCode}',
          (err['message'] as String?) ?? 'ArrivaMail request failed.',
          err['next_action'] as String?,
        );
      }
      return map;
    } on IOException catch (e) {
      throw ArrivaMailException(0, 'network_error',
          'ArrivaMail: request to $path failed: $e', 'Check baseUrl / network and retry.');
    } on TimeoutException {
      throw ArrivaMailException(0, 'network_error',
          'ArrivaMail: request to $path timed out.', 'Retry.');
    } on FormatException {
      throw ArrivaMailException(0, 'invalid_response',
          'ArrivaMail: $path returned a body that is not JSON.', 'Retry.');
    } finally {
      client.close(force: true);
    }
  }

  /// POST /v1/sandbox/provision — mint a fenced sandbox account + key
  /// in one call, no credential needed. Returns the full provision
  /// payload (account_id, api_key, inbox, claim_url, first_job).
  Future<Map<String, dynamic>> provisionSandbox() =>
      request('POST', '/v1/sandbox/provision', body: {}, noAuth: true);

  /// POST /v1/inboxes — a live receiving inbox, immediately.
  Future<Map<String, dynamic>> createInbox(
          {String? label, String? domain, bool? persistent}) async {
    final inbox = await request('POST', '/v1/inboxes', body: {
      if (label != null) 'label': label,
      if (domain != null) 'domain': domain,
      if (persistent != null) 'persistent': persistent,
    });
    _mark(inbox['id'], inbox['created_at']);
    return inbox;
  }

  Future<Map<String, dynamic>> listInboxes() => request('GET', '/v1/inboxes');

  Future<Map<String, dynamic>> getInbox(String inboxId) =>
      request('GET', '/v1/inboxes/${_enc(inboxId)}');

  Future<Map<String, dynamic>> deleteInbox(String inboxId) =>
      request('DELETE', '/v1/inboxes/${_enc(inboxId)}');

  /// POST /v1/messages/send — [opts] carries fromInboxId (or from),
  /// to, subject, text/html, attachments, tags, … verbatim.
  Future<Map<String, dynamic>> send(Map<String, dynamic> opts) {
    final body = Map<String, dynamic>.from(opts);
    if (body.containsKey('fromInboxId')) {
      body['from_inbox_id'] = body.remove('fromInboxId');
    }
    return request('POST', '/v1/messages/send', body: body);
  }

  /// POST /v1/messages/{id}/reply — threading is set server-side.
  Future<Map<String, dynamic>> reply(
          String messageId, Map<String, dynamic> opts) =>
      request('POST', '/v1/messages/${_enc(messageId)}/reply', body: opts);

  Future<Map<String, dynamic>> listMessages(String inboxId,
          {int? limit}) =>
      request('GET', '/v1/inboxes/${_enc(inboxId)}/messages',
          query: {if (limit != null) 'limit': '$limit'});

  Future<Map<String, dynamic>> getMessage(String messageId) =>
      request('GET', '/v1/messages/${_enc(messageId)}');

  /// GET /v1/inboxes/{id}/wait — the blocking server-side wait. A
  /// timeout returns {status: "timeout", cursor} with HTTP 200;
  /// resume with since: cursor.
  Future<Map<String, dynamic>> waitFor(
    String inboxId, {
    String forWhat = 'code',
    int timeoutSeconds = 120,
    String? since,
    String? from,
    String? subject,
  }) async {
    // The server holds each request at most 120 s, so longer waits loop.
    final deadline = DateTime.now().add(Duration(seconds: timeoutSeconds));
    var cursor = since ?? _marks[inboxId];
    while (true) {
      final left = deadline.difference(DateTime.now()).inMilliseconds / 1000;
      final hold = left.ceil().clamp(1, 120);
      final result =
          await request('GET', '/v1/inboxes/${_enc(inboxId)}/wait', query: {
        'for': forWhat,
        'timeout': '$hold',
        if (cursor != null) 'since': cursor,
        if (from != null) 'from_contains': from,
        if (subject != null) 'subject_contains': subject,
      });
      if (result['status'] == 'matched') {
        final m = result['message'];
        if (_marks.containsKey(inboxId) && m is Map) {
          _mark(inboxId, m['received_at']);
        }
        return result;
      }
      if (result['cursor'] is String) cursor = result['cursor'] as String;
      if (!DateTime.now().isBefore(deadline)) return result;
    }
  }

  Future<Map<String, dynamic>> waitForCode(String inboxId,
          {int timeoutSeconds = 120, String? since}) =>
      waitFor(inboxId,
          forWhat: 'code', timeoutSeconds: timeoutSeconds, since: since);

  Future<Map<String, dynamic>> waitForLink(String inboxId,
          {int timeoutSeconds = 120, String? since}) =>
      waitFor(inboxId,
          forWhat: 'link', timeoutSeconds: timeoutSeconds, since: since);

  Future<Map<String, dynamic>> waitForMessage(String inboxId,
          {int timeoutSeconds = 120, String? since}) =>
      waitFor(inboxId,
          forWhat: 'message', timeoutSeconds: timeoutSeconds, since: since);

  /// POST /v1/jobs/verification — the one-call verification job:
  /// billed $0.01 only on completion.
  Future<Map<String, dynamic>> verificationJob({
    required String inboxId,
    int timeoutSeconds = 300,
    String? service,
  }) =>
      request('POST', '/v1/jobs/verification', body: {
        'inbox_id': inboxId,
        'timeout_s': timeoutSeconds,
        if (service != null) 'service': service,
      });

  Future<Map<String, dynamic>> getJob(String jobId) =>
      request('GET', '/v1/jobs/${_enc(jobId)}');

  /// POST /v1/jobs/verification/{id}/check — poll a verification job
  /// to completion (or timeout) server-side.
  Future<Map<String, dynamic>> checkVerificationJob(String jobId) =>
      request('POST', '/v1/jobs/verification/${_enc(jobId)}/check',
          body: const {});

  /// POST /v1/sandbox/inboxes/{id}/simulate — deterministic fixture
  /// mail (default code 042069) for rehearsals.
  Future<Map<String, dynamic>> simulate(String inboxId,
          {String scenario = 'code'}) =>
      request('POST', '/v1/sandbox/inboxes/${_enc(inboxId)}/simulate',
          body: {'scenario': scenario});

  Future<Map<String, dynamic>> me() => request('GET', '/v1/me');

  Future<Map<String, dynamic>> usage() => request('GET', '/v1/usage');
}
