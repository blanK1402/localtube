import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../api/models.dart';
import '../state/session.dart';
import '../theme.dart';
import '../widgets/channel_picker.dart';
import '../widgets/common.dart';

const _qualities = [144, 240, 360, 480, 720, 1080];
const _ages = {0: 'Cualquier fecha', 7: 'Última semana', 30: 'Último mes', 90: 'Últimos 3 meses'};

/// Downloads the latest uploads of several channels at once, picked by hand or from a list.
class ChannelDownloadsTab extends StatefulWidget {
  const ChannelDownloadsTab({super.key});

  @override
  State<ChannelDownloadsTab> createState() => _ChannelDownloadsTabState();
}

class _ChannelDownloadsTabState extends State<ChannelDownloadsTab> with AutomaticKeepAliveClientMixin {
  List<Channel>? _channels;
  List<DownloadList> _lists = [];
  String? _error;
  Set<int> _selected = {};
  int? _listId;
  int _limit = 3;
  String _kind = 'video';
  int? _quality;
  int _maxAge = 0;
  bool _audioOnly = false;
  bool _busy = false;
  List<({String name, int queued, String? error})>? _result;

  @override
  bool get wantKeepAlive => true;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    final api = context.read<Session>().api;
    try {
      final results = await Future.wait([loadChannels(context), api.get('/download-lists'), api.get('/download-options')]);
      if (!mounted) return;
      setState(() {
        _channels = results[0] as List<Channel>;
        _lists = (results[1] as List).map((item) => DownloadList.fromJson(item as Map<String, dynamic>)).toList();
        _quality ??= DownloadOptions.fromJson(results[2] as Map<String, dynamic>).defaultQuality;
        _error = null;
      });
    } catch (error) {
      if (mounted) setState(() => _error = '$error');
    }
  }

  void _pickList(DownloadList list) {
    setState(() {
      if (_listId == list.id) {
        _listId = null;
        _selected = {};
      } else {
        _listId = list.id;
        _selected = {...list.channelIds};
      }
    });
  }

  Future<void> _pickChannels() async {
    final picked = await pickChannels(context, channels: _channels ?? const [], selected: _selected);
    if (picked != null) {
      setState(() {
        _selected = picked;
        _listId = null;
      });
    }
  }

  Future<void> _start() async {
    final api = context.read<Session>().api;
    setState(() {
      _busy = true;
      _result = null;
    });
    await runAction(context, () async {
      final data = await api.post('/downloads/latest', {
        'channels': _selected.toList(),
        'limit': _limit,
        'kind': _kind,
        'quality': _quality,
        'audio_only': _audioOnly,
        if (_maxAge > 0) 'max_age_days': _maxAge,
      }) as Map<String, dynamic>;
      final channels = (data['channels'] as List? ?? const []).cast<Map<String, dynamic>>();
      _result = [
        for (final item in channels)
          (name: item['name'] as String? ?? '', queued: (item['queued'] as num?)?.toInt() ?? 0, error: item['error'] as String?),
      ];
      if (mounted) showMessage(context, '${data['queued']} videos en la cola');
    });
    if (mounted) setState(() => _busy = false);
  }

  @override
  Widget build(BuildContext context) {
    super.build(context);
    final channels = _channels;
    if (channels == null) {
      return _error == null
          ? const Center(child: CircularProgressIndicator())
          : CenteredMessage(_error!, icon: Icons.cloud_off_outlined, action: FilledButton(onPressed: _load, child: const Text('Reintentar')));
    }
    final byId = {for (final channel in channels) channel.id: channel};
    final chosen = [for (final id in _selected) ?byId[id]];
    return Scaffold(
      backgroundColor: Colors.transparent,
      // The button stays at hand at the bottom, whatever the scroll.
      bottomNavigationBar: SafeArea(
        top: false,
        child: Container(
          padding: const EdgeInsets.fromLTRB(16, 10, 16, 10),
          decoration: const BoxDecoration(color: Palette.bg, border: Border(top: BorderSide(color: Palette.surface2))),
          child: SizedBox(
            height: 48,
            child: FilledButton.icon(
              onPressed: _selected.isEmpty || _busy ? null : _start,
              icon: _busy
                  ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2))
                  : const Icon(Icons.download),
              label: Text(_busy
                  ? 'Buscando videos…'
                  : _selected.isEmpty
                      ? 'Elige canales para descargar'
                      : 'Descargar de ${_selected.length} ${_selected.length == 1 ? 'canal' : 'canales'}'),
            ),
          ),
        ),
      ),
      body: RefreshIndicator(
      onRefresh: _load,
      child: ListView(
        padding: const EdgeInsets.only(bottom: 24),
        children: [
          if (_lists.isNotEmpty) ...[
            const SectionTitle('Desde una lista'),
            SizedBox(
              height: 40,
              child: ListView(
                scrollDirection: Axis.horizontal,
                padding: const EdgeInsets.symmetric(horizontal: 16),
                children: [
                  for (final list in _lists)
                    Padding(
                      padding: const EdgeInsets.only(right: 8, top: 3, bottom: 3),
                      child: FilterPill(
                        label: '${list.name} · ${list.channelIds.length}',
                        selected: _listId == list.id,
                        onTap: () => _pickList(list),
                      ),
                    ),
                ],
              ),
            ),
          ],
          SectionTitle(
            'Canales (${_selected.length})',
            trailing: TextButton.icon(onPressed: _pickChannels, icon: const Icon(Icons.checklist), label: const Text('Elegir')),
          ),
          if (chosen.isEmpty)
            const Padding(
              padding: EdgeInsets.symmetric(horizontal: 16),
              child: Text('Elige una lista o los canales a mano.', style: TextStyle(color: Palette.textMuted)),
            )
          else
            SizedBox(
              height: 76,
              child: ListView(
                scrollDirection: Axis.horizontal,
                padding: const EdgeInsets.symmetric(horizontal: 12),
                children: [
                  for (final channel in chosen)
                    Tooltip(
                      message: 'Quitar ${channel.name}',
                      child: InkWell(
                        borderRadius: BorderRadius.circular(12),
                        onTap: () => setState(() {
                          _selected = {..._selected}..remove(channel.id);
                          _listId = null;
                        }),
                        child: SizedBox(
                          width: 72,
                          child: Column(
                            children: [
                              Stack(
                                clipBehavior: Clip.none,
                                children: [
                                  ChannelAvatar(channel, size: 44),
                                  Positioned(
                                    right: -4,
                                    top: -4,
                                    child: Container(
                                      decoration: const BoxDecoration(color: Palette.surface3, shape: BoxShape.circle),
                                      padding: const EdgeInsets.all(2),
                                      child: const Icon(Icons.close, size: 12, color: Palette.text),
                                    ),
                                  ),
                                ],
                              ),
                              const SizedBox(height: 4),
                              Text(channel.name, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 11)),
                            ],
                          ),
                        ),
                      ),
                    ),
                ],
              ),
            ),
          const SectionTitle('Qué descargar'),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16),
            child: Panel(
              padding: const EdgeInsets.symmetric(vertical: 8),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  _Row(
                    label: 'Tipo',
                    child: SegmentedButton<String>(
                      showSelectedIcon: false,
                      segments: [for (final entry in autoKinds.entries) ButtonSegment(value: entry.key, label: Text(entry.value))],
                      selected: {_kind},
                      onSelectionChanged: (value) => setState(() => _kind = value.first),
                    ),
                  ),
                  ListTile(
                    title: const Text('Por canal'),
                    subtitle: const Text('Los últimos que no estén ya descargados', style: TextStyle(fontSize: 12)),
                    trailing: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        IconButton(onPressed: _limit > 1 ? () => setState(() => _limit--) : null, icon: const Icon(Icons.remove)),
                        Text('$_limit', style: const TextStyle(fontSize: 16)),
                        IconButton(onPressed: _limit < 50 ? () => setState(() => _limit++) : null, icon: const Icon(Icons.add)),
                      ],
                    ),
                  ),
                  ListTile(
                    title: const Text('Publicados'),
                    trailing: DropdownButton<int>(
                      value: _maxAge,
                      underline: const SizedBox(),
                      items: [for (final entry in _ages.entries) DropdownMenuItem(value: entry.key, child: Text(entry.value))],
                      onChanged: (value) => setState(() => _maxAge = value ?? 0),
                    ),
                  ),
                  ListTile(
                    title: const Text('Calidad'),
                    trailing: DropdownButton<int>(
                      value: _quality,
                      underline: const SizedBox(),
                      items: [for (final q in _qualities) DropdownMenuItem(value: q, child: Text('${q}p'))],
                      onChanged: _audioOnly ? null : (value) => setState(() => _quality = value),
                    ),
                  ),
                  SwitchListTile(
                    title: const Text('Solo audio'),
                    value: _audioOnly,
                    onChanged: (value) => setState(() => _audioOnly = value),
                  ),
                ],
              ),
            ),
          ),
          if (_result != null) ...[
            const SectionTitle('Resultado'),
            for (final item in _result!)
              ListTile(
                dense: true,
                title: Text(item.name),
                trailing: item.error != null
                    ? const StatusChip('Error', color: Palette.danger)
                    : StatusChip('${item.queued} en cola', color: item.queued > 0 ? Palette.accent : Palette.textMuted),
                subtitle: item.error == null ? null : Text(item.error!, maxLines: 2, style: const TextStyle(fontSize: 11)),
              ),
          ],
        ],
      ),
      ),
    );
  }
}

class _Row extends StatelessWidget {
  const _Row({required this.label, required this.child});

  final String label;
  final Widget child;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.fromLTRB(16, 8, 16, 8),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(label, style: const TextStyle(fontSize: 16)),
            const SizedBox(height: 8),
            SizedBox(width: double.infinity, child: child),
          ],
        ),
      );
}
