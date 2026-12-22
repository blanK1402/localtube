import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../api/api.dart';
import '../api/models.dart';
import '../state/session.dart';
import '../theme.dart';
import '../widgets/channel_picker.dart';
import '../widgets/common.dart';

const _qualities = [144, 240, 360, 480, 720, 1080];
const _intervals = [15, 30, 60, 120, 360, 720];

String _clock(DateTime time) {
  final now = DateTime.now();
  final hm = '${time.hour.toString().padLeft(2, '0')}:${time.minute.toString().padLeft(2, '0')}';
  final sameDay = time.year == now.year && time.month == now.month && time.day == now.day;
  return sameDay ? hm : '${time.day}/${time.month} $hm';
}

String _every(int minutes) => minutes < 60 ? 'Cada $minutes min' : 'Cada ${minutes ~/ 60} h';

/// The download lists, and what the server downloads by itself: a list marked "automática" makes
/// the server look every so often for new uploads of its channels and queue them.
class AutoDownloadsTab extends StatefulWidget {
  const AutoDownloadsTab({super.key});

  @override
  State<AutoDownloadsTab> createState() => _AutoDownloadsTabState();
}

class _AutoDownloadsTabState extends State<AutoDownloadsTab> with AutomaticKeepAliveClientMixin {
  AutoStatus? _status;
  List<DownloadList>? _lists;
  List<Channel> _channels = [];
  int _defaultQuality = 360;
  String? _error;
  bool _checking = false;

  Api get _api => context.read<Session>().api;

