import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:media_kit/media_kit.dart';
import 'package:media_kit_video/media_kit_video.dart';
import 'package:provider/provider.dart';

import '../api/api.dart';
import '../api/models.dart' show ServerSubtitle;
import '../state/device_library.dart';
import '../state/session.dart';
import '../theme.dart';
import '../widgets/common.dart';

/// What to play: a downloaded YouTube video (`video`), by its id on
/// the server. When the phone keeps the file, it plays from the phone, also without the server.
class PlayRequest {
  const PlayRequest({required this.kind, required this.id, required this.title, this.subtitle});

  final String kind;
  final int id;
  final String title;
  final String? subtitle;

  String get key => '$kind:$id';
  String get filePath => kind == 'local' ? '/local-videos/$id/file' : '/videos/$id/file';
}

Future<void> openPlayer(BuildContext context, PlayRequest request) =>
    Navigator.of(context).push(MaterialPageRoute(builder: (_) => PlayerScreen(request: request)));

/// Plays with libmpv (media_kit): MKV, every audio track and the subtitles inside the file, from
/// the server or from the phone. Where the account left it is read and saved every 10 s.
class PlayerScreen extends StatefulWidget {
  const PlayerScreen({super.key, required this.request});

  final PlayRequest request;

  @override
  State<PlayerScreen> createState() => _PlayerScreenState();
}

class _PlayerScreenState extends State<PlayerScreen> {
  late final Player _player = Player();
  late final VideoController _controller = VideoController(_player);
  Timer? _reporter;
  late final Api _api;
  late final int? _userId;
  bool _offline = false;
  String? _error;
  int _lastReported = -1;

  PlayRequest get _request => widget.request;

  @override
  void initState() {
    super.initState();
    final session = context.read<Session>();
    _api = session.api;
    _userId = session.user?.id;
    _open();
  }

  Future<void> _open() async {
    final device = context.read<DeviceLibrary>();
    final kept = device.find(_request.key);
    final String source;
    if (kept != null && kept.done) {
      source = device.pathOf(kept);
      _offline = true;
    } else {
      source = _api.url(_request.filePath);
    }
    final start = await _startPosition();
    try {
      await _player.open(Media(source, start: start > 0 ? Duration(seconds: start) : null));
    } catch (error) {
      if (mounted) setState(() => _error = '$error');
      return;
    }
    _player.stream.error.listen((message) {
      if (mounted && message.isNotEmpty) setState(() => _error = message);
    });
    if (!_offline) unawaited(_addSubtitleFiles());
    _reporter = Timer.periodic(const Duration(seconds: 10), (_) => _report());
  }

  /// Where the account left it, from the server; 0 offline or when never watched.
  Future<int> _startPosition() async {
    if (_userId == null) return 0;
    final path = _request.kind == 'local'
        ? '/users/$_userId/local-watched-videos/${_request.id}'
        : '/users/$_userId/watched-videos/${_request.id}';
    try {
      final data = await _api.get(path) as Map<String, dynamic>;
      final position = (data['last_position'] as num?)?.toInt() ?? 0;
      final duration = (data['video_duration'] as num?)?.toInt();
      // Watched to the end: starts again.
      if (duration != null && duration > 0 && position >= duration - 5) return 0;
      return position;
    } catch (_) {
      return 0;
    }
  }

  /// The `.srt`/`.vtt` files beside the video on the server (the tracks inside the MKV are there already).
  Future<void> _addSubtitleFiles() async {
    final base = _request.kind == 'local' ? '/local-videos/${_request.id}' : '/videos/${_request.id}';
    try {
      final data = await _api.get('$base/tracks') as Map<String, dynamic>;
      final subtitles = (data['subtitles'] as List? ?? const [])
          .map((item) => ServerSubtitle.fromJson(item as Map<String, dynamic>))
          .where((track) => track.source == 'file')
          .toList();
      if (subtitles.isEmpty) return;
      // libmpv takes one external track at a time: the Spanish one first, else the first one.
      final chosen = subtitles.firstWhere((track) => track.language.startsWith('es'), orElse: () => subtitles.first);
      await _player.setSubtitleTrack(SubtitleTrack.uri(
        _api.url('$base/subtitles/${Uri.encodeComponent(chosen.id)}'),
        title: chosen.title ?? chosen.language,
        language: chosen.language,
      ));
    } catch (_) {
      // Without the list, the video plays without them.
    }
  }

