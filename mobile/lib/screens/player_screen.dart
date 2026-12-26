import 'dart:async';

import 'package:flutter/material.dart';
import 'package:media_kit/media_kit.dart' show Player;
import 'package:player_kit/player_kit.dart';
import 'package:provider/provider.dart';

import '../api/api.dart';
import '../state/device_library.dart';
import '../state/session.dart';
import '../state/watch.dart';
import '../theme.dart';

/// What to play: a downloaded YouTube video (`video`), by its id on the server. When the phone
/// keeps the file, it plays from the phone, also without the server.
class PlayRequest {
  const PlayRequest({required this.kind, required this.id, required this.title, this.subtitle});

  final String kind;
  final int id;
  final String title;
  final String? subtitle;

  String get key => '$kind:$id';
  String get filePath => kind == 'local' ? '/local-videos/$id/file' : '/videos/$id/file';
}

/// Plays on a page of its own; the watch page, if one is open, pauses meanwhile.
Future<void> openPlayer(BuildContext context, PlayRequest request) {
  context.read<WatchController>().pause();
  return Navigator.of(context).push(MaterialPageRoute(builder: (_) => PlayerScreen(request: request)));
}

/// The player on a page of its own, for what has no watch page: the Shorts and what is kept on the
/// phone.
class PlayerScreen extends StatelessWidget {
  const PlayerScreen({super.key, required this.request});

  final PlayRequest request;

  @override
  Widget build(BuildContext context) => Scaffold(
        backgroundColor: Colors.black,
        body: PlaybackView(request: request, showTitle: true, onBack: () => Navigator.maybePop(context)),
      );
}

/// The player of player-kit (the web's, on media_kit) with LocalTube's colours: from the server or
/// from the phone, where the account left it, saved every 10 s and on leaving; administrators can
/// look up subtitles on OpenSubtitles.
class PlaybackView extends StatefulWidget {
  const PlaybackView({
    super.key,
    required this.request,
    this.showTitle = false,
    this.onBack,
    this.backIcon = Icons.arrow_back,
    this.compact = false,
    this.onEnded,
    this.onPlayer,
  });

  final PlayRequest request;

  /// The title and channel over the video (the watch page writes them under it instead).
  final bool showTitle;
  final VoidCallback? onBack;
  final IconData backIcon;

  /// Only the picture, for the mini player.
  final bool compact;
  final VoidCallback? onEnded;
  final void Function(Player player)? onPlayer;

  @override
  State<PlaybackView> createState() => _PlaybackViewState();
}

class _PlaybackViewState extends State<PlaybackView> {
  late final Api _api;
  late final int? _userId;
  late final bool _admin;
  PlayerSource? _source;
  Duration? _start;
  bool _offline = false;
  Timer? _reporter;
  Duration _position = Duration.zero;
  int _lastReported = -1;

  PlayRequest get _request => widget.request;
  bool get _local => _request.kind == 'local';
  String get _base => _local ? '/local-videos/${_request.id}' : '/videos/${_request.id}';
  String get _watched => _local ? '/users/$_userId/local-watched-videos' : '/users/$_userId/watched-videos';

  @override
  void initState() {
    super.initState();
    final session = context.read<Session>();
    _api = session.api;
    _userId = session.user?.id;
    _admin = session.user?.isAdmin ?? false;
    _prepare();
  }

  Future<void> _prepare() async {
    final device = context.read<DeviceLibrary>();
    final kept = device.find(_request.key);
    final PlayerSource source;
    if (kept != null && kept.done) {
      _offline = true;
      source = PlayerSource(id: _request.key, url: device.pathOf(kept));
    } else {
      source = PlayerSource(
        id: _request.key,
        url: _api.url(_request.filePath),
        loadTracks: () async => MediaTracks.fromJson(await _api.get('$_base/tracks') as Map<String, dynamic>),
        subtitleUrl: (trackId) => _api.url('$_base/subtitles/${Uri.encodeComponent(trackId)}'),
      );
    }
    final start = await _startPosition();
    if (!mounted) return;
    setState(() {
      _source = source;
      _start = start > 0 ? Duration(seconds: start) : null;
    });
    _reporter = Timer.periodic(const Duration(seconds: 10), (_) => _report());
  }

  /// Where the account left it, from the server; 0 offline or when never watched.
  Future<int> _startPosition() async {
    if (_userId == null) return 0;
    try {
      final data = await _api.get('$_watched/${_request.id}') as Map<String, dynamic>;
      final position = (data['last_position'] as num?)?.toInt() ?? 0;
      final duration = (data['video_duration'] as num?)?.toInt();
      // Watched to the end: starts again.
      if (duration != null && duration > 0 && position >= duration - 5) return 0;
      return position;
    } catch (_) {
      return 0;
    }
  }

  /// The OpenSubtitles search of the video, for administrators and only from the server.
  SubtitleService? get _subtitleService {
    if (!_admin || _offline) return null;
    final base = '/opensubtitles/${_local ? 'local' : 'yt'}/${_request.id}';
    return SubtitleService(
      configured: () async => ((await _api.get('/opensubtitles/status') as Map<String, dynamic>)['configured'] as bool?) ?? false,
      search: (languages) async => [
        for (final item in await _api.get('$base/search', query: {'languages': languages}) as List)
          SubtitleResult.fromJson(item as Map<String, dynamic>),
      ],
      download: ({required fileId, required language, required replace}) async => SubtitleDownload.fromJson(
        await _api.post('$base/download', {'file_id': fileId, 'language': language, 'replace': replace}) as Map<String, dynamic>,
      ),
      errorCode: (error) => error is ApiException ? error.code : null,
    );
  }

  Future<void> _report({bool closed = false}) async {
    if (_userId == null || _source == null) return;
    final position = _position.inSeconds;
    if (position == _lastReported && !closed) return;
    _lastReported = position;
    try {
      await _api.post(_watched, {'video_id': _request.id, 'position': position, if (!_local) 'closed': closed});
    } catch (_) {
      // Offline, or the server is away: the position is not saved this time.
    }
  }

  @override
  void dispose() {
    _reporter?.cancel();
    unawaited(_report(closed: true));
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final source = _source;
    if (source == null) {
      return const ColoredBox(color: Colors.black, child: Center(child: CircularProgressIndicator()));
    }
    return KitPlayer(
      source: source,
      startAt: _start,
      title: widget.showTitle ? _request.title : null,
      caption: widget.showTitle ? [?_request.subtitle, if (_offline) 'En el móvil'].join('  ·  ') : null,
      preferredSubtitle: 'es',
      subtitles: _subtitleService,
      theme: const PlayerKitTheme(
        accent: Palette.accent,
        onAccent: Palette.onAccent,
        muted: Palette.textMuted,
        danger: Palette.danger,
        fontFamily: 'Rubik',
      ),
      onProgress: (position, _) => _position = position,
      onEnded: widget.onEnded,
      onBack: widget.onBack,
      backIcon: widget.backIcon,
      compact: widget.compact,
      onPlayer: widget.onPlayer,
    );
  }
}