  @override
  bool get wantKeepAlive => true;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final results = await Future.wait([
        _api.get('/download-lists/auto'),
        _api.get('/download-lists'),
        loadChannels(context),
        _api.get('/download-options'),
      ]);
      if (!mounted) return;
      setState(() {
        _status = AutoStatus.fromJson(results[0] as Map<String, dynamic>);
        _lists = (results[1] as List).map((item) => DownloadList.fromJson(item as Map<String, dynamic>)).toList();
        _channels = results[2] as List<Channel>;
        _defaultQuality = DownloadOptions.fromJson(results[3] as Map<String, dynamic>).defaultQuality;
        _error = null;
      });
    } catch (error) {
      if (mounted) setState(() => _error = '$error');
    }
  }

  Future<void> _checkNow() async {
    setState(() => _checking = true);
    await runAction(context, () async {
      final run = AutoRun.fromJson(await _api.post('/download-lists/auto/check') as Map<String, dynamic>);
      if (!mounted) return;
      final text = run.queued > 0
          ? '${run.queued} videos nuevos en la cola'
          : run.errors == run.channels && run.channels > 0
              ? 'No se pudo leer ningún canal (¿sin internet?)'
              : 'No hay videos nuevos';
      showMessage(context, text, error: run.errors == run.channels && run.channels > 0);
    });
    if (mounted) setState(() => _checking = false);
    await _load();
  }

  Future<void> _setInterval() async {
    final current = _status?.interval ?? 30;
    final picked = await showModalBottomSheet<int>(
      context: context,
      builder: (context) => SafeArea(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const ListTile(title: Text('Buscar videos nuevos', style: TextStyle(fontWeight: FontWeight.w600))),
            for (final minutes in _intervals)
              ListTile(
                title: Text(_every(minutes)),
                trailing: minutes == current ? const Icon(Icons.check, color: Palette.accent) : null,
                onTap: () => Navigator.pop(context, minutes),
              ),
          ],
        ),
      ),
    );
    if (picked == null || !mounted) return;
    await runAction(context, () => _api.put('/download-lists/auto/settings', {'interval_minutes': picked}));
    await _load();
  }

  Future<void> _toggle(DownloadList list, bool enabled) async {
    if (enabled && list.channelIds.isEmpty) {
      showMessage(context, 'La lista no tiene canales', error: true);
      return;
    }
    await runAction(
      context,
      () => _api.put('/download-lists/${list.id}/auto', {'enabled': enabled, 'kind': list.autoKind, 'quality': list.autoQuality}),
      done: enabled ? 'Se descargará lo nuevo de ${list.name}' : 'Automática desactivada',
    );
    await _load();
  }

  Future<void> _newList() async {
    final name = await _askName(context, title: 'Nueva lista');
    if (name == null || !mounted) return;
    var created = false;
    await runAction(context, () async {
      final data = await _api.post('/download-lists', {'name': name}) as Map<String, dynamic>;
      created = true;
      await _load();
      final list = DownloadList.fromJson(data);
      if (mounted) await _openList(list);
    });
    if (!created) await _load();
  }

  Future<void> _openList(DownloadList list) async {
    final changed = await Navigator.of(context).push<bool>(
      MaterialPageRoute(builder: (_) => _ListPage(list: list, channels: _channels, defaultQuality: _defaultQuality)),
    );
    if (changed == true) await _load();
  }

  @override
  Widget build(BuildContext context) {
    super.build(context);
    final lists = _lists;
    final status = _status;
    if (lists == null || status == null) {
      return _error == null
          ? const Center(child: CircularProgressIndicator())
          : CenteredMessage(_error!, icon: Icons.cloud_off_outlined, action: FilledButton(onPressed: _load, child: const Text('Reintentar')));
    }
    final last = status.lastRun;
    return RefreshIndicator(
      onRefresh: _load,
      child: ListView(
        padding: const EdgeInsets.only(bottom: 96),
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 16, 16, 0),
            child: Panel(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Icon(status.lists > 0 ? Icons.autorenew : Icons.pause_circle_outline,
                          color: status.lists > 0 ? Palette.accent : Palette.textMuted),
                      const SizedBox(width: 10),
                      Expanded(
                        child: Text(
                          status.lists > 0
                              ? 'Vigilando ${status.channels} canales de ${status.lists} ${status.lists == 1 ? 'lista' : 'listas'}'
                              : 'Ninguna lista es automática',
                          style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w600),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  Text(
                    [
                      if (last != null)
                        'Última búsqueda ${_clock(last.finishedAt)}: ${last.queued} nuevos${last.errors > 0 ? ', ${last.errors} con error' : ''}',
                      if (status.lists > 0 && status.nextRun != null) 'Próxima ${_clock(status.nextRun!)}',
                    ].join('\n'),
                    style: const TextStyle(color: Palette.textMuted, fontSize: 13),
                  ),
                  const SizedBox(height: 12),
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: [
                      FilledButton.icon(
                        onPressed: _checking || status.running || status.lists == 0 ? null : _checkNow,
                        icon: _checking || status.running
                            ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2))
                            : const Icon(Icons.travel_explore),
                        label: const Text('Buscar ahora'),
                      ),
                      OutlinedButton.icon(onPressed: _setInterval, icon: const Icon(Icons.schedule), label: Text(_every(status.interval))),
                    ],
                  ),
                  if (last != null && last.details.isNotEmpty) ...[
                    const SizedBox(height: 8),
                    for (final item in last.details)
                      Padding(
                        padding: const EdgeInsets.only(top: 4),
                        child: Text(
                          item.error != null ? '${item.name}: no se pudo leer' : '${item.name}: ${item.queued} nuevos',
                          style: TextStyle(fontSize: 12, color: item.error != null ? Palette.danger : Palette.text),
                        ),
                      ),
                  ],
                ],
              ),
            ),
          ),
          SectionTitle('Listas', trailing: TextButton.icon(onPressed: _newList, icon: const Icon(Icons.add), label: const Text('Nueva'))),
          if (lists.isEmpty)
            const CenteredMessage('Crea una lista con los canales que quieres tener siempre al día.', icon: Icons.playlist_add),
          for (final list in lists)
            ListTile(
              onTap: () => _openList(list),
              leading: Icon(list.auto ? Icons.autorenew : Icons.playlist_play, color: list.auto ? Palette.accent : Palette.textMuted),
              title: Text(list.name),
              subtitle: Text(
                [
                  '${list.channelIds.length} canales',
                  if (list.auto) autoKinds[list.autoKind] ?? list.autoKind,
                  if (list.auto) '${list.autoQuality ?? _defaultQuality}p',
                ].join(' · '),
                style: const TextStyle(color: Palette.textMuted, fontSize: 12),
              ),
              trailing: Switch(value: list.auto, onChanged: (value) => _toggle(list, value)),
            ),
          const Padding(
            padding: EdgeInsets.fromLTRB(16, 12, 16, 0),
            child: Text(
              'Una lista automática descarga solo lo que sus canales suban desde que la activas, nunca lo anterior. '
              'Si no hay internet, el servidor lo vuelve a intentar en la próxima búsqueda.',
              style: TextStyle(color: Palette.textMuted, fontSize: 12),
            ),
          ),
        ],
      ),
    );
  }
}

Future<String?> _askName(BuildContext context, {required String title, String value = ''}) {
  final controller = TextEditingController(text: value);
  return showDialog<String>(
    context: context,
    builder: (context) => AlertDialog(
      title: Text(title),
      content: TextField(controller: controller, autofocus: true, maxLength: 64, decoration: const InputDecoration(hintText: 'Nombre')),
      actions: [
        TextButton(onPressed: () => Navigator.pop(context), child: const Text('Cancelar')),
        FilledButton(
          onPressed: () {
            final name = controller.text.trim();
            if (name.isNotEmpty) Navigator.pop(context, name);
          },
          child: const Text('Guardar'),
        ),
      ],
    ),
  );
}

/// One list: its channels, its auto download, renaming and deleting it. Pops `true` when something changed.
class _ListPage extends StatefulWidget {
  const _ListPage({required this.list, required this.channels, required this.defaultQuality});

  final DownloadList list;
  final List<Channel> channels;
  final int defaultQuality;

  @override
  State<_ListPage> createState() => _ListPageState();
}

class _ListPageState extends State<_ListPage> {
  late DownloadList _list = widget.list;
  bool _changed = false;

