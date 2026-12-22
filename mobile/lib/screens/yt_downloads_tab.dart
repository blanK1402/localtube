import 'dart:async';

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../api/api.dart';
import '../api/models.dart';
import '../state/session.dart';
import '../theme.dart';
import '../widgets/common.dart';

/// The YouTube downloads of the server: what is waiting, running, paused or failed, with the
/// progress of the running ones; a video by its link; and how many run at once and how fast.
class YtDownloadsTab extends StatefulWidget {
  const YtDownloadsTab({super.key});

  @override
  State<YtDownloadsTab> createState() => _YtDownloadsTabState();
}

class _YtDownloadsTabState extends State<YtDownloadsTab> with AutomaticKeepAliveClientMixin {
  List<Video>? _videos;
  Map<int, DownloadProgress> _progress = {};
  DownloadOptions? _options;
  String? _error;
  Timer? _listTimer;
  Timer? _progressTimer;
  /// The status shown, or null for every one.
  String? _filter;

  Api get _api => context.read<Session>().api;

  @override
  bool get wantKeepAlive => true;

  @override
  void initState() {
    super.initState();
    _reload();
    _listTimer = Timer.periodic(const Duration(seconds: 10), (_) => _loadList());
    _progressTimer = Timer.periodic(const Duration(seconds: 2), (_) => _loadProgress());
  }

  @override
  void dispose() {
    _listTimer?.cancel();
    _progressTimer?.cancel();
    super.dispose();
  }

  Future<void> _reload() async {
    await Future.wait([_loadList(), _loadProgress(), _loadOptions()]);
  }

  Future<void> _loadList() async {
    try {
      final list = await _api.get('/videos', query: {'status': 'downloaded', 'limit': '500'}) as List;
      final videos = list
          .map((item) => Video.fromJson(item as Map<String, dynamic>))
          .where((video) => video.active || video.downloadStatus == 'failed')
          .toList();
      if (!mounted) return;
      setState(() {
        _videos = videos;
        _error = null;
      });
    } catch (error) {
      if (mounted && _videos == null) setState(() => _error = '$error');
    }
  }

  Future<void> _loadProgress() async {
    try {
      final list = await _api.get('/downloads/progress') as List;
      final progress = {
        for (final item in list.map((item) => DownloadProgress.fromJson(item as Map<String, dynamic>))) item.id: item,
      };
      // A download that stopped running changed its status: the list is read again.
      final finished = _progress.keys.any((id) => !progress.containsKey(id));
      if (mounted) setState(() => _progress = progress);
      if (finished) unawaited(_loadList());
    } catch (_) {
      // The next tick tries again.
    }
  }

  Future<void> _loadOptions() async {
    try {
      final options = DownloadOptions.fromJson(await _api.get('/download-options') as Map<String, dynamic>);
      if (mounted) setState(() => _options = options);
    } catch (_) {}
  }

  Future<void> _act(Future<dynamic> Function() action, {String? done}) async {
    await runAction(context, () async => action(), done: done);
    await _loadList();
  }

  Future<void> _setWorkers() async {
    final value = await askNumber(context, title: 'Descargas a la vez', value: _options?.workers ?? 1, min: 1, max: 8, help: 'De 1 a 8.');
    if (value == null || !mounted) return;
    await _act(() => _api.put('/download-options', {'workers': value}));
    await _loadOptions();
  }

  Future<void> _setSpeed() async {
    final value = await askNumber(
      context,
      title: 'Velocidad de cada descarga',
      value: _options?.speedLimit ?? 0,
      min: 0,
      max: 1000000,
      help: 'En KB/s. 0: sin límite. Las descargas en curso siguen desde donde iban.',
    );
    if (value == null || !mounted) return;
    await _act(() => _api.put('/download-options', {'speed_limit': value}));
    await _loadOptions();
  }

  Future<void> _addByLink() async {
    final added = await showDialog<bool>(context: context, builder: (_) => _AddVideoDialog(api: _api, defaultQuality: _options?.defaultQuality ?? 720));
    if (added == true) await _loadList();
  }

