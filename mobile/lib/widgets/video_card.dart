import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../api/models.dart';
import '../screens/channel_screen.dart';
import '../screens/player_screen.dart';
import '../state/session.dart';
import '../state/watch.dart';
import '../theme.dart';
import 'common.dart';
import 'keep_button.dart';

/// "412 mil vistas", "1,2 M de vistas", as YouTube writes them in Spanish. Empty when unknown.
String formatViews(int? views) {
  if (views == null) return '';
  if (views < 1000) return views == 1 ? '1 vista' : '$views vistas';
  if (views < 1000000) return '${(views / 1000).floor()} mil vistas';
  final millions = views / 1000000;
  final text = millions < 10 ? millions.toStringAsFixed(1).replaceAll('.', ',').replaceAll(',0', '') : '${millions.floor()}';
  return '$text M de vistas';
}

/// "hace 5 horas", "hace 3 días", "hace 2 años". Empty when unknown.
String timeAgo(DateTime? date) {
  if (date == null) return '';
  final diff = DateTime.now().difference(date);
  String unit(int n, String one, String many) => 'hace $n ${n == 1 ? one : many}';
  if (diff.inMinutes < 60) return unit(diff.inMinutes.clamp(1, 59), 'minuto', 'minutos');
  if (diff.inHours < 24) return unit(diff.inHours, 'hora', 'horas');
  if (diff.inDays < 7) return unit(diff.inDays, 'día', 'días');
  if (diff.inDays < 30) return unit(diff.inDays ~/ 7, 'semana', 'semanas');
  if (diff.inDays < 365) return unit(diff.inDays ~/ 30, 'mes', 'meses');
  return unit(diff.inDays ~/ 365, 'año', 'años');
}

/// Opens a video of the server: a long one on the watch page, a Short on a player of its own (the
/// watch page pauses meanwhile).
void playVideo(BuildContext context, Video video) {
  final watch = context.read<WatchController>();
  if (video.isShort) {
    watch.pause();
    openPlayer(context, watchRequest(video));
    return;
  }
  watch.play(watchRequest(video), video: video);
}

/// A channel's round avatar from the server's cache, or its initial when it has none.
class Avatar extends StatelessWidget {
  const Avatar({super.key, required this.url, required this.name, this.size = 36});

  final String? url;
  final String name;
  final double size;

  @override
  Widget build(BuildContext context) {
    final api = context.read<Session>().api;
    final initial = Container(
      color: Palette.surface3,
      alignment: Alignment.center,
      child: Text(name.isEmpty ? '?' : name.characters.first.toUpperCase(),
          style: TextStyle(fontSize: size * 0.42, fontWeight: FontWeight.w600, color: Palette.text)),
    );
    final image = api.image(url);
    return ClipOval(
      child: SizedBox(
        width: size,
        height: size,
        child: image == null
            ? initial
            : Image.network(image, fit: BoxFit.cover, errorBuilder: (_, _, _) => initial),
      ),
    );
  }
}

/// The 16:9 picture of a video with its length in the corner and, when given, how far it was watched.
class Thumb extends StatelessWidget {
  const Thumb({super.key, required this.video, this.radius = 12, this.progress, this.badge});

  final Video video;
  final double radius;

  /// 0 to 1: the bar at the bottom of a video left halfway.
  final double? progress;

  /// A short label in the accent at the top left ("NUEVO").
  final String? badge;

