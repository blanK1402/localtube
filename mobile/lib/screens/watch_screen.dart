import 'dart:math';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';

import '../api/models.dart';
import '../state/device_library.dart';
import '../state/session.dart';
import '../state/watch.dart';
import '../theme.dart';
import '../widgets/common.dart';
import '../widgets/keep_button.dart';
import '../widgets/video_card.dart';
import 'channel_screen.dart';
import 'player_screen.dart';

/// The app's navigator, for what the watch page opens under itself (a channel).
final rootNavigatorKey = GlobalKey<NavigatorState>();

/// The watch page over every screen of the app, as YouTube's: the player on top, the video's data,
/// and what comes next. It has a navigator of its own, so its dialogs open over it; where it does
/// not paint, touches reach the app below.
class WatchLayer extends StatefulWidget {
  const WatchLayer({super.key, required this.child});

  /// The app's navigator.
  final Widget child;

  @override
  State<WatchLayer> createState() => _WatchLayerState();
}

class _WatchLayerState extends State<WatchLayer> {
  final _layerNavigator = GlobalKey<NavigatorState>();
  late final WatchController _watch = context.read<WatchController>();

  /// A route of the app's navigator while the page is open, so the system's back closes it.
  Route<void>? _guard;

  @override
  void initState() {
    super.initState();
    _watch.addListener(_syncGuard);
  }

  @override
  void dispose() {
    _watch.removeListener(_syncGuard);
    super.dispose();
  }

  void _syncGuard() {
    final navigator = rootNavigatorKey.currentState;
    if (navigator == null) return;
    final open = _watch.request != null && _watch.expanded;
    if (open && _guard == null) {
      final guard = PageRouteBuilder<void>(
        opaque: false,
        transitionDuration: Duration.zero,
        reverseTransitionDuration: Duration.zero,
        pageBuilder: (_, _, _) => PopScope(
          canPop: false,
          onPopInvokedWithResult: (didPop, _) {
            if (!didPop) _back();
          },
          child: const SizedBox.shrink(),
        ),
      );
      _guard = guard;
      navigator.push(guard);
    } else if (!open && _guard != null) {
      final guard = _guard!;
      _guard = null;
      if (guard.isActive) navigator.removeRoute(guard);
    }
  }

  /// The system's back: a dialog of the page first, then out of full screen, then the page itself.
  void _back() {
    final layer = _layerNavigator.currentState;
    if (layer != null && layer.canPop()) {
      layer.pop();
      return;
    }
    leaveWatchPage(context);
  }

  @override
  Widget build(BuildContext context) {
    final open = context.select<WatchController, bool>((watch) => watch.request != null);
    return Stack(
      children: [
        widget.child,
        if (open)
          Positioned.fill(
            child: Navigator(
              key: _layerNavigator,
              onGenerateRoute: (_) => _SurfaceRoute(builder: (_) => const WatchPage()),
            ),
          ),
      ],
    );
  }
}

/// Leaves full screen if it is on; otherwise closes the watch page.
void leaveWatchPage(BuildContext context) {
  final size = MediaQuery.sizeOf(context);
  if (size.width > size.height) {
    exitFullscreen();
    return;
  }
  context.read<WatchController>().close();
}

/// Back upright, as the player's own button does it.
void exitFullscreen() {
  SystemChrome.setPreferredOrientations([DeviceOrientation.portraitUp]);
  SystemChrome.setEnabledSystemUIMode(SystemUiMode.edgeToEdge);
  Future.delayed(const Duration(seconds: 1), () => SystemChrome.setPreferredOrientations([]));
}

/// The page as the only entry of the layer's navigator: not modal, so it blocks nothing it does not
/// paint.
class _SurfaceRoute extends OverlayRoute<void> {
  _SurfaceRoute({required this.builder});

  final WidgetBuilder builder;

  @override
  Iterable<OverlayEntry> createOverlayEntries() => [OverlayEntry(builder: builder, maintainState: true)];
}

/// The player on top (the whole screen on its side), then the video's data and what comes next.
class WatchPage extends StatefulWidget {
  const WatchPage({super.key});

  @override
  State<WatchPage> createState() => _WatchPageState();
}

