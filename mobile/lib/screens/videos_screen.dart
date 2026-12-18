import 'dart:async';

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../api/models.dart';
import '../state/session.dart';
import '../theme.dart';
import '../widgets/common.dart';
import '../widgets/keep_button.dart';
import 'player_screen.dart';

/// The YouTube videos stored on the server, newest first: long videos or Shorts, with a search.
/// "Continuar viendo" first, as the web app's home.
class VideosScreen extends StatefulWidget {
  const VideosScreen({super.key});

  @override
  State<VideosScreen> createState() => _VideosScreenState();
}

class _VideosScreenState extends State<VideosScreen> {
  static const _page = 30;

  final _videos = <Video>[];
  final _continue = <Video>[];
  final _scroll = ScrollController();
  String _format = 'video';
  String _query = '';
  bool _loading = false;
  bool _end = false;
  String? _error;
  Timer? _debounce;

  @override
  void initState() {
    super.initState();
    _scroll.addListener(() {
      if (_scroll.position.pixels > _scroll.position.maxScrollExtent - 600) _more();
    });
    _reload();
  }

  @override
  void dispose() {
    _scroll.dispose();
    _debounce?.cancel();
    super.dispose();
  }

  Future<void> _reload() async {
    _videos.clear();
    _end = false;
    _error = null;
    final session = context.read<Session>();
    unawaited(() async {
      try {
        final list = await session.api.get('/users/${session.user!.id}/watched-videos/continue', query: {'limit': '12'}) as List;
        if (!mounted) return;
        setState(() => _continue
          ..clear()
          ..addAll(list.map((item) => Video.fromJson(item as Map<String, dynamic>)).where((video) => video.ready)));
      } catch (_) {
        // The row is left out.
      }
    }());
    await _more();
  }