  @override
  Widget build(BuildContext context) {
    final api = context.read<Session>().api;
    final duration = formatDuration(video.duration);
    return ClipRRect(
      borderRadius: BorderRadius.circular(radius),
      child: AspectRatio(
        aspectRatio: 16 / 9,
        child: Stack(
          fit: StackFit.expand,
          children: [
            NetImage(api.image(video.thumbnail), icon: Icons.smart_display_outlined),
            if (badge != null)
              Positioned(
                left: 8,
                top: 8,
                child: Container(
                  padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                  decoration: BoxDecoration(color: Palette.accent, borderRadius: BorderRadius.circular(4)),
                  child: Text(badge!, style: const TextStyle(fontSize: 10, fontWeight: FontWeight.w700, color: Palette.onAccent, letterSpacing: 0.4)),
                ),
              ),
            if (duration.isNotEmpty)
              Positioned(
                right: 8,
                bottom: progress != null ? 10 : 8,
                child: Container(
                  padding: const EdgeInsets.symmetric(horizontal: 5, vertical: 1),
                  decoration: BoxDecoration(color: Colors.black.withValues(alpha: 0.8), borderRadius: BorderRadius.circular(4)),
                  child: Text(duration, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w500, color: Colors.white)),
                ),
              ),
            if (progress != null)
              Align(
                alignment: Alignment.bottomLeft,
                child: SizedBox(
                  height: 4,
                  child: Stack(
                    children: [
                      Container(color: Colors.white.withValues(alpha: 0.3)),
                      FractionallySizedBox(widthFactor: progress!.clamp(0.0, 1.0), child: Container(color: Palette.accent)),
                    ],
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }
}

/// A video as YouTube's phone app shows it: the picture across the width, then the channel's avatar,
/// the title in two lines and "canal · vistas · hace". On a grid the picture keeps rounded corners.
class VideoCard extends StatelessWidget {
  const VideoCard({super.key, required this.video, this.edgeToEdge = false, this.badge});

  final Video video;

  /// One column on a phone: the picture runs from edge to edge, square corners, as YouTube.
  final bool edgeToEdge;
  final String? badge;

  @override
  Widget build(BuildContext context) {
    final api = context.read<Session>().api;
    final meta = [video.channelTitle ?? '', formatViews(video.viewCount), timeAgo(video.publishedAt)].where((part) => part.isNotEmpty).join(' · ');
    return InkWell(
      onTap: () => playVideo(context, video),
      borderRadius: edgeToEdge ? null : BorderRadius.circular(12),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Thumb(video: video, radius: edgeToEdge ? 0 : 12, badge: badge),
          Padding(
            padding: EdgeInsets.fromLTRB(edgeToEdge ? 12 : 0, 10, 0, 12),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                // The avatar opens the channel, as on YouTube.
                Semantics(
                  button: true,
                  label: 'Canal ${video.channelTitle ?? ''}',
                  child: GestureDetector(
                    onTap: video.channelId == null ? null : () => openChannel(context, video.channelId!, name: video.channelTitle),
                    child: Avatar(url: video.channelAvatar, name: video.channelTitle ?? ''),
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(video.title, maxLines: 2, overflow: TextOverflow.ellipsis,
                          style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w500, height: 1.3)),
                      const SizedBox(height: 4),
                      Text(meta, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12, color: Palette.textMuted)),
                    ],
                  ),
                ),
                KeepButton(
                  request: PlayRequest(kind: 'video', id: video.id, title: video.title, subtitle: video.channelTitle),
                  thumbnail: api.image(video.thumbnail),
                  extension: video.extension,
                ),
                if (!(context.read<Session>().user?.isAdmin ?? false)) const SizedBox(width: 8),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

/// A sideways row of small cards: "Nuevo de tus suscripciones", "Seguir viendo".
class VideoRail extends StatelessWidget {
  const VideoRail({super.key, required this.title, required this.videos, this.progress, this.badge, this.onMore});

  final String title;
  final List<Video> videos;

  /// How far each video was watched, by its id.
  final Map<int, double>? progress;
  final String? badge;
  final VoidCallback? onMore;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 16, 4, 8),
          child: Row(
            children: [
              Expanded(child: Text(title, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w600))),
              if (onMore != null) TextButton(onPressed: onMore, child: const Text('Ver todo')),
            ],
          ),
        ),
        SizedBox(
          height: 200,
          child: ListView.separated(
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.symmetric(horizontal: 16),
            itemCount: videos.length,
            separatorBuilder: (_, _) => const SizedBox(width: 12),
            itemBuilder: (context, index) {
              final video = videos[index];
              return SizedBox(
                width: 240,
                child: InkWell(
                  onTap: () => playVideo(context, video),
                  borderRadius: BorderRadius.circular(12),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Thumb(video: video, progress: progress?[video.id], badge: badge),
                      const SizedBox(height: 8),
                      Text(video.title, maxLines: 2, overflow: TextOverflow.ellipsis,
                          style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w500, height: 1.3)),
                      const SizedBox(height: 2),
                      Text(video.channelTitle ?? '', maxLines: 1, overflow: TextOverflow.ellipsis,
                          style: const TextStyle(fontSize: 12, color: Palette.textMuted)),
                    ],
                  ),
                ),
              );
            },
          ),
        ),
      ],
    );
  }
}

/// A Short: the vertical picture with its title over the bottom.
class ShortTile extends StatelessWidget {
  const ShortTile({super.key, required this.video});

  final Video video;

