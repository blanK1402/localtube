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

  Future<void> _retryFailed() => _act(() => _api.post('/downloads/retry-all'), done: 'En cola otra vez');

  Future<void> _discardFailed(List<int> ids) async {
    if (await confirm(context, 'Quitar ${ids.length} fallidas', body: 'Salen de las descargas; se pueden volver a pedir.', action: 'Quitar')) {
      await _act(() => _api.post('/downloads/discard-failed', {'ids': ids}), done: 'Fallidas quitadas');
    }
  }

  Future<void> _emptyQueue(List<int> ids) async {
    if (await confirm(context, 'Vaciar la cola', body: 'Se cancelan ${ids.length} descargas y se borran sus archivos a medias.', action: 'Vaciar', danger: true)) {
      await _act(() => _api.post('/downloads/cancel', {'ids': ids}), done: 'Cola vacía');
    }
  }

  @override
  Widget build(BuildContext context) {
    super.build(context);
    final all = _videos;
    final counts = <String, int>{};
    for (final video in all ?? const <Video>[]) {
      counts.update(video.downloadStatus ?? '', (n) => n + 1, ifAbsent: () => 1);
    }
    final failed = counts['failed'] ?? 0;
    // A status with nothing left shows every download again.
    final filter = (counts[_filter] ?? 0) > 0 ? _filter : null;
    final videos = filter == null ? all : all?.where((video) => video.downloadStatus == filter).toList();
    // Running first, then waiting, paused and failed, as the queue goes.
    const order = {'downloading': 0, 'queued': 1, 'paused': 2, 'failed': 3};
    videos?.sort((a, b) => (order[a.downloadStatus] ?? 9).compareTo(order[b.downloadStatus] ?? 9));
    final activeIds = [for (final video in all ?? const <Video>[]) if (video.active) video.id];
    final failedIds = [for (final video in all ?? const <Video>[]) if (video.downloadStatus == 'failed') video.id];
    final running = (counts['downloading'] ?? 0) + (counts['queued'] ?? 0);
    final paused = counts['paused'] ?? 0;
    final speed = _progress.values.fold<double>(0, (sum, item) => sum + (item.speed ?? 0));
    final options = _options;

    return Scaffold(
      backgroundColor: Colors.transparent,
      floatingActionButton: FloatingActionButton.extended(
        onPressed: _addByLink,
        icon: const Icon(Icons.add_link),
        label: const Text('Añadir enlace'),
        backgroundColor: Palette.accent,
        foregroundColor: Palette.onAccent,
      ),
      body: RefreshIndicator(
        onRefresh: _reload,
        child: ListView(
          physics: const AlwaysScrollableScrollPhysics(),
          // Room for the floating button over the last row.
          padding: const EdgeInsets.only(bottom: 96),
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 16, 16, 0),
              child: Panel(
                padding: const EdgeInsets.fromLTRB(8, 8, 8, 12),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    // The counts are the filters: a tap shows only those, another tap shows all.
                    Row(
                      children: [
                        _Stat(
                          count: counts['downloading'] ?? 0,
                          label: 'Descargando',
                          color: Palette.accent,
                          selected: filter == 'downloading',
                          onTap: () => setState(() => _filter = filter == 'downloading' ? null : 'downloading'),
                        ),
                        _Stat(
                          count: counts['queued'] ?? 0,
                          label: 'En cola',
                          selected: filter == 'queued',
                          onTap: () => setState(() => _filter = filter == 'queued' ? null : 'queued'),
                        ),
                        _Stat(
                          count: paused,
                          label: 'En pausa',
                          selected: filter == 'paused',
                          onTap: () => setState(() => _filter = filter == 'paused' ? null : 'paused'),
                        ),
                        _Stat(
                          count: failed,
                          label: 'Fallidas',
                          color: failed > 0 ? Palette.danger : null,
                          selected: filter == 'failed',
                          onTap: () => setState(() => _filter = filter == 'failed' ? null : 'failed'),
                        ),
                      ],
                    ),
                    if (speed > 0)
                      Padding(
                        padding: const EdgeInsets.fromLTRB(8, 10, 8, 0),
                        child: Row(
                          children: [
                            const Icon(Icons.south, size: 16, color: Palette.accentInk),
                            const SizedBox(width: 6),
                            Text('${formatSpeed(speed)} en total', style: const TextStyle(fontSize: 13, color: Palette.textMuted)),
                          ],
                        ),
                      ),
                    const SizedBox(height: 10),
                    Padding(
                      padding: const EdgeInsets.symmetric(horizontal: 8),
                      child: Wrap(
                        spacing: 8,
                        runSpacing: 8,
                        children: [
                          _SettingButton(
                            icon: Icons.layers_outlined,
                            text: options == null ? '—' : '${options.workers} a la vez',
                            label: 'Descargas a la vez: ${options?.workers ?? '—'}. Cambiar',
                            onTap: options == null ? null : _setWorkers,
                          ),
                          _SettingButton(
                            icon: Icons.speed,
                            text: options == null ? '—' : (options.speedLimit == 0 ? 'Sin límite' : '${options.speedLimit} KB/s'),
                            label: 'Velocidad de cada descarga: ${options == null ? '—' : (options.speedLimit == 0 ? 'sin límite' : '${options.speedLimit} KB/s')}. Cambiar',
                            onTap: options == null ? null : _setSpeed,
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 12, 8, 0),
              child: Row(
                children: [
                  Expanded(
                    child: Text(
                      filter == null ? 'Todas las descargas' : const {'downloading': 'Descargando', 'queued': 'En cola', 'paused': 'En pausa', 'failed': 'Fallidas'}[filter]!,
                      style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w600),
                    ),
                  ),
                  if (running > 0)
                    IconButton(
                      tooltip: 'Pausar todo',
                      onPressed: () => _act(() => _api.post('/downloads/pause-all'), done: 'En pausa'),
                      icon: const Icon(Icons.pause_circle_outline),
                    ),
                  if (paused > 0)
                    IconButton(
                      tooltip: 'Reanudar todo',
                      onPressed: () => _act(() => _api.post('/downloads/resume-all'), done: 'Reanudadas'),
                      icon: const Icon(Icons.play_circle_outline),
                    ),
                  if (failed > 0 || activeIds.isNotEmpty)
                    PopupMenuButton<VoidCallback>(
                      tooltip: 'Más acciones',
                      onSelected: (action) => action(),
                      itemBuilder: (_) => [
                        if (failed > 0)
                          PopupMenuItem(
                            value: _retryFailed,
                            child: ListTile(leading: const Icon(Icons.refresh), title: Text('Reintentar $failed fallidas')),
                          ),
                        if (failed > 0)
                          PopupMenuItem(
                            value: () => _discardFailed(failedIds),
                            child: const ListTile(leading: Icon(Icons.playlist_remove), title: Text('Quitar las fallidas')),
                          ),
                        if (activeIds.isNotEmpty)
                          PopupMenuItem(
                            value: () => _emptyQueue(activeIds),
                            child: const ListTile(
                              leading: Icon(Icons.clear_all, color: Palette.danger),
                              title: Text('Vaciar la cola', style: TextStyle(color: Palette.danger)),
                            ),
                          ),
                      ],
                    ),
                ],
              ),
            ),
            if (videos == null && _error == null) const Padding(padding: EdgeInsets.all(32), child: Center(child: CircularProgressIndicator())),
            if (_error != null && videos == null)
              CenteredMessage(_error!, icon: Icons.cloud_off_outlined, action: FilledButton(onPressed: _reload, child: const Text('Reintentar'))),
            if (videos != null && videos.isEmpty)
              const CenteredMessage('No hay descargas pendientes. Añade un enlace o descarga lo último de tus canales.', icon: Icons.download_done),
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
      ),
    );
  }
}

/// A count of the queue that filters it: big number, label under it.
class _Stat extends StatelessWidget {
  const _Stat({required this.count, required this.label, required this.selected, required this.onTap, this.color});

  final int count;
  final String label;
  final bool selected;
  final VoidCallback onTap;
  final Color? color;

  @override
  Widget build(BuildContext context) => Expanded(
        child: Semantics(
          button: true,
          selected: selected,
          label: '$count $label${selected ? ', filtro activo' : ''}',
          excludeSemantics: true,
          child: Material(
            color: selected ? Palette.surface3 : Colors.transparent,
            borderRadius: BorderRadius.circular(12),
            child: InkWell(
              borderRadius: BorderRadius.circular(12),
              onTap: count == 0 && !selected ? null : onTap,
              child: Padding(
                padding: const EdgeInsets.symmetric(vertical: 10),
                child: Column(
                  children: [
                    Text('$count',
                        style: TextStyle(
                          fontSize: 22,
                          fontWeight: FontWeight.w600,
                          color: count == 0 ? Palette.textMuted : (color ?? Palette.text),
                          fontFeatures: const [FontFeature.tabularFigures()],
                        )),
                    const SizedBox(height: 2),
                    Text(label, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12, color: Palette.textMuted)),
                  ],
                ),
              ),
            ),
          ),
        ),
      );
}