  @override
  Widget build(BuildContext context) {
    super.build(context);
    final all = _videos;
    final failed = all?.where((video) => video.downloadStatus == 'failed').length ?? 0;
    final counts = <String, int>{};
    for (final video in all ?? const <Video>[]) {
      counts.update(video.downloadStatus ?? '', (n) => n + 1, ifAbsent: () => 1);
    }
    // A status with nothing left shows every download again.
    final filter = (counts[_filter] ?? 0) > 0 ? _filter : null;
    final videos = filter == null ? all : all?.where((video) => video.downloadStatus == filter).toList();
    final activeIds = [for (final video in all ?? const <Video>[]) if (video.active) video.id];
    final failedIds = [for (final video in all ?? const <Video>[]) if (video.downloadStatus == 'failed') video.id];
    return RefreshIndicator(
      onRefresh: _reload,
      child: ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.only(bottom: 24),
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 16, 16, 0),
            child: Panel(
              padding: const EdgeInsets.symmetric(vertical: 4),
              child: Column(
                children: [
                  ListTile(
                    leading: const Icon(Icons.layers_outlined),
                    title: const Text('Descargas a la vez'),
                    trailing: Text('${_options?.workers ?? '—'}', style: const TextStyle(fontSize: 16)),
                    onTap: _options == null ? null : _setWorkers,
                  ),
                  ListTile(
                    leading: const Icon(Icons.speed),
                    title: const Text('Velocidad de cada una'),
                    trailing: Text(
                      _options == null ? '—' : (_options!.speedLimit == 0 ? 'Sin límite' : '${_options!.speedLimit} KB/s'),
                      style: const TextStyle(fontSize: 16),
                    ),
                    onTap: _options == null ? null : _setSpeed,
                  ),
                ],
              ),
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 0),
            child: Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                FilledButton.icon(onPressed: _addByLink, icon: const Icon(Icons.add_link), label: const Text('Añadir por enlace')),
                OutlinedButton.icon(
                  onPressed: () => _act(() => _api.post('/downloads/pause-all'), done: 'En pausa'),
                  icon: const Icon(Icons.pause),
                  label: const Text('Pausar todo'),
                ),
                OutlinedButton.icon(
                  onPressed: () => _act(() => _api.post('/downloads/resume-all'), done: 'Reanudadas'),
                  icon: const Icon(Icons.play_arrow),
                  label: const Text('Reanudar todo'),
                ),
                if (failed > 0)
                  OutlinedButton.icon(
                    onPressed: () => _act(() => _api.post('/downloads/retry-all'), done: 'En cola otra vez'),
                    icon: const Icon(Icons.refresh),
                    label: Text('Reintentar $failed'),
                  ),
                if (failed > 0)
                  OutlinedButton.icon(
                    onPressed: () async {
                      if (await confirm(context, 'Quitar $failed fallidas', body: 'Salen de las descargas; se pueden volver a pedir.', action: 'Quitar')) {
                        await _act(() => _api.post('/downloads/discard-failed', {'ids': failedIds}), done: 'Fallidas quitadas');
                      }
                    },
                    icon: const Icon(Icons.playlist_remove),
                    label: const Text('Quitar fallidas'),
                  ),
                if (activeIds.isNotEmpty)
                  OutlinedButton.icon(
                    style: OutlinedButton.styleFrom(foregroundColor: Palette.danger),
                    onPressed: () async {
                      if (await confirm(context, 'Vaciar la cola', body: 'Se cancelan ${activeIds.length} descargas y se borran sus archivos a medias.', action: 'Vaciar', danger: true)) {
                        await _act(() => _api.post('/downloads/cancel', {'ids': activeIds}), done: 'Cola vacía');
                      }
                    },
                    icon: const Icon(Icons.clear_all),
                    label: const Text('Vaciar cola'),
                  ),
              ],
            ),
          ),
          const SectionTitle('En la cola'),
          if (all != null && all.isNotEmpty)
            SizedBox(
              height: 40,
              child: ListView(
                scrollDirection: Axis.horizontal,
                padding: const EdgeInsets.symmetric(horizontal: 16),
                children: [
                  for (final (status, label) in const [
                    (null, 'Todas'),
                    ('downloading', 'Descargando'),
                    ('queued', 'En cola'),
                    ('paused', 'En pausa'),
                    ('failed', 'Fallidas'),
                  ])
                    if (status == null || (counts[status] ?? 0) > 0)
                      Padding(
                        padding: const EdgeInsets.only(right: 8),
                        child: ChoiceChip(
                          label: Text(status == null ? '$label ${all.length}' : '$label ${counts[status]}'),
                          selected: filter == status,
                          onSelected: (_) => setState(() => _filter = status),
                        ),
                      ),
                ],
              ),
            ),
          if (videos == null && _error == null) const Padding(padding: EdgeInsets.all(32), child: Center(child: CircularProgressIndicator())),
          if (_error != null && videos == null)
            CenteredMessage(_error!, icon: Icons.cloud_off_outlined, action: FilledButton(onPressed: _reload, child: const Text('Reintentar'))),
          if (videos != null && videos.isEmpty) const CenteredMessage('No hay descargas pendientes.', icon: Icons.download_done),
          if (videos != null)
            for (final video in videos)
              _DownloadRow(
                video: video,
                progress: _progress[video.id],
                onPause: () => _act(() => _api.post('/downloads/${video.id}/pause')),
                onResume: () => _act(() => _api.post('/downloads/${video.id}/resume')),
                onRetry: () => _act(() => _api.post('/downloads/${video.id}/retry')),
                onCancel: () async {
                  if (await confirm(context, 'Quitar de la cola', body: video.title, action: 'Quitar', danger: true)) {
                    await _act(() => _api.post('/downloads/cancel', {'ids': [video.id]}));
                  }
                },
                onDiscard: () => _act(() => _api.post('/downloads/discard-failed', {'ids': [video.id]})),
              ),
        ],
      ),
    );
  }
}