  @override
  Widget build(BuildContext context) {
    final api = context.read<Session>().api;
    return InkWell(
      onTap: () => playVideo(context, video),
      borderRadius: BorderRadius.circular(12),
      child: ClipRRect(
        borderRadius: BorderRadius.circular(12),
        child: Stack(
          fit: StackFit.expand,
          children: [
            NetImage(api.image(video.thumbnail), icon: Icons.smart_display_outlined),
            Align(
              alignment: Alignment.bottomLeft,
              child: Container(
                width: double.infinity,
                padding: const EdgeInsets.fromLTRB(10, 24, 10, 10),
                decoration: const BoxDecoration(
                  gradient: LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: [Colors.transparent, Colors.black87]),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(video.title, maxLines: 2, overflow: TextOverflow.ellipsis,
                        style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w500, color: Colors.white)),
                    if (video.viewCount != null)
                      Text(formatViews(video.viewCount), style: const TextStyle(fontSize: 11, color: Colors.white70)),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// How many columns of cards fit: one on a phone held upright, as YouTube.
int cardColumns(double width) => width < 600 ? 1 : (width < 960 ? 2 : 3);

/// A feed of videos as YouTube lays it out: one edge-to-edge card per row on a phone, a grid on a
/// tablet or a phone on its side.
class VideoFeedSliver extends StatelessWidget {
  const VideoFeedSliver({super.key, required this.videos, this.badgeFor});

  final List<Video> videos;
  final String? Function(Video video)? badgeFor;

  @override
  Widget build(BuildContext context) {
    final columns = cardColumns(MediaQuery.sizeOf(context).width);
    if (columns == 1) {
      return SliverList.builder(
        itemCount: videos.length,
        itemBuilder: (context, index) => VideoCard(video: videos[index], edgeToEdge: true, badge: badgeFor?.call(videos[index])),
      );
    }
    return SliverPadding(
      padding: const EdgeInsets.fromLTRB(16, 8, 16, 0),
      sliver: SliverGrid.builder(
        gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
          crossAxisCount: columns,
          crossAxisSpacing: 16,
          // The picture is 16:9 of the column; the text under it takes up to about 108 px.
          mainAxisExtent: (MediaQuery.sizeOf(context).width - 32 - 16 * (columns - 1)) / columns * 9 / 16 + 108,
        ),
        itemCount: videos.length,
        itemBuilder: (context, index) => VideoCard(video: videos[index], badge: badgeFor?.call(videos[index])),
      ),
    );
  }
}

/// Shorts in a grid of vertical tiles, two on a phone.
class ShortsGridSliver extends StatelessWidget {
  const ShortsGridSliver({super.key, required this.videos});

  final List<Video> videos;

  @override
  Widget build(BuildContext context) => SliverPadding(
        padding: const EdgeInsets.all(12),
        sliver: SliverGrid.builder(
          gridDelegate: const SliverGridDelegateWithMaxCrossAxisExtent(
            maxCrossAxisExtent: 220,
            childAspectRatio: 9 / 16,
            mainAxisSpacing: 8,
            crossAxisSpacing: 8,
          ),
          itemCount: videos.length,
          itemBuilder: (context, index) => ShortTile(video: videos[index]),
        ),
      );
}

/// YouTube's Shorts shelf in the home: a "Shorts" heading and a sideways row of vertical tiles.
class ShortsShelf extends StatelessWidget {
  const ShortsShelf({super.key, required this.videos, this.onMore});

  final List<Video> videos;

  /// Goes to the Shorts tab.
  final VoidCallback? onMore;

  @override
  Widget build(BuildContext context) {
    // Two tiles and a bit of the third on a phone, so the row reads as one that scrolls.
    final width = (MediaQuery.sizeOf(context).width / 2.3).clamp(140.0, 200.0);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 12, 4, 8),
          child: Row(
            children: [
              const Icon(Icons.smart_display, color: Palette.accent, size: 26),
              const SizedBox(width: 8),
              const Expanded(child: Text('Shorts', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w600))),
              if (onMore != null) TextButton(onPressed: onMore, child: const Text('Ver todo')),
            ],
          ),
        ),
        SizedBox(
          height: width * 16 / 9,
          child: ListView.separated(
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.symmetric(horizontal: 16),
            itemCount: videos.length,
            separatorBuilder: (_, _) => const SizedBox(width: 8),
            itemBuilder: (context, index) => SizedBox(width: width, child: ShortTile(video: videos[index])),
          ),
        ),
        const SizedBox(height: 16),
        const Divider(height: 1, thickness: 4, color: Palette.surface),
        const SizedBox(height: 8),
      ],
    );
  }
}

/// A video in one compact row, as YouTube lists a channel's videos and the ones under the player:
/// the picture on the left, the title and "canal · vistas · hace" on the right.
class VideoRow extends StatelessWidget {
  const VideoRow({super.key, required this.video, this.showChannel = true, this.onTap});

  final Video video;
  final bool showChannel;

  /// Instead of opening the player (the watch page plays the next video in place).
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final meta = [if (showChannel) video.channelTitle ?? '', formatViews(video.viewCount), timeAgo(video.publishedAt)]
        .where((part) => part.isNotEmpty)
        .join(' · ');
    return InkWell(
      onTap: onTap ?? () => playVideo(context, video),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            SizedBox(width: 160, child: Thumb(video: video, radius: 8)),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(video.title, maxLines: 2, overflow: TextOverflow.ellipsis,
                      style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w500, height: 1.3)),
                  const SizedBox(height: 4),
                  Text(meta, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12, color: Palette.textMuted)),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