class _WatchPageState extends State<WatchPage> {
  /// One key per video: the player keeps its state wherever the layout puts it.
  final _players = <int, GlobalKey>{};

  @override
  Widget build(BuildContext context) {
    final watch = context.watch<WatchController>();
    final request = watch.request;
    if (request == null) return const SizedBox.shrink();
    _players.removeWhere((serial, _) => serial != watch.serial);
    final playerKey = _players.putIfAbsent(watch.serial, GlobalKey.new);
    final media = MediaQuery.of(context);
    final size = media.size;
    final landscape = size.width > size.height;
    final top = landscape ? 0.0 : media.padding.top;
    final playerRect = landscape
        ? Offset.zero & size
        : Rect.fromLTWH(0, top, size.width, min(size.width * 9 / 16, size.height * 0.4));

    return Scaffold(
      backgroundColor: landscape ? Colors.black : Palette.bg,
      body: Stack(
        children: [
          Positioned(left: 0, right: 0, top: 0, height: top, child: const ColoredBox(color: Colors.black)),
          Positioned.fromRect(
            rect: Rect.fromLTRB(0, playerRect.bottom, size.width, size.height),
            child: landscape
                ? const SizedBox.shrink()
                : WatchDetails(key: ValueKey(watch.serial), request: request, video: watch.video),
          ),
          Positioned.fromRect(
            rect: playerRect,
            child: MediaQuery.removePadding(
              context: context,
              removeTop: !landscape,
              removeBottom: !landscape,
              child: PlaybackView(
                key: playerKey,
                request: request,
                onBack: () => leaveWatchPage(context),
                backIcon: landscape ? Icons.arrow_back : Icons.keyboard_arrow_down,
                onPlayer: watch.attach,
                onEnded: watch.playNext,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// Under the player: the title (a tap shows the description), the channel and its subscribe
/// button, the reactions and "Guardar en el móvil", then what comes next.
class WatchDetails extends StatefulWidget {
  const WatchDetails({super.key, required this.request, this.video});

  final PlayRequest request;
  final Video? video;

  @override
  State<WatchDetails> createState() => _WatchDetailsState();
}

class _WatchDetailsState extends State<WatchDetails> {
  bool _described = false;
  bool? _liked;
  bool? _disliked;
  bool? _subscribed;
  bool _busy = false;
  List<Video> _next = const [];

  Video? get _video => widget.video;

  @override
  void initState() {
    super.initState();
    _loadAccount();
    _loadNext();
  }

  Future<void> _loadAccount() async {
    final session = context.read<Session>();
    try {
      final data = await session.api.get('/users/${session.user!.id}') as Map<String, dynamic>;
      if (!mounted) return;
      _apply(data);
    } catch (_) {
      // The buttons stay without a state; a tap still sends it.
    }
  }

  void _apply(Map<String, dynamic> data) {
    Set<int> ids(String key) => {for (final id in data[key] as List? ?? const []) (id as num).toInt()};
    setState(() {
      _liked = ids('liked_video_ids').contains(widget.request.id);
      _disliked = ids('disliked_video_ids').contains(widget.request.id);
      final channel = _video?.channelPk;
      _subscribed = channel == null ? null : ids('followed_channel_ids').contains(channel);
    });
  }

  /// More of the channel first, then the account's feed, as YouTube's "a continuación".
  Future<void> _loadNext() async {
    final session = context.read<Session>();
    final video = _video;
    List<Video> parse(dynamic list) => [for (final item in list as List) Video.fromJson(item as Map<String, dynamic>)];
    final results = await Future.wait([
      if (video?.channelId != null)
        session.api
            .get('/videos', query: {
              'channel_youtube_id': video!.channelId!,
              'status': 'ready',
              'format': 'video',
              'unwatched_by': '${session.user!.id}',
              'sort': 'date',
              'limit': '6',
            })
            .then(parse)
            .catchError((_) => <Video>[]),
      session.api
          .get('/videos/feed', query: {
            'user_id': '${session.user!.id}',
            'format': 'video',
            'status': 'ready',
            'seed': '${Random().nextInt(1 << 31)}',
            'limit': '24',
          })
          .then(parse)
          .catchError((_) => <Video>[]),
    ]);
    if (!mounted) return;
    final seen = <int>{widget.request.id};
    final channel = results.length > 1 ? results.first.take(3) : const <Video>[];
    final next = [
      for (final item in [...channel, ...results.last])
        if (item.ready && seen.add(item.id)) item,
    ];
    setState(() => _next = next);
    context.read<WatchController>().upNext = next.isEmpty ? null : next.first;
  }

  Future<void> _react(bool like) async {
    if (_busy) return;
    final session = context.read<Session>();
    final on = like ? (_liked ?? false) : (_disliked ?? false);
    final path = '/users/${session.user!.id}/${like ? 'likes' : 'dislikes'}/${widget.request.id}';
    setState(() => _busy = true);
    try {
      final data = await (on ? session.api.delete(path) : session.api.post(path)) as Map<String, dynamic>;
      if (mounted) _apply(data);
    } catch (error) {
      if (mounted) showMessage(context, '$error', error: true);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _toggleSubscribe() async {
    final channel = _video?.channelPk;
    if (channel == null || _busy) return;
    final session = context.read<Session>();
    final path = '/users/${session.user!.id}/follows/$channel';
    setState(() => _busy = true);
    try {
      final data = await ((_subscribed ?? false) ? session.api.delete(path) : session.api.post(path)) as Map<String, dynamic>;
      if (mounted) _apply(data);
    } catch (error) {
      if (mounted) showMessage(context, '$error', error: true);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  void _openChannel() {
    final video = _video;
    final navigator = rootNavigatorKey.currentContext;
    if (video?.channelId == null || navigator == null) return;
    context.read<WatchController>().close();
    openChannel(navigator, video!.channelId!, name: video.channelTitle);
  }

  @override
  Widget build(BuildContext context) {
    final video = _video;
    final request = widget.request;
    final meta = [
      formatViews(video?.viewCount),
      timeAgo(video?.publishedAt),
    ].where((part) => part.isNotEmpty).join(' · ');
    final description = video?.description?.trim() ?? '';
    return ListView(
      padding: EdgeInsets.only(bottom: MediaQuery.paddingOf(context).bottom + 16),
      children: [
        Semantics(
          button: description.isNotEmpty,
          label: description.isEmpty ? null : (_described ? 'Ocultar la descripción' : 'Mostrar la descripción'),
          child: InkWell(
            onTap: description.isEmpty ? null : () => setState(() => _described = !_described),
            child: Padding(
              padding: const EdgeInsets.fromLTRB(12, 12, 12, 8),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(request.title,
                      maxLines: _described ? null : 2,
                      overflow: _described ? null : TextOverflow.ellipsis,
                      style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w600, height: 1.3)),
                  if (meta.isNotEmpty || description.isNotEmpty) ...[
                    const SizedBox(height: 6),
                    Text.rich(
                      TextSpan(children: [
                        TextSpan(text: meta),
                        if (description.isNotEmpty)
                          TextSpan(
                            text: _described ? '  menos' : '  ...más',
                            style: const TextStyle(color: Palette.text, fontWeight: FontWeight.w600),
                          ),
                      ]),
                      style: const TextStyle(fontSize: 12, color: Palette.textMuted),
                    ),
                  ],
                ],
              ),
            ),
          ),
        ),
        if (video != null && video.channelTitle != null)
          InkWell(
            onTap: video.channelId == null ? null : _openChannel,
            child: Padding(
              padding: const EdgeInsets.fromLTRB(12, 4, 12, 4),
              child: Row(
                children: [
                  Avatar(url: video.channelAvatar, name: video.channelTitle!),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Text(video.channelTitle!,
                        maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w600)),
                  ),
                  if (_subscribed != null)
                    SubscribeButton(subscribed: _subscribed!, busy: _busy, onPressed: _toggleSubscribe),
                ],
              ),
            ),
          ),
        SizedBox(
          height: 52,
          child: ListView(
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.fromLTRB(12, 8, 12, 8),
            children: [
              _ActionPill(
                icon: (_liked ?? false) ? Icons.thumb_up : Icons.thumb_up_outlined,
                label: video?.likeCount == null ? 'Me gusta' : formatCount(video!.likeCount!),
                tooltip: (_liked ?? false) ? 'Quitar el me gusta' : 'Me gusta',
                selected: _liked ?? false,
                onTap: () => _react(true),
              ),
              const SizedBox(width: 8),
              _ActionPill(
                icon: (_disliked ?? false) ? Icons.thumb_down : Icons.thumb_down_outlined,
                tooltip: (_disliked ?? false) ? 'Quitar el no me gusta' : 'No me gusta',
                selected: _disliked ?? false,
                onTap: () => _react(false),
              ),
              if (context.read<Session>().user?.isAdmin ?? false) ...[
                const SizedBox(width: 8),
                _KeepPill(request: request, video: video),
              ],
            ],
          ),
        ),
        if (_described && description.isNotEmpty)
          Padding(
            padding: const EdgeInsets.fromLTRB(12, 4, 12, 8),
            child: Panel(
              padding: const EdgeInsets.all(12),
              child: SelectableText(description, style: const TextStyle(fontSize: 14, height: 1.4)),
            ),
          ),
        if (_next.isNotEmpty) ...[
          const Padding(
            padding: EdgeInsets.fromLTRB(12, 16, 12, 6),
            child: Text('A continuación', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w600)),
          ),
          for (final item in _next)
            VideoRow(
              video: item,
              onTap: () => context.read<WatchController>().play(watchRequest(item), video: item),
            ),
        ],
      ],
    );
  }
}

/// "12 mil", "1,2 M": the short count of YouTube's buttons.
String formatCount(int count) {
  if (count < 1000) return '$count';
  if (count < 1000000) return '${(count / 1000).floor()} mil';
  final millions = count / 1000000;
  return '${millions < 10 ? millions.toStringAsFixed(1).replaceAll('.', ',').replaceAll(',0', '') : millions.floor()} M';
}

/// A round grey button of the row under the title, as YouTube's.
class _ActionPill extends StatelessWidget {
  const _ActionPill({required this.icon, required this.tooltip, required this.onTap, this.label, this.selected = false});

  final IconData icon;
  final String tooltip;
  final String? label;
  final bool selected;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) => Tooltip(
        message: tooltip,
        child: Semantics(
          button: true,
          toggled: selected,
          label: tooltip,
          excludeSemantics: true,
          child: Material(
            color: Palette.surface2,
            shape: const StadiumBorder(),
            child: InkWell(
              customBorder: const StadiumBorder(),
              onTap: onTap,
              child: Padding(
                padding: EdgeInsets.symmetric(horizontal: label == null ? 12 : 14),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Icon(icon, size: 20, color: selected ? Palette.accentInk : Palette.text),
                    if (label != null) ...[
                      const SizedBox(width: 8),
                      Text(label!, style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w500)),
                    ],
                  ],
                ),
              ),
            ),
          ),
        ),
      );
}

/// "Guardar en el móvil" as a pill, with how far it is.
class _KeepPill extends StatelessWidget {
  const _KeepPill({required this.request, this.video});

  final PlayRequest request;
  final Video? video;

  @override
  Widget build(BuildContext context) {
    final item = context.watch<DeviceLibrary>().find(request.key);
    final api = context.read<Session>().api;
    if (item != null && item.done) {
      return const _ActionPill(icon: Icons.offline_pin, label: 'En el móvil', tooltip: 'Guardado en el móvil', selected: true, onTap: null);
    }
    if (item != null && item.status != 'failed') {
      final percent = (item.progress * 100).round();
      return _ActionPill(icon: Icons.downloading, label: percent > 0 ? '$percent %' : 'Guardando', tooltip: 'Guardando en el móvil', onTap: null);
    }
    return _ActionPill(
      icon: item == null ? Icons.download_for_offline_outlined : Icons.error_outline,
      label: item == null ? 'Guardar' : 'Reintentar',
      tooltip: item == null ? 'Guardar en el móvil' : 'Falló: volver a intentar',
      onTap: () => keepOnPhone(
        context,
        request,
        thumbnail: video == null ? null : api.image(video!.thumbnail),
        extension: video?.extension ?? 'mp4',
      ),
    );
  }
}
