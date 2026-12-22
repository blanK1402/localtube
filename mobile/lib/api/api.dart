import 'dart:async';
import 'dart:convert';

import 'package:http/http.dart' as http;

/// A request the API refused, with the reason in Spanish when the API gives one.
class ApiException implements Exception {
  ApiException(this.status, this.message, {this.code});

  final int status;
  final String message;
  final String? code;

  bool get unauthorized => status == 401;

  @override
  String toString() => message;
}

/// Talks to the LocalTube API (`<server>/api/v1`). The token signs every JSON request; the media
/// routes (`/file`, posters, thumbnails, subtitles) need no header, as in the web app.
class Api {
  Api(this.server, {this.token, this.onUnauthorized});

  /// `http://192.168.0.101:8100`, with no trailing slash.
  final String server;
  String? token;

  /// Called when a request that carried the token gets a 401: the session is over.
  final void Function()? onUnauthorized;

  final http.Client _client = http.Client();

  static const _timeout = Duration(seconds: 60);

  String get base => '$server/api/v1';

  /// An absolute address for a path of the API (`/videos/1/file`) or of the server (`/cache/...`).
  String url(String path) {
    if (path.startsWith('http://') || path.startsWith('https://')) return path;
    if (path.startsWith('/cache') || path.startsWith('/api/')) return '$server$path';
    return '$base$path';
  }

  /// A picture address as the API gives it: absolute, a `/cache` path, or null.
  String? image(String? path) => path == null || path.isEmpty ? null : url(path);

  Map<String, String> get _headers => {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        'Accept-Language': 'es',
        if (token != null) 'Authorization': 'Bearer $token',
      };

  Future<dynamic> get(String path, {Map<String, String>? query}) =>
      _send('GET', path, query: query);

  Future<dynamic> post(String path, [Object? body]) => _send('POST', path, body: body);

  Future<dynamic> put(String path, Object? body) => _send('PUT', path, body: body);

  Future<dynamic> patch(String path, Object? body) => _send('PATCH', path, body: body);

  Future<dynamic> delete(String path) => _send('DELETE', path);

  Future<dynamic> _send(String method, String path, {Object? body, Map<String, String>? query}) async {
    var uri = Uri.parse('$base$path');
    if (query != null && query.isNotEmpty) {
      uri = uri.replace(queryParameters: {...uri.queryParameters, ...query});
    }
    final request = http.Request(method, uri)..headers.addAll(_headers);
    if (body != null) request.body = jsonEncode(body);
    final http.Response response;
    try {
      response = await http.Response.fromStream(await _client.send(request).timeout(_timeout));
    } on TimeoutException {
      throw ApiException(0, 'El servidor no responde');
    } catch (_) {
      throw ApiException(0, 'No se puede conectar con el servidor');
    }
    final text = utf8.decode(response.bodyBytes);
    final dynamic data = text.isEmpty ? null : _tryDecode(text);
    if (response.statusCode >= 400) {
      if (response.statusCode == 401 && token != null) onUnauthorized?.call();
      throw ApiException(response.statusCode, _reason(response.statusCode, data), code: data is Map ? data['code'] as String? : null);
    }
    return data;
  }

  static dynamic _tryDecode(String text) {
    try {
      return jsonDecode(text);
    } catch (_) {
      return null;
    }
  }

  /// The API answers `{detail, code, messages: {en, es}}`; the Spanish text first.
  static String _reason(int status, dynamic data) {
    if (data is Map) {
      final messages = data['messages'];
      if (messages is Map && messages['es'] is String) return messages['es'] as String;
      if (data['detail'] is String) return data['detail'] as String;
    }
    return 'Error HTTP $status';
  }
}
