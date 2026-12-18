import 'package:flutter/material.dart';

import 'yt_downloads_tab.dart';

/// The downloads to the server, for administrators.
class DownloadsScreen extends StatelessWidget {
  const DownloadsScreen({super.key});

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: const Text('Descargas')),
        body: const YtDownloadsTab(),
      );
}
