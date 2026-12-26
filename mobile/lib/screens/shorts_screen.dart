import 'dart:math';

import 'package:flutter/material.dart';
import 'package:media_kit/media_kit.dart' show Player;
import 'package:provider/provider.dart';

import '../api/models.dart';
import '../state/session.dart';
import '../state/watch.dart';
import '../theme.dart';
import '../widgets/common.dart';
import '../widgets/video_card.dart';
import 'channel_screen.dart';
import 'player_screen.dart';
import 'videos_screen.dart';
import 'watch_screen.dart';

/// The Shorts tab, as YouTube's: one Short over the whole screen, the next one a swipe up away,
/// from the account's feed of Shorts. It plays only while the tab is the one shown.
class ShortsScreen extends StatelessWidget {
  const ShortsScreen({super.key, required this.active});

  /// The tab is the one shown.
  final bool active;

  @override
  Widget build(BuildContext context) => ShortsPager(active: active, title: true);
}

/// Opens the Shorts of a list, from `index`, as the Shorts tab shows them; more of the feed follow.
Future<void> openShorts(BuildContext context, List<Video> videos, int index) {
  context.read<WatchController>().pause();
  return Navigator.of(context).push(
    MaterialPageRoute(builder: (_) => ShortsPager(active: true, videos: videos, initialIndex: index, back: true)),
  );
}

/// Shorts one over the other, swiped up and down. The one shown plays; a tap pauses it.
class ShortsPager extends StatefulWidget {
  const ShortsPager({super.key, required this.active, this.videos, this.initialIndex = 0, this.title = false, this.back = false});

  final bool active;

  /// The first ones; the feed follows them. Null: only the feed.
  final List<Video>? videos;
  final int initialIndex;

  /// "Shorts" over the top, as the tab.
  final bool title;

  /// A back arrow, as a page of its own.
  final bool back;

  @override
  State<ShortsPager> createState() => _ShortsPagerState();
}

class _ShortsPagerState extends State<ShortsPager> {
  static const _page = 20;

