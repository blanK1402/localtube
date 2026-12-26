import 'package:flutter/widgets.dart';
import 'package:media_kit/media_kit.dart' show Player;

import '../api/models.dart';
import '../screens/player_screen.dart';

/// What is playing on the watch page, as YouTube's: one video at a time, over every screen of the
/// app. A new video replaces the one playing.
class WatchController extends ChangeNotifier {
  PlayRequest? _request;
  Video? _video;
  bool _expanded = false;
  int _serial = 0;
  Player? _player;

  /// What plays when the video ends, as YouTube's autoplay: the first of "a continuación".
  Video? upNext;

  PlayRequest? get request => _request;

  /// The video's data, for the page under the player; null for what has none.
  Video? get video => _video;

  /// The page over the whole screen; otherwise the mini player.
  bool get expanded => _expanded;

  /// A new number for each video, so its player starts afresh.
  int get serial => _serial;

  /// The media_kit player of the video playing, once it is open.
  Player? get player => _player;

  void play(PlayRequest request, {Video? video}) {
    _request = request;
    _video = video;
    _expanded = true;
    _serial++;
    _player = null;
    upNext = null;
    notifyListeners();
  }

  /// At the end of a video: the next one, if the page found one.
  void playNext() {
    final next = upNext;
    if (next != null) play(watchRequest(next), video: next);
  }

  void attach(Player player) => _player = player;

  void expand() {
    if (_request == null || _expanded) return;
    _expanded = true;
    notifyListeners();
  }

  void collapse() {
    if (!_expanded) return;
    _expanded = false;
    notifyListeners();
  }

  void close() {
    if (_request == null) return;
    _request = null;
    _video = null;
    _expanded = false;
    _player = null;
    upNext = null;
    notifyListeners();
  }

  /// Pauses it, when another player takes the screen (a Short).
  void pause() => _player?.pause();
}

/// What the watch page plays for a video of the server.
PlayRequest watchRequest(Video video) =>
    PlayRequest(kind: 'video', id: video.id, title: video.title, subtitle: video.channelTitle);
