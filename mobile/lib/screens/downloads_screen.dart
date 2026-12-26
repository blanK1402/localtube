import 'package:flutter/material.dart';

import '../theme.dart';
import 'auto_downloads_tab.dart';
import 'channel_downloads_tab.dart';
import 'yt_downloads_tab.dart';

/// The downloads to the server, for administrators: the queue, the latest uploads of channels, and
/// the lists the server keeps up to date by itself.
class DownloadsScreen extends StatelessWidget {
  const DownloadsScreen({super.key});

  @override
  Widget build(BuildContext context) => DefaultTabController(
        length: 3,
        child: Scaffold(
          appBar: AppBar(
            title: const Text('Descargas'),
            bottom: const TabBar(
              tabs: [
                Tab(icon: Icon(Icons.downloading, size: 20), text: 'Cola', iconMargin: EdgeInsets.only(bottom: 2)),
                Tab(icon: Icon(Icons.subscriptions_outlined, size: 20), text: 'De canales', iconMargin: EdgeInsets.only(bottom: 2)),
                Tab(icon: Icon(Icons.autorenew, size: 20), text: 'Automáticas', iconMargin: EdgeInsets.only(bottom: 2)),
              ],
              labelColor: Palette.text,
              unselectedLabelColor: Palette.textMuted,
              indicatorColor: Palette.accent,
            ),
          ),
          body: const TabBarView(children: [YtDownloadsTab(), ChannelDownloadsTab(), AutoDownloadsTab()]),
        ),
      );
}