  late final PageController _pages = PageController(initialPage: widget.initialIndex);
  late final List<Video> _videos = [...?widget.videos];
  late int _index = widget.initialIndex;
  final int _seed = Random().nextInt(1 << 31);
  int _skip = 0;
  bool _loading = false;
  bool _end = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _more();
  }

  @override
  void dispose() {
    _pages.dispose();
    super.dispose();
  }

  Future<void> _more() async {
    if (_loading || _end) return;
    setState(() => _loading = true);
    final session = context.read<Session>();
    try {
      final list = await session.api.get('/videos/feed', query: {
        'user_id': '${session.user!.id}',
        'format': 'short',
        'status': 'ready',
        'seed': '$_seed',
        'limit': '$_page',
        'skip': '$_skip',
      }) as List;
      if (!mounted) return;
      final known = {for (final video in _videos) video.id};
      setState(() {
        _skip += list.length;
        _end = list.length < _page;
        _videos.addAll([
          for (final item in list)
            if (Video.fromJson(item as Map<String, dynamic>) case final video when video.ready && known.add(video.id)) video,
        ]);
        _error = null;
      });
    } catch (error) {
      if (mounted) setState(() => _error = '$error');
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  void _changed(int index) {
    setState(() => _index = index);
    if (index >= _videos.length - 3) _more();
  }

  void _next() {
    if (_index + 1 < _videos.length) _pages.nextPage(duration: const Duration(milliseconds: 300), curve: Curves.easeOut);
  }

  @override
  Widget build(BuildContext context) {
    // A long video open over the tab takes the sound: the Short stops meanwhile.
    final watching = context.select<WatchController, bool>((watch) => watch.request != null && watch.expanded);
    final playing = widget.active && !watching;
    final Widget body;
    if (_videos.isEmpty) {
      body = _loading
          ? const Center(child: CircularProgressIndicator())
          : CenteredMessage(
              _error ?? 'No hay Shorts sin ver. Lo nuevo aparecerá aquí.',
              icon: _error == null ? Icons.smart_display_outlined : Icons.cloud_off_outlined,
              action: _error == null ? null : FilledButton(onPressed: _more, child: const Text('Reintentar')),
            );
    } else {
      body = PageView.builder(
        controller: _pages,
        scrollDirection: Axis.vertical,
        itemCount: _videos.length,
        onPageChanged: _changed,
        itemBuilder: (context, index) => _ShortPage(
          key: ValueKey(_videos[index].id),
          video: _videos[index],
          playing: playing && index == _index,
          onEnded: _next,
        ),
      );
    }
    return Scaffold(
      backgroundColor: Colors.black,
      body: Stack(
        children: [
          Positioned.fill(child: body),
          SafeArea(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(4, 4, 4, 0),
              child: Row(
                children: [
                  if (widget.back) IconButton(tooltip: 'Atrás', onPressed: () => Navigator.maybePop(context), icon: const Icon(Icons.arrow_back, color: Colors.white)),
                  if (widget.title)
                    const Padding(
                      padding: EdgeInsets.only(left: 12),
                      child: Text('Shorts', style: TextStyle(fontSize: 20, fontWeight: FontWeight.w700, color: Colors.white)),
                    ),
                  const Spacer(),
                  if (widget.title) const OfflineChip(),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// One Short: its picture until it plays, the player while it is the one shown, the title and
/// channel over the bottom, and the like on the right.
class _ShortPage extends StatefulWidget {
  const _ShortPage({super.key, required this.video, required this.playing, required this.onEnded});

  final Video video;
  final bool playing;
  final VoidCallback onEnded;

  @override
  State<_ShortPage> createState() => _ShortPageState();
}

class _ShortPageState extends State<_ShortPage> {
  Player? _player;
  bool _paused = false;
  bool? _liked;
  bool _busy = false;

  Video get _video => widget.video;

  @override
  void initState() {
    super.initState();
    _loadLike();
  }

  @override
  void didUpdateWidget(covariant _ShortPage oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (!widget.playing) {
      _player = null;
      _paused = false;
    }
  }

  Future<void> _loadLike() async {
    final session = context.read<Session>();
    try {
      final data = await session.api.get('/users/${session.user!.id}') as Map<String, dynamic>;
      final liked = (data['liked_video_ids'] as List? ?? const []).contains(_video.id);
      if (mounted) setState(() => _liked = liked);
    } catch (_) {}
  }

  Future<void> _toggleLike() async {
    if (_busy) return;
    final session = context.read<Session>();
    final path = '/users/${session.user!.id}/likes/${_video.id}';
    final on = _liked ?? false;
    setState(() {
      _busy = true;
      _liked = !on;
    });
    try {
      await (on ? session.api.delete(path) : session.api.post(path));
    } catch (error) {
      if (mounted) {
        setState(() => _liked = on);
        showMessage(context, '$error', error: true);
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  void _togglePlay() {
    final player = _player;
    if (player == null) return;
    player.playOrPause();
    setState(() => _paused = !_paused);
  }

  @override
  Widget build(BuildContext context) {
    final api = context.read<Session>().api;
    final video = _video;
    final bottom = MediaQuery.paddingOf(context).bottom;
    return Stack(
      fit: StackFit.expand,
      children: [
        NetImage(api.image(video.thumbnail), fit: BoxFit.contain, icon: Icons.smart_display_outlined),
        if (widget.playing)
          PlaybackView(
            request: watchRequest(video),
            compact: true,
            onPlayer: (player) => _player = player,
            onEnded: widget.onEnded,
          ),
        Semantics(
          button: true,
          label: _paused ? 'Reproducir' : 'Pausar',
          child: GestureDetector(behavior: HitTestBehavior.opaque, onTap: _togglePlay),
        ),
        if (_paused) const IgnorePointer(child: Center(child: Icon(Icons.play_arrow_rounded, size: 72, color: Colors.white70))),
        // The shade under the texts, so they read over any picture.
        const IgnorePointer(
          child: DecoratedBox(
            decoration: BoxDecoration(
              gradient: LinearGradient(
                begin: Alignment.bottomCenter,
                end: Alignment.center,
                colors: [Color(0xAA000000), Color(0x00000000)],
              ),
            ),
          ),
        ),
        Positioned(
          left: 12,
          right: 76,
          bottom: bottom + 16,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisSize: MainAxisSize.min,
            children: [
              if (video.channelTitle != null)
                InkWell(
                  onTap: video.channelId == null
                      ? null
                      : () => openChannel(rootNavigatorKey.currentContext ?? context, video.channelId!, name: video.channelTitle),
                  borderRadius: BorderRadius.circular(99),
                  child: Padding(
                    padding: const EdgeInsets.symmetric(vertical: 4),
                    child: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Avatar(url: video.channelAvatar, name: video.channelTitle!, size: 32),
                        const SizedBox(width: 8),
                        Flexible(
                          child: Text(video.channelTitle!, maxLines: 1, overflow: TextOverflow.ellipsis,
                              style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w600)),
                        ),
                      ],
                    ),
                  ),
                ),
              const SizedBox(height: 6),
              Text(video.title, maxLines: 2, overflow: TextOverflow.ellipsis,
                  style: const TextStyle(color: Colors.white, fontSize: 15, height: 1.3)),
            ],
          ),
        ),
        Positioned(
          right: 8,
          bottom: bottom + 24,
          child: Column(
            children: [
              IconButton(
                tooltip: (_liked ?? false) ? 'Quitar el me gusta' : 'Me gusta',
                onPressed: _toggleLike,
                iconSize: 30,
                style: IconButton.styleFrom(backgroundColor: Colors.black38),
                icon: Icon((_liked ?? false) ? Icons.thumb_up : Icons.thumb_up_outlined,
                    color: (_liked ?? false) ? Palette.accentInk : Colors.white),
              ),
              Text(video.likeCount == null ? 'Me gusta' : formatCount(video.likeCount!),
                  style: const TextStyle(color: Colors.white, fontSize: 12, fontWeight: FontWeight.w600)),
              if (video.viewCount != null) ...[
                const SizedBox(height: 16),
                const Icon(Icons.visibility_outlined, color: Colors.white, size: 26),
                const SizedBox(height: 2),
                Text(formatViews(video.viewCount).replaceAll(' vistas', '').replaceAll(' de', ''),
                    style: const TextStyle(color: Colors.white, fontSize: 12, fontWeight: FontWeight.w600)),
              ],
            ],
          ),
        ),
      ],
    );
  }
}
