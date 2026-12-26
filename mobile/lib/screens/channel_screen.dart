import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../api/models.dart';
import '../state/session.dart';
import '../theme.dart';
import '../widgets/common.dart';
import '../widgets/video_card.dart';
import 'shorts_screen.dart';

/// Opens a channel's page by its YouTube id (`UC…`); `name` shows while it loads.
Future<void> openChannel(BuildContext context, String channelId, {String? name}) => Navigator.of(context).push(
      MaterialPageRoute(builder: (_) => ChannelScreen(channelId: channelId, name: name)),
    );

/// A channel's page, as YouTube's on the phone: the banner, the avatar, the name and counts, the
/// subscribe button, then its downloaded videos in two tabs, Videos and Shorts, newest or most
/// viewed first.
class ChannelScreen extends StatefulWidget {
  const ChannelScreen({super.key, required this.channelId, this.name});

  final String channelId;
  final String? name;

  @override
  State<ChannelScreen> createState() => _ChannelScreenState();
}

class _ChannelScreenState extends State<ChannelScreen> {
  static const _page = 30;

  Channel? _channel;
  bool _missing = false;
  bool _subscribing = false;

  bool _shorts = false;

  /// `date` (Recientes) or `views` (Populares).
  String _sort = 'date';

  final _videos = <Video>[];
  final _scroll = ScrollController();
  bool _loading = false;
  bool _end = false;
  String? _error;
  int _generation = 0;

  @override
  void initState() {
    super.initState();
    _scroll.addListener(() {
      if (_scroll.position.pixels > _scroll.position.maxScrollExtent - 600) _more();
    });
    _loadChannel();
    _reload();
  }

  @override
  void dispose() {
    _scroll.dispose();
    super.dispose();
  }

  Future<void> _loadChannel() async {
    final session = context.read<Session>();
    try {
      final list = await session.api.get('/channels', query: {'user_id': '${session.user!.id}'}) as List;
      final match = list.cast<Map<String, dynamic>>().where((item) => item['channel_id'] == widget.channelId);
      if (!mounted) return;
      setState(() {
        _channel = match.isEmpty ? null : Channel.fromJson(match.first);
        _missing = match.isEmpty;
      });
    } catch (_) {
      // The header keeps the name it was opened with; the videos still load.
    }
  }

  Future<void> _reload() async {
    _generation++;
    setState(() {
      _videos.clear();
      _end = false;
      _error = null;
      _loading = false;
    });
    await _more();
  }

  Future<void> _more() async {
    if (_loading || _end) return;
    final generation = _generation;
    setState(() => _loading = true);
    try {
      final list = await context.read<Session>().api.get('/videos', query: {
        'channel_youtube_id': widget.channelId,
        'status': 'ready',
        'format': _shorts ? 'short' : 'video',
        'sort': _sort,
        'limit': '$_page',
        'skip': '${_videos.length}',
      }) as List;
      if (!mounted || generation != _generation) return;
      setState(() {
        _videos.addAll(list.map((item) => Video.fromJson(item as Map<String, dynamic>)));
        _end = list.length < _page;
      });
    } catch (error) {
      if (mounted && generation == _generation) setState(() => _error = '$error');
    } finally {
      if (mounted && generation == _generation) setState(() => _loading = false);
    }
  }

  Future<void> _toggleSubscribe() async {
    final channel = _channel;
    if (channel == null || _subscribing) return;
    final session = context.read<Session>();
    setState(() => _subscribing = true);
    final path = '/users/${session.user!.id}/follows/${channel.id}';
    await runAction(context, () => channel.subscribed ? session.api.delete(path) : session.api.post(path));
    await _loadChannel();
    if (mounted) setState(() => _subscribing = false);
  }

  void _setTab(bool shorts) {
    if (shorts == _shorts) return;
    _shorts = shorts;
    _reload();
  }

  void _setSort(String sort) {
    if (sort == _sort) return;
    _sort = sort;
    _reload();
  }

