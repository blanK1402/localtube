import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../api/models.dart';
import '../state/session.dart';
import '../theme.dart';
import '../widgets/common.dart';
import '../widgets/video_card.dart';
import 'channel_screen.dart';
import 'videos_screen.dart';

/// Suscripciones, as YouTube's tab: the followed channels in a row on top (a dot for the ones with
/// unwatched videos), then their downloaded videos, newest published first. Tapping a channel
/// keeps only its videos, with a link to its page.
class SubscriptionsScreen extends StatefulWidget {
  const SubscriptionsScreen({super.key});

  @override
  State<SubscriptionsScreen> createState() => _SubscriptionsScreenState();
}

class _SubscriptionsScreenState extends State<SubscriptionsScreen> with AutomaticKeepAliveClientMixin {
  List<Channel>? _channels;
  List<Video>? _videos;
  Set<String> _withNews = {};
  String? _error;

  /// The channel picked in the row (its YouTube id), or null for all.
  String? _only;

  @override
  bool get wantKeepAlive => true;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    final session = context.read<Session>();
    final userId = session.user!.id;
    Future<List<Video>> videos(Map<String, String> extra) async {
      final list = await session.api.get('/videos', query: {
        'followed_by': '$userId',
        'status': 'ready',
        'format': 'video',
        'sort': 'date',
        ...extra,
      }) as List;
      return list.map((item) => Video.fromJson(item as Map<String, dynamic>)).toList();
    }

    try {
      final results = await Future.wait([
        session.api.get('/users/$userId/follows'),
        videos({'limit': '150'}),
        videos({'limit': '200', 'unwatched_by': '$userId'}),
      ]);
      if (!mounted) return;
      setState(() {
        _channels = (results[0] as List).map((item) => Channel.fromJson(item as Map<String, dynamic>)).toList();
        _videos = results[1] as List<Video>;
        _withNews = {for (final video in results[2] as List<Video>) ?video.channelId};
        _error = null;
      });
    } catch (error) {
      if (mounted) setState(() => _error = '$error');
    }
  }

  @override
  Widget build(BuildContext context) {
    super.build(context);
    final channels = _channels;
    final all = _videos;
    final shown = _only == null ? all : all?.where((video) => video.channelId == _only).toList();
    final sorted = channels == null ? null : ([...channels]..sort((a, b) => (_withNews.contains(b.channelId) ? 1 : 0) - (_withNews.contains(a.channelId) ? 1 : 0)));
    return Scaffold(
      appBar: AppBar(title: const Text('Suscripciones'), actions: const [OfflineChip()]),
      body: RefreshIndicator(
        onRefresh: _load,
        child: CustomScrollView(
          physics: const AlwaysScrollableScrollPhysics(),
          slivers: [
            if (sorted != null && sorted.isNotEmpty)
              SliverToBoxAdapter(
                child: SizedBox(
                  height: 96,
                  child: ListView.builder(
                    scrollDirection: Axis.horizontal,
                    padding: const EdgeInsets.symmetric(horizontal: 8),
                    itemCount: sorted.length,
                    itemBuilder: (context, index) {
                      final channel = sorted[index];
                      final picked = _only == channel.channelId;
                      final faded = _only != null && !picked;
                      return InkWell(
                        borderRadius: BorderRadius.circular(12),
                        onTap: () => setState(() => _only = picked ? null : channel.channelId),
                        child: Opacity(
                          opacity: faded ? 0.45 : 1,
                          child: SizedBox(
                            width: 76,
                            child: Column(
                              mainAxisAlignment: MainAxisAlignment.center,
                              children: [
                                Stack(
                                  clipBehavior: Clip.none,
                                  children: [
                                    Container(
                                      padding: const EdgeInsets.all(2),
                                      decoration: BoxDecoration(
                                        shape: BoxShape.circle,
                                        border: Border.all(color: picked ? Palette.accent : Colors.transparent, width: 2),
                                      ),
                                      child: Avatar(url: channel.avatar, name: channel.name, size: 52),
                                    ),
                                    if (_withNews.contains(channel.channelId))
                                      Positioned(
                                        right: 2,
                                        bottom: 2,
                                        child: Container(
                                          width: 12,
                                          height: 12,
                                          decoration: BoxDecoration(
                                            color: Palette.accent,
                                            shape: BoxShape.circle,
                                            border: Border.all(color: Palette.bg, width: 2),
                                          ),
                                        ),
                                      ),
                                  ],
                                ),
                                const SizedBox(height: 6),
                                Text(channel.name, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 11)),
                              ],
                            ),
                          ),
                        ),
                      );
                    },
                  ),
                ),
              ),
            if (_only != null && sorted != null)
              SliverToBoxAdapter(
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(16, 0, 8, 4),
                  child: Row(
                    children: [
                      Expanded(
                        child: Text(
                          sorted.firstWhere((channel) => channel.channelId == _only, orElse: () => sorted.first).name,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w600),
                        ),
                      ),
                      TextButton(onPressed: () => openChannel(context, _only!), child: const Text('Ver canal')),
                    ],
                  ),
                ),
              ),
            if (shown != null) VideoFeedSliver(videos: shown),
            SliverToBoxAdapter(
              child: Padding(
                padding: const EdgeInsets.all(24),
                child: _error != null && all == null
                    ? CenteredMessage(_error!, icon: Icons.cloud_off_outlined, action: FilledButton(onPressed: _load, child: const Text('Reintentar')))
                    : all == null
                        ? const Center(child: CircularProgressIndicator())
                        : channels != null && channels.isEmpty
                            ? const CenteredMessage('Aún no sigues ningún canal. Suscríbete desde la web para ver aquí lo que publican.',
                                icon: Icons.subscriptions_outlined)
                            : (shown?.isEmpty ?? false)
                                ? const CenteredMessage('No hay videos descargados de este canal.', icon: Icons.video_library_outlined)
                                : const SizedBox.shrink(),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