  Future<void> _report({bool closed = false}) async {
    if (_userId == null) return;
    final position = _player.state.position.inSeconds;
    if (position == _lastReported && !closed) return;
    _lastReported = position;
    final body = {'video_id': _request.id, 'position': position, if (_request.kind == 'video') 'closed': closed};
    final path = _request.kind == 'local' ? '/users/$_userId/local-watched-videos' : '/users/$_userId/watched-videos';
    try {
      await _api.post(path, body);
    } catch (_) {
      // Offline, or the server is away: the position is not saved this time.
    }
  }

  @override
  void dispose() {
    _reporter?.cancel();
    unawaited(_report(closed: true));
    _player.dispose();
    SystemChrome.setEnabledSystemUIMode(SystemUiMode.edgeToEdge);
    SystemChrome.setPreferredOrientations([]);
    super.dispose();
  }

  Future<void> _chooseTracks() async {
    final tracks = _player.state.tracks;
    final current = _player.state.track;
    final audio = tracks.audio.where((track) => track.id != 'auto' && track.id != 'no').toList();
    final subtitles = tracks.subtitle.where((track) => track.id != 'auto').toList();
    await showModalBottomSheet<void>(
      context: context,
      backgroundColor: Palette.surface,
      showDragHandle: true,
      builder: (context) => SafeArea(
        child: ListView(
          shrinkWrap: true,
          children: [
            const Padding(padding: EdgeInsets.fromLTRB(16, 0, 16, 4), child: Text('Audio', style: TextStyle(fontWeight: FontWeight.w600))),
            for (final track in audio)
              ListTile(
                title: Text(_trackName(track.title, track.language, track.id)),
                trailing: current.audio.id == track.id ? const Icon(Icons.check, color: Palette.accent) : null,
                onTap: () {
                  _player.setAudioTrack(track);
                  Navigator.pop(context);
                },
              ),
            const Padding(padding: EdgeInsets.fromLTRB(16, 12, 16, 4), child: Text('Subtítulos', style: TextStyle(fontWeight: FontWeight.w600))),
            for (final track in subtitles)
              ListTile(
                title: Text(track.id == 'no' ? 'Sin subtítulos' : _trackName(track.title, track.language, track.id)),
                trailing: current.subtitle.id == track.id ? const Icon(Icons.check, color: Palette.accent) : null,
                onTap: () {
                  _player.setSubtitleTrack(track);
                  Navigator.pop(context);
                },
              ),
          ],
        ),
      ),
    );
  }

  static String _trackName(String? title, String? language, String id) {
    final parts = [?language, ?title].where((part) => part.isNotEmpty).toList();
    return parts.isEmpty ? 'Pista $id' : parts.join(' · ');
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: Colors.black,
      appBar: AppBar(
        backgroundColor: Colors.black,
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(_request.title, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 16)),
            if (_request.subtitle != null || _offline)
              Text(
                [?_request.subtitle, if (_offline) 'En el móvil'].join('  ·  '),
                style: const TextStyle(fontSize: 12, color: Palette.textMuted),
              ),
          ],
        ),
        actions: [
          IconButton(onPressed: _chooseTracks, icon: const Icon(Icons.subtitles_outlined), tooltip: 'Audio y subtítulos'),
        ],
      ),
      body: SafeArea(
        child: _error != null
            ? CenteredMessage('No se puede reproducir: $_error', icon: Icons.error_outline)
            : Center(
                child: Video(
                  controller: _controller,
                  controls: MaterialVideoControls,
                ),
              ),
      ),
    );
  }
}