  @override
  Widget build(BuildContext context) {
    final channel = _channel;
    final name = channel?.name ?? widget.name ?? '';
    final width = MediaQuery.sizeOf(context).width;
    return Scaffold(
      appBar: AppBar(title: Text(name, overflow: TextOverflow.ellipsis)),
      body: RefreshIndicator(
        onRefresh: () async {
          await Future.wait([_loadChannel(), _reload()]);
        },
        child: CustomScrollView(
          controller: _scroll,
          physics: const AlwaysScrollableScrollPhysics(),
          slivers: [
            SliverToBoxAdapter(child: _header(channel, name)),
            SliverPersistentHeader(pinned: true, delegate: _TabsHeader(shorts: _shorts, onChanged: _setTab)),
            SliverToBoxAdapter(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(12, 12, 12, 4),
                child: SizedBox(
                  height: 34,
                  child: Row(
                    children: [
                      FilterPill(label: 'Recientes', selected: _sort == 'date', onTap: () => _setSort('date')),
                      const SizedBox(width: 8),
                      FilterPill(label: 'Populares', selected: _sort == 'views', onTap: () => _setSort('views')),
                    ],
                  ),
                ),
              ),
            ),
            if (_shorts)
              SliverPadding(
                padding: const EdgeInsets.all(12),
                sliver: SliverGrid.builder(
                  gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
                    crossAxisCount: width < 600 ? 3 : 5,
                    childAspectRatio: 9 / 16,
                    mainAxisSpacing: 4,
                    crossAxisSpacing: 4,
                  ),
                  itemCount: _videos.length,
                  itemBuilder: (context, index) => ShortTile(video: _videos[index], onTap: () => openShorts(context, _videos, index)),
                ),
              )
            else
              SliverList.builder(
                itemCount: _videos.length,
                itemBuilder: (context, index) => VideoRow(video: _videos[index], showChannel: false),
              ),
            SliverToBoxAdapter(
              child: Padding(
                padding: const EdgeInsets.all(24),
                child: _loading
                    ? const Center(child: CircularProgressIndicator())
                    : _error != null
                        ? CenteredMessage(_error!, icon: Icons.cloud_off_outlined, action: FilledButton(onPressed: _reload, child: const Text('Reintentar')))
                        : _videos.isEmpty
                            ? CenteredMessage(_shorts ? 'Este canal no tiene Shorts descargados.' : 'Este canal no tiene videos descargados.',
                                icon: Icons.video_library_outlined)
                            : const SizedBox.shrink(),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _header(Channel? channel, String name) {
    final api = context.read<Session>().api;
    final meta = channel == null
        ? ''
        : [
            channel.videoCount == 1 ? '1 video' : '${channel.videoCount} videos',
            if (channel.likeCount > 0) channel.likeCount == 1 ? '1 me gusta' : '${channel.likeCount} me gusta',
          ].join(' · ');
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        if (channel?.hasBanner ?? false)
          Padding(
            padding: const EdgeInsets.fromLTRB(12, 4, 12, 0),
            child: ClipRRect(
              borderRadius: BorderRadius.circular(12),
              child: AspectRatio(aspectRatio: 6.2 / 1, child: NetImage(api.image(channel!.banner))),
            ),
          ),
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 16, 16, 4),
          child: Row(
            children: [
              Avatar(url: '/cache/avatars/${widget.channelId}.jpg', name: name, size: 72),
              const SizedBox(width: 16),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(name, maxLines: 2, overflow: TextOverflow.ellipsis,
                        style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w700, height: 1.2)),
                    if (meta.isNotEmpty) ...[
                      const SizedBox(height: 4),
                      Text(meta, style: const TextStyle(fontSize: 13, color: Palette.textMuted)),
                    ],
                  ],
                ),
              ),
            ],
          ),
        ),
        if (_missing)
          const Padding(
            padding: EdgeInsets.fromLTRB(16, 8, 16, 0),
            child: Text('Este canal ya no está guardado en el servidor.', style: TextStyle(color: Palette.textMuted)),
          ),
        if (channel != null)
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 8),
            child: SizedBox(width: double.infinity, child: SubscribeButton(subscribed: channel.subscribed, busy: _subscribing, onPressed: _toggleSubscribe)),
          ),
      ],
    );
  }
}

/// "Suscribirse" in the light text colour, as YouTube's; "Suscrito" in grey once followed.
class SubscribeButton extends StatelessWidget {
  const SubscribeButton({super.key, required this.subscribed, required this.onPressed, this.busy = false});

  final bool subscribed;
  final bool busy;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) {
    final style = FilledButton.styleFrom(
      backgroundColor: subscribed ? Palette.surface2 : Palette.text,
      foregroundColor: subscribed ? Palette.text : Palette.bg,
      minimumSize: const Size(0, 40),
    );
    final action = busy ? null : onPressed;
    return subscribed
        ? FilledButton.icon(
            onPressed: action,
            style: style,
            icon: const Icon(Icons.notifications_none, size: 20),
            label: const Text('Suscrito'),
          )
        : FilledButton(onPressed: action, style: style, child: const Text('Suscribirse'));
  }
}

/// The Videos and Shorts tabs, kept under the bar while the list scrolls.
class _TabsHeader extends SliverPersistentHeaderDelegate {
  _TabsHeader({required this.shorts, required this.onChanged});

  final bool shorts;
  final ValueChanged<bool> onChanged;

  @override
  double get minExtent => 48;
  @override
  double get maxExtent => 48;

  @override
  Widget build(BuildContext context, double shrinkOffset, bool overlapsContent) {
    Widget tab(String label, bool value) {
      final selected = shorts == value;
      return Expanded(
        child: Semantics(
          selected: selected,
          button: true,
          child: InkWell(
            onTap: () => onChanged(value),
            child: Container(
              alignment: Alignment.center,
              decoration: BoxDecoration(
                border: Border(bottom: BorderSide(color: selected ? Palette.text : Colors.transparent, width: 2)),
              ),
              child: Text(label,
                  style: TextStyle(fontSize: 15, fontWeight: FontWeight.w600, color: selected ? Palette.text : Palette.textMuted)),
            ),
          ),
        ),
      );
    }

    return Container(
      decoration: const BoxDecoration(color: Palette.bg, border: Border(bottom: BorderSide(color: Palette.surface2))),
      child: Row(children: [tab('Videos', false), tab('Shorts', true)]),
    );
  }

  @override
  bool shouldRebuild(_TabsHeader oldDelegate) => oldDelegate.shorts != shorts;
}
