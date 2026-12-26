import 'dart:async';
import 'dart:math';

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../api/models.dart';
import '../state/session.dart';
import '../theme.dart';
import '../widgets/common.dart';
import '../widgets/video_card.dart';

/// "Sin internet": the server does not reach YouTube. What is downloaded still plays.
class OfflineChip extends StatefulWidget {
  const OfflineChip({super.key});

  @override
  State<OfflineChip> createState() => _OfflineChipState();
}

class _OfflineChipState extends State<OfflineChip> {
  bool _internet = true;
  Timer? _timer;

  @override
  void initState() {
    super.initState();
    _check();
    _timer = Timer.periodic(const Duration(minutes: 1), (_) => _check());
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  Future<void> _check() async {
    try {
      final data = await context.read<Session>().api.get('/connectivity') as Map<String, dynamic>;
      if (mounted) setState(() => _internet = data['internet'] as bool? ?? true);
    } catch (_) {
      // The server itself is out of reach: the screens show that error.
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_internet) return const SizedBox.shrink();
    return Tooltip(
      message: 'El servidor no llega a YouTube. Todo lo descargado funciona.',
      child: Container(
        margin: const EdgeInsets.only(right: 4),
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
        decoration: BoxDecoration(color: Palette.accentSoft, borderRadius: BorderRadius.circular(99)),
        child: const Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(Icons.wifi_off, size: 16, color: Palette.accentInk),
            SizedBox(width: 6),
            Text('Sin internet', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: Palette.accentInk)),
          ],
        ),
      ),
    );
  }
}

/// The app's mark and name, as the web's header.
class AppTitle extends StatelessWidget {
  const AppTitle({super.key});

  @override
  Widget build(BuildContext context) => Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            width: 30,
            height: 21,
            decoration: BoxDecoration(color: Palette.accent, borderRadius: BorderRadius.circular(6)),
            child: const Icon(Icons.play_arrow_rounded, size: 18, color: Palette.onAccent),
          ),
          const SizedBox(width: 8),
          const Text('LocalTube', style: TextStyle(fontSize: 20, fontWeight: FontWeight.w700, letterSpacing: -0.5)),
        ],
      );
}

/// Inicio: what is new from the followed channels, what was left halfway, then the account's feed
/// (unwatched videos, mixed by channel), as YouTube's home. The search turns the bar into a field.
class VideosScreen extends StatefulWidget {
  const VideosScreen({super.key, this.onOpenSubscriptions, this.onOpenShorts});

  /// Goes to the Suscripciones tab ("Ver todo" of the first row).
  final VoidCallback? onOpenSubscriptions;

  /// Goes to the Shorts tab ("Ver todo" of the Shorts shelf).
  final VoidCallback? onOpenShorts;

  @override
  State<VideosScreen> createState() => _VideosScreenState();
}

class _VideosScreenState extends State<VideosScreen> {
  static const _page = 30;

  final _videos = <Video>[];
  final _continue = <Video>[];
  final _fresh = <Video>[];
  final _shorts = <Video>[];

  /// The Shorts shelf goes after this many videos of the feed, as YouTube's.
  static const _shelfAfter = 2;
  final _scroll = ScrollController();
  final _searchField = TextEditingController();
  bool _searching = false;
  String _query = '';
  bool _loading = false;
  bool _end = false;
  String? _error;
  Timer? _debounce;

  /// The order of the feed: the same through its pages, a new one on each refresh.
  int _seed = Random().nextInt(1 << 31);

  @override
  void initState() {
    super.initState();
    _scroll.addListener(() {
      if (_scroll.position.pixels > _scroll.position.maxScrollExtent - 800) _more();
    });
    _reload();
  }

  @override
  void dispose() {
    _scroll.dispose();
    _searchField.dispose();
    _debounce?.cancel();
    super.dispose();
  }

  Future<void> _reload() async {
    _videos.clear();
    _end = false;
    _error = null;
    _seed = Random().nextInt(1 << 31);
    final userId = context.read<Session>().user!.id;
    unawaited(_loadRow(_continue, '/users/$userId/watched-videos/continue', {'limit': '12'}));
    unawaited(_loadRow(_fresh, '/videos', {
      'followed_by': '$userId',
      'unwatched_by': '$userId',
      'status': 'ready',
      'format': 'video',
      'sort': 'date',
      'limit': '16',
    }));
    unawaited(_loadRow(_shorts, '/videos/feed', {
      'user_id': '$userId',
      'format': 'short',
      'status': 'ready',
      'seed': '$_seed',
      'limit': '20',
    }));
    await _more();
  }