class _DownloadRow extends StatelessWidget {
  const _DownloadRow({
    required this.video,
    required this.progress,
    required this.onPause,
    required this.onResume,
    required this.onRetry,
    required this.onCancel,
    required this.onDiscard,
  });

  final Video video;
  final DownloadProgress? progress;
  final VoidCallback onPause;
  final VoidCallback onResume;
  final VoidCallback onRetry;
  final VoidCallback onCancel;
  final VoidCallback onDiscard;

  @override
  Widget build(BuildContext context) {
    final api = context.read<Session>().api;
    final status = video.downloadStatus;
    final (label, color) = switch (status) {
      'downloading' => ('Descargando', Palette.accent),
      'paused' => ('En pausa', Palette.textMuted),
      'failed' => ('Falló', Palette.danger),
      _ => ('En cola', Palette.textMuted),
    };
    final p = progress;
    final details = p == null
        ? ''
        : [
            '${formatBytes(p.done)} de ${formatBytes(p.total)}',
            formatSpeed(p.speed),
            formatEta(p.eta),
          ].where((part) => part.isNotEmpty).join(' · ');
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 6, 8, 6),
      child: Row(
        children: [
          SizedBox(
            width: 112,
            child: ClipRRect(
              borderRadius: BorderRadius.circular(8),
              child: AspectRatio(aspectRatio: 16 / 9, child: NetImage(api.image(video.thumbnail))),
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(video.title, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 13)),
                const SizedBox(height: 4),
                Row(children: [StatusChip(label, color: color)]),
                if (status == 'downloading') ...[
                  const SizedBox(height: 6),
                  LinearProgressIndicator(value: p?.fraction),
                  if (details.isNotEmpty)
                    Padding(padding: const EdgeInsets.only(top: 4), child: Text(details, style: const TextStyle(fontSize: 11, color: Palette.textMuted))),
                ],
              ],
            ),
          ),
          PopupMenuButton<VoidCallback>(
            onSelected: (action) => action(),
            itemBuilder: (_) => [
              if (status == 'queued' || status == 'downloading') PopupMenuItem(value: onPause, child: const Text('Pausar')),
              if (status == 'paused') PopupMenuItem(value: onResume, child: const Text('Reanudar')),
              if (status == 'failed') PopupMenuItem(value: onRetry, child: const Text('Reintentar')),
              if (status == 'failed') PopupMenuItem(value: onDiscard, child: const Text('Quitar de las descargas')),
              if (status != 'failed') PopupMenuItem(value: onCancel, child: const Text('Cancelar')),
            ],
          ),
        ],
      ),
    );
  }
}