  Api get _api => context.read<Session>().api;

  Future<void> _apply(Future<dynamic> Function() call, {String? done}) async {
    await runAction(context, () async {
      final data = await call();
      if (data is Map<String, dynamic> && mounted) {
        setState(() {
          _list = DownloadList.fromJson(data);
          _changed = true;
        });
      }
    }, done: done);
  }

  Future<void> _setAuto({bool? enabled, String? kind, int? quality, bool clearQuality = false}) {
    final on = enabled ?? _list.auto;
    if (on && _list.channelIds.isEmpty) {
      showMessage(context, 'La lista no tiene canales', error: true);
      return Future.value();
    }
    return _apply(() => _api.put('/download-lists/${_list.id}/auto', {
          'enabled': on,
          'kind': kind ?? _list.autoKind,
          'quality': clearQuality ? null : (quality ?? _list.autoQuality),
        }));
  }

  Future<void> _editChannels() async {
    final picked = await pickChannels(context, channels: widget.channels, selected: {..._list.channelIds}, title: _list.name);
    if (picked == null || !mounted) return;
    await _apply(() => _api.put('/download-lists/${_list.id}/channels', {'channel_ids': picked.toList()}), done: 'Canales guardados');
  }

  Future<void> _rename() async {
    final name = await _askName(context, title: 'Renombrar lista', value: _list.name);
    if (name == null || !mounted) return;
    await _apply(() => _api.patch('/download-lists/${_list.id}', {'name': name}));
  }

  Future<void> _delete() async {
    if (!await confirm(context, 'Borrar la lista', body: 'Los canales y sus videos se quedan.', action: 'Borrar', danger: true)) return;
    if (!mounted) return;
    final ok = await runAction(context, () => _api.delete('/download-lists/${_list.id}'));
    if (ok && mounted) Navigator.pop(context, true);
  }

  @override
  Widget build(BuildContext context) {
    final byId = {for (final channel in widget.channels) channel.id: channel};
    final channels = [for (final id in _list.channelIds) ?byId[id]];
    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) Navigator.pop(context, _changed);
      },
      child: Scaffold(
        appBar: AppBar(
          title: Text(_list.name),
          actions: [
            IconButton(onPressed: _rename, icon: const Icon(Icons.edit_outlined), tooltip: 'Renombrar'),
            IconButton(onPressed: _delete, icon: const Icon(Icons.delete_outline), tooltip: 'Borrar'),
          ],
        ),
        body: ListView(
          padding: const EdgeInsets.only(bottom: 32),
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 8, 16, 0),
              child: Panel(
                padding: const EdgeInsets.symmetric(vertical: 4),
                child: Column(
                  children: [
                    SwitchListTile(
                      title: const Text('Descarga automática'),
                      subtitle: Text(
                        _list.auto && _list.autoSince != null
                            ? 'Lo subido desde el ${_list.autoSince!.day}/${_list.autoSince!.month} ${_clock(_list.autoSince!).split(' ').last}'
                            : 'El servidor descarga lo nuevo de estos canales',
                        style: const TextStyle(fontSize: 12),
                      ),
                      value: _list.auto,
                      onChanged: (value) => _setAuto(enabled: value),
                    ),
                    Padding(
                      padding: const EdgeInsets.fromLTRB(16, 4, 16, 8),
                      child: SizedBox(
                        width: double.infinity,
                        child: SegmentedButton<String>(
                          showSelectedIcon: false,
                          segments: [for (final entry in autoKinds.entries) ButtonSegment(value: entry.key, label: Text(entry.value))],
                          selected: {_list.autoKind},
                          onSelectionChanged: (value) => _setAuto(kind: value.first),
                        ),
                      ),
                    ),
                    ListTile(
                      title: const Text('Calidad'),
                      trailing: DropdownButton<int?>(
                        value: _list.autoQuality,
                        underline: const SizedBox(),
                        items: [
                          DropdownMenuItem(value: null, child: Text('Por defecto (${widget.defaultQuality}p)')),
                          for (final q in _qualities) DropdownMenuItem(value: q, child: Text('${q}p')),
                        ],
                        onChanged: (value) => value == null ? _setAuto(clearQuality: true) : _setAuto(quality: value),
                      ),
                    ),
                  ],
                ),
              ),
            ),
            SectionTitle(
              'Canales (${channels.length})',
              trailing: TextButton.icon(onPressed: _editChannels, icon: const Icon(Icons.checklist), label: const Text('Editar')),
            ),
            if (channels.isEmpty) const CenteredMessage('Sin canales todavía.', icon: Icons.subscriptions_outlined),
            for (final channel in channels)
              ListTile(
                leading: ChannelAvatar(channel),
                title: Text(channel.name, maxLines: 1, overflow: TextOverflow.ellipsis),
                subtitle: Text('${channel.videoCount} videos', style: const TextStyle(color: Palette.textMuted, fontSize: 12)),
              ),
          ],
        ),
      ),
    );
  }
}
