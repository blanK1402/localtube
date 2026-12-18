import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../api/api.dart';
import '../api/models.dart';

/// The server address, and the signed-in account with its token, kept on the phone.
class Session extends ChangeNotifier {
  Session(this._prefs) {
    _server = _prefs.getString(_serverKey) ?? defaultServer;
    _token = _prefs.getString(_tokenKey);
    _api = _newApi();
  }

  /// The PC that serves the app on the LAN.
  static const defaultServer = 'http://192.168.0.101:8100';

  static const _serverKey = 'server';
  static const _tokenKey = 'token';

  final SharedPreferences _prefs;
  late String _server;
  String? _token;
  User? _user;
  late Api _api;

  /// False until the saved token was checked with the server (or there was none).
  bool _ready = false;

  bool get ready => _ready;
  String get server => _server;
  User? get user => _user;
  Api get api => _api;
  bool get signedIn => _user != null;

  Api _newApi() => Api(_server, token: _token, onUnauthorized: _expire);

  /// Reads the saved account again from the server. A token it refuses is dropped.
  Future<void> restore() async {
    if (_token != null) {
      try {
        _user = User.fromJson(await _api.get('/auth/me') as Map<String, dynamic>);
      } on ApiException catch (error) {
        if (error.unauthorized) await _forget();
      }
    }
    _ready = true;
    notifyListeners();
  }

  Future<void> setServer(String value) async {
    var address = value.trim();
    if (!address.startsWith('http://') && !address.startsWith('https://')) address = 'http://$address';
    while (address.endsWith('/')) {
      address = address.substring(0, address.length - 1);
    }
    _server = address;
    await _prefs.setString(_serverKey, address);
    await _forget();
    notifyListeners();
  }

  Future<List<Account>> accounts() async {
    final list = await _api.get('/auth/accounts') as List;
    return list.map((item) => Account.fromJson(item as Map<String, dynamic>)).toList();
  }

  Future<void> signIn(int userId, String password) =>
      _signedIn(_api.post('/auth/login', {'user_id': userId, 'password': password}));

  /// An account from before the passwords sets one at its first sign-in.
  Future<void> setPassword(int userId, String password) =>
      _signedIn(_api.post('/auth/set-password', {'user_id': userId, 'password': password}));

  Future<void> _signedIn(Future<dynamic> request) async {
    final data = await request as Map<String, dynamic>;
    _token = data['token'] as String;
    _user = User.fromJson(data['user'] as Map<String, dynamic>);
    await _prefs.setString(_tokenKey, _token!);
    _api = _newApi();
    notifyListeners();
  }

  Future<void> signOut() async {
    await _forget();
    notifyListeners();
  }

  void _expire() {
    if (_user == null) return;
    _forget().then((_) => notifyListeners());
  }

  Future<void> _forget() async {
    _token = null;
    _user = null;
    await _prefs.remove(_tokenKey);
    _api = _newApi();
  }
}