/// A video by its YouTube link: its qualities are read first, then it is queued.
class _AddVideoDialog extends StatefulWidget {
  const _AddVideoDialog({required this.api, required this.defaultQuality});

  final Api api;
  final int defaultQuality;

  @override
  State<_AddVideoDialog> createState() => _AddVideoDialogState();
}

class _AddVideoDialogState extends State<_AddVideoDialog> {
  final _url = TextEditingController();
  List<int>? _qualities;
  String? _status;
  int? _quality;
  bool _audioOnly = false;
  bool _busy = false;
  String? _error;

  Future<void> _check() async {
    final url = _url.text.trim();
    if (url.isEmpty) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final data = await widget.api.get('/downloads/check', query: {'url': url}) as Map<String, dynamic>;
      final qualities = (data['qualities'] as List? ?? const []).whereType<num>().map((q) => q.toInt()).toList()..sort((a, b) => b.compareTo(a));
      setState(() {
        _qualities = qualities;
        _status = data['download_status'] as String?;
        _quality = qualities.where((q) => q <= widget.defaultQuality).firstOrNull ?? qualities.lastOrNull;
      });
    } on ApiException catch (error) {
      setState(() => _error = error.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _start() async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await widget.api.post('/downloads', {'url': _url.text.trim(), 'quality': _quality, 'audio_only': _audioOnly});
      if (mounted) {
        showMessage(context, 'En la cola');
        Navigator.pop(context, true);
      }
    } on ApiException catch (error) {
      setState(() {
        _error = error.message;
        _busy = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final qualities = _qualities;
    return AlertDialog(
      title: const Text('Añadir por enlace'),
      content: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            TextField(
              controller: _url,
              keyboardType: TextInputType.url,
              decoration: const InputDecoration(hintText: 'https://www.youtube.com/watch?v=…'),
              onChanged: (_) => setState(() => _qualities = null),
              onSubmitted: (_) => _check(),
            ),
            if (_status != null)
              Padding(
                padding: const EdgeInsets.only(top: 8),
                child: Text(_status == 'ready' ? 'Ya está descargado.' : 'Ya está en las descargas ($_status).',
                    style: const TextStyle(color: Palette.accent)),
              ),
            if (qualities != null) ...[
              const SizedBox(height: 12),
              const Text('Calidad', style: TextStyle(color: Palette.textMuted)),
              const SizedBox(height: 6),
              Wrap(
                spacing: 6,
                runSpacing: 6,
                children: [
                  for (final q in qualities)
                    ChoiceChip(label: Text('${q}p'), selected: _quality == q, onSelected: _audioOnly ? null : (_) => setState(() => _quality = q)),
                ],
              ),
              SwitchListTile(
                contentPadding: EdgeInsets.zero,
                title: const Text('Solo audio'),
                value: _audioOnly,
                onChanged: (value) => setState(() => _audioOnly = value),
              ),
            ],
            if (_error != null) Padding(padding: const EdgeInsets.only(top: 8), child: Text(_error!, style: const TextStyle(color: Palette.danger))),
          ],
        ),
      ),
      actions: [
        TextButton(onPressed: () => Navigator.pop(context), child: const Text('Cancelar')),
        FilledButton(
          onPressed: _busy ? null : (qualities == null ? _check : _start),
          child: _busy
              ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2))
              : Text(qualities == null ? 'Comprobar' : 'Descargar'),
        ),
      ],
    );
  }
}