/// A setting of the downloads as a small grey button with its value.
class _SettingButton extends StatelessWidget {
  const _SettingButton({required this.icon, required this.text, required this.label, required this.onTap});

  final IconData icon;
  final String text;
  final String label;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) => Semantics(
        button: true,
        label: label,
        excludeSemantics: true,
        child: Material(
          color: Palette.surface2,
          shape: const StadiumBorder(),
          child: InkWell(
            customBorder: const StadiumBorder(),
            onTap: onTap,
            child: Padding(
              padding: const EdgeInsets.fromLTRB(12, 10, 14, 10),
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Icon(icon, size: 18, color: Palette.textMuted),
                  const SizedBox(width: 8),
                  Text(text, style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w500)),
                  const SizedBox(width: 4),
                  const Icon(Icons.expand_more, size: 18, color: Palette.textMuted),
                ],
              ),
            ),
          ),
        ),
      );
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
    final (label, color, icon) = switch (status) {
      'downloading' => ('Descargando', Palette.accentInk, Icons.downloading),
      'paused' => ('En pausa', Palette.textMuted, Icons.pause_circle_outline),
      'failed' => ('Falló', Palette.danger, Icons.error_outline),
      _ => ('En cola', Palette.textMuted, Icons.schedule),
    };
    final p = progress;
    final fraction = p?.fraction;
    final details = [
      label,
      if (fraction != null) '${(fraction * 100).floor()} %',
      if (p != null && p.total != null) '${formatBytes(p.done)} de ${formatBytes(p.total)}',
      if (p != null) formatSpeed(p.speed),
      if (p != null) formatEta(p.eta),
    ].where((part) => part.isNotEmpty).join(' · ');
    // The main action of each state, at hand; the others in the menu.
    final (String tip, IconData mainIcon, VoidCallback mainAction) = switch (status) {
      'paused' => ('Reanudar', Icons.play_arrow, onResume),
      'failed' => ('Reintentar', Icons.refresh, onRetry),
      _ => ('Pausar', Icons.pause, onPause),
    };
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 8, 4, 8),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(
            width: 120,
            child: ClipRRect(
              borderRadius: BorderRadius.circular(8),
              child: AspectRatio(
                aspectRatio: 16 / 9,
                child: Stack(
                  fit: StackFit.expand,
                  children: [
                    NetImage(api.image(video.thumbnail)),
                    if (status != 'downloading') Container(color: Colors.black.withValues(alpha: 0.35)),
                    if (status != 'downloading') Center(child: Icon(icon, color: Colors.white, size: 28)),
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
                Text(video.title, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w500, height: 1.3)),
                if (video.channelTitle != null)
                  Text(video.channelTitle!, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12, color: Palette.textMuted)),
                const SizedBox(height: 6),
                if (status == 'downloading')
                  ClipRRect(
                    borderRadius: BorderRadius.circular(99),
                    child: LinearProgressIndicator(value: fraction, minHeight: 4),
                  ),
                const SizedBox(height: 4),
                Text(details, maxLines: 2, style: TextStyle(fontSize: 12, color: status == 'downloading' ? Palette.text : color)),
              ],
            ),
          ),
          IconButton(tooltip: tip, onPressed: mainAction, icon: Icon(mainIcon)),
          PopupMenuButton<VoidCallback>(
            tooltip: 'Más',
            onSelected: (action) => action(),
            itemBuilder: (_) => [
              if (status == 'failed') PopupMenuItem(value: onDiscard, child: const Text('Quitar de las descargas')),
              if (status != 'failed') PopupMenuItem(value: onCancel, child: const Text('Cancelar y borrar lo descargado')),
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
