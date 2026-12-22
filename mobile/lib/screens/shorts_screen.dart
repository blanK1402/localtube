import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../api/models.dart';
import '../state/session.dart';
import '../widgets/common.dart';
import '../widgets/video_card.dart';
import 'videos_screen.dart';

/// The downloaded Shorts, newest first, in a grid of vertical tiles.
class ShortsScreen extends StatelessWidget {
  const ShortsScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final api = context.read<Session>().api;
    return Scaffold(
      appBar: AppBar(title: const Text('Shorts'), actions: const [OfflineChip()]),
      body: Loader<List<Video>>(
        load: () async {
          final list = await api.get('/videos', query: {'status': 'ready', 'format': 'short', 'sort': 'newest', 'limit': '200'}) as List;
          return list.map((item) => Video.fromJson(item as Map<String, dynamic>)).toList();
        },
        builder: (context, videos, reload) => RefreshIndicator(
          onRefresh: reload,
          child: videos.isEmpty
              ? ListView(children: const [CenteredMessage('No hay Shorts descargados.', icon: Icons.smart_display_outlined)])
              : CustomScrollView(slivers: [ShortsGridSliver(videos: videos)]),
        ),
      ),
    );
  }
}