  /// Fills one of the rows above the feed; a row that fails is left out.
  Future<void> _loadRow(List<Video> row, String path, Map<String, String> query) async {
    try {
      final list = await context.read<Session>().api.get(path, query: query) as List;
      if (!mounted) return;
      setState(() => row
        ..clear()
        ..addAll(list.map((item) => Video.fromJson(item as Map<String, dynamic>)).where((video) => video.ready)));
    } catch (_) {}
  }

  Future<void> _more() async {
    if (_loading || _end) return;
    setState(() => _loading = true);
    final api = context.read<Session>().api;
    try {
      // The home is the account's feed, as YouTube's: unwatched videos mixed at random, weighted by
      // how much each channel is watched, so one channel's batch of downloads does not fill a screen.
      // A search lists by relevance, Shorts included.
      final list = await api.get(_query.isEmpty ? '/videos/feed' : '/videos', query: {
        'status': 'ready',
        if (_query.isEmpty) ...{'format': 'video', 'user_id': '${context.read<Session>().user!.id}', 'seed': '$_seed'},
        if (_query.isNotEmpty) ...{'sort': 'relevance', 'q': _query},
        'limit': '$_page',
        'skip': '${_videos.length}',
      }) as List;
      if (!mounted) return;
      setState(() {
        _videos.addAll(list.map((item) => Video.fromJson(item as Map<String, dynamic>)));
        _end = list.length < _page;
        _error = null;
      });
    } catch (error) {
      if (mounted) setState(() => _error = '$error');
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  void _search(String value) {
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 400), () {
      _query = value.trim();
      _reload();
    });
  }

  void _closeSearch() {
    _debounce?.cancel();
    _searchField.clear();
    setState(() => _searching = false);
    if (_query.isNotEmpty) {
      _query = '';
      _reload();
    }
  }

  /// Published in the last three days: marked "NUEVO".
  static String? _badge(Video video) {
    final published = video.publishedAt;
    return published != null && DateTime.now().difference(published).inDays < 3 ? 'NUEVO' : null;
  }

  @override
  Widget build(BuildContext context) {
    final home = _query.isEmpty;
    return Scaffold(
      appBar: _searching
          ? AppBar(
              leading: IconButton(tooltip: 'Cerrar la búsqueda', icon: const Icon(Icons.arrow_back), onPressed: _closeSearch),
              title: TextField(
                controller: _searchField,
                autofocus: true,
                textInputAction: TextInputAction.search,
                decoration: const InputDecoration(hintText: 'Buscar en tus videos', isDense: true),
                onChanged: _search,
              ),
            )
          : AppBar(
              title: const AppTitle(),
              actions: [
                const OfflineChip(),
                IconButton(tooltip: 'Buscar', icon: const Icon(Icons.search), onPressed: () => setState(() => _searching = true)),
              ],
            ),
      body: RefreshIndicator(
        onRefresh: _reload,
        child: CustomScrollView(
          controller: _scroll,
          physics: const AlwaysScrollableScrollPhysics(),
          slivers: [
            if (home && _fresh.isNotEmpty)
              SliverToBoxAdapter(
                child: VideoRail(title: 'Nuevo de tus suscripciones', videos: _fresh, badge: 'NUEVO', onMore: widget.onOpenSubscriptions),
              ),
            if (home && _continue.isNotEmpty) SliverToBoxAdapter(child: VideoRail(title: 'Seguir viendo', videos: _continue)),
            if (home && (_fresh.isNotEmpty || _continue.isNotEmpty)) const SliverToBoxAdapter(child: SectionTitle('Para ti')),
            if (!home) const SliverToBoxAdapter(child: SizedBox(height: 8)),
            if (home && _shorts.isNotEmpty) ...[
              VideoFeedSliver(videos: _videos.take(_shelfAfter).toList(), badgeFor: _badge),
              SliverToBoxAdapter(child: ShortsShelf(videos: _shorts, onMore: widget.onOpenShorts)),
              VideoFeedSliver(videos: _videos.skip(_shelfAfter).toList(), badgeFor: _badge),
            ] else
              VideoFeedSliver(videos: _videos, badgeFor: _badge),
            SliverToBoxAdapter(
              child: Padding(
                padding: const EdgeInsets.all(24),
                child: _loading
                    ? const Center(child: CircularProgressIndicator())
                    : _error != null
                        ? CenteredMessage(_error!, icon: Icons.cloud_off_outlined, action: FilledButton(onPressed: _reload, child: const Text('Reintentar')))
                        : _videos.isEmpty
                            ? CenteredMessage(home ? 'Ya viste todo lo descargado. Lo nuevo aparecerá aquí.' : 'Nada coincide con «$_query».',
                                icon: home ? Icons.video_library_outlined : Icons.search_off)
                            : const SizedBox.shrink(),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
