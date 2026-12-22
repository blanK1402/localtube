import 'package:flutter/material.dart';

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
              tabs: [Tab(text: 'Cola'), Tab(text: 'De canales'), Tab(text: 'Automáticas')],
            ),
          ),
          body: const TabBarView(children: [YtDownloadsTab(), ChannelDownloadsTab(), AutoDownloadsTab()]),
        ),
      );
}