  Future<void> _more() async {
    if (_loading || _end) return;
    setState(() => _loading = true);
    final api = context.read<Session>().api;
    try {
      final list = await api.get('/videos', query: {
        'status': 'ready',
        'format': _format,
        'sort': 'newest',
        'limit': '$_page',
        'skip': '${_videos.length}',
        if (_query.isNotEmpty) 'q': _query,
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

  void _play(Video video) => openPlayer(
        context,
        PlayRequest(kind: 'video', id: video.id, title: video.title, subtitle: video.channelTitle),
      );

  @override
  Widget build(BuildContext context) {
    final api = context.read<Session>().api;
    return Scaffold(
      appBar: AppBar(
        title: const Text('LocalTube'),
        bottom: PreferredSize(
          preferredSize: const Size.fromHeight(104),
          child: Padding(
            padding: const EdgeInsets.fromLTRB(16, 0, 16, 8),
            child: Column(
              children: [
                TextField(
                  decoration: const InputDecoration(hintText: 'Buscar videos', prefixIcon: Icon(Icons.search)),
                  onChanged: _search,
                ),
                const SizedBox(height: 8),
                Row(
                  children: [
                    for (final (value, label) in [('video', 'Videos'), ('short', 'Shorts')])
                      Padding(
                        padding: const EdgeInsets.only(right: 8),
                        child: ChoiceChip(
                          label: Text(label),
                          selected: _format == value,
                          onSelected: (_) {
                            setState(() => _format = value);
                            _reload();
                          },
                        ),
                      ),
                  ],
                ),
              ],
            ),
          ),
        ),
      ),
      body: RefreshIndicator(
        onRefresh: _reload,
        child: CustomScrollView(
          controller: _scroll,
          physics: const AlwaysScrollableScrollPhysics(),
          slivers: [
            if (_continue.isNotEmpty && _query.isEmpty && _format == 'video') ...[
              const SliverToBoxAdapter(child: SectionTitle('Continuar viendo')),
              SliverToBoxAdapter(
                child: SizedBox(
                  height: 170,
                  child: ListView.separated(
                    scrollDirection: Axis.horizontal,
                    padding: const EdgeInsets.symmetric(horizontal: 16),
                    itemCount: _continue.length,
                    separatorBuilder: (_, _) => const SizedBox(width: 12),
                    itemBuilder: (context, index) {
                      final video = _continue[index];
                      return SizedBox(
                        width: 220,
                        child: InkWell(
                          onTap: () => _play(video),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              ClipRRect(
                                borderRadius: BorderRadius.circular(12),
                                child: AspectRatio(aspectRatio: 16 / 9, child: NetImage(api.image(video.thumbnail))),
                              ),
                              const SizedBox(height: 6),
                              Text(video.title, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 13)),
                            ],
                          ),
                        ),
                      );
                    },
                  ),
                ),
              ),
              const SliverToBoxAdapter(child: SectionTitle('Recientes')),
            ],
            if (_format == 'short')
              SliverPadding(
                padding: const EdgeInsets.all(12),
                sliver: SliverGrid.builder(
                  gridDelegate: const SliverGridDelegateWithMaxCrossAxisExtent(
                    maxCrossAxisExtent: 180,
                    childAspectRatio: 9 / 16,
                    mainAxisSpacing: 8,
                    crossAxisSpacing: 8,
                  ),
                  itemCount: _videos.length,
                  itemBuilder: (context, index) {
                    final video = _videos[index];
                    return InkWell(
                      onTap: () => _play(video),
                      child: ClipRRect(
                        borderRadius: BorderRadius.circular(12),
                        child: Stack(
                          fit: StackFit.expand,
                          children: [
                            NetImage(api.image(video.thumbnail)),
                            Align(
                              alignment: Alignment.bottomLeft,
                              child: Container(
                                width: double.infinity,
                                padding: const EdgeInsets.all(8),
                                decoration: const BoxDecoration(
                                  gradient: LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: [Colors.transparent, Colors.black87]),
                                ),
                                child: Text(video.title, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12, color: Colors.white)),
                              ),
                            ),
                          ],
                        ),
                      ),
                    );
                  },
                ),
              )
            else
              SliverList.builder(
                itemCount: _videos.length,
                itemBuilder: (context, index) => _VideoRow(video: _videos[index], onTap: () => _play(_videos[index])),
              ),
            SliverToBoxAdapter(
              child: Padding(
                padding: const EdgeInsets.all(24),
                child: _loading
                    ? const Center(child: CircularProgressIndicator())
                    : _error != null
                        ? CenteredMessage(_error!, icon: Icons.cloud_off_outlined, action: FilledButton(onPressed: _reload, child: const Text('Reintentar')))
                        : _videos.isEmpty
                            ? const CenteredMessage('No hay videos descargados.', icon: Icons.video_library_outlined)
                            : const SizedBox.shrink(),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _VideoRow extends StatelessWidget {
  const _VideoRow({required this.video, required this.onTap});

  final Video video;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final api = context.read<Session>().api;
    final duration = formatDuration(video.duration);
    return InkWell(
      onTap: onTap,
      child: Padding(
        padding: const EdgeInsets.fromLTRB(16, 8, 4, 8),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            SizedBox(
              width: 160,
              child: ClipRRect(
                borderRadius: BorderRadius.circular(12),
                child: AspectRatio(
                  aspectRatio: 16 / 9,
                  child: Stack(
                    fit: StackFit.expand,
                    children: [
                      NetImage(api.image(video.thumbnail)),
                      if (duration.isNotEmpty)
                        Positioned(
                          right: 6,
                          bottom: 6,
                          child: Container(
                            padding: const EdgeInsets.symmetric(horizontal: 5, vertical: 1),
                            decoration: BoxDecoration(color: Colors.black87, borderRadius: BorderRadius.circular(4)),
                            child: Text(duration, style: const TextStyle(fontSize: 11, color: Colors.white)),
                          ),
                        ),
                    ],
                  ),
                ),
              ),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(video.title, maxLines: 3, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 14)),
                  const SizedBox(height: 4),
                  Text(video.channelTitle ?? '', maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12, color: Palette.textMuted)),
                ],
              ),
            ),
            KeepButton(
              request: PlayRequest(kind: 'video', id: video.id, title: video.title, subtitle: video.channelTitle),
              thumbnail: api.image(video.thumbnail),
              extension: video.extension,
            ),
          ],
        ),
      ),
    );
  }
}
