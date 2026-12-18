import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../state/device_library.dart';
import '../theme.dart';
import '../widgets/common.dart';
import 'player_screen.dart';

/// What the phone keeps: to watch without the server. Downloads go on in the background.
class DeviceScreen extends StatelessWidget {
  const DeviceScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final device = context.watch<DeviceLibrary>();
    final items = device.items;
    final used = items.where((item) => item.done).fold<int>(0, (sum, item) => sum + (item.size ?? 0));
    return Scaffold(
      appBar: AppBar(
        title: const Text('En el móvil'),
        bottom: PreferredSize(
          preferredSize: const Size.fromHeight(24),
          child: Padding(
            padding: const EdgeInsets.fromLTRB(16, 0, 16, 8),
            child: Align(
              alignment: Alignment.centerLeft,
              child: Text('${items.where((item) => item.done).length} guardados · ${formatBytes(used)}',
                  style: const TextStyle(color: Palette.textMuted)),
            ),
          ),
        ),
      ),
      body: items.isEmpty
          ? const CenteredMessage(
              'Aún no hay nada en el móvil. Toca el botón de descarga de un video o de un episodio para verlo sin conexión.',
              icon: Icons.download_for_offline_outlined,
            )
          : ListView.builder(
              padding: const EdgeInsets.symmetric(vertical: 8),
              itemCount: items.length,
              itemBuilder: (context, index) => _DeviceRow(item: items[index]),
            ),
    );
  }
}

class _DeviceRow extends StatelessWidget {
  const _DeviceRow({required this.item});

  final DeviceItem item;

  @override
  Widget build(BuildContext context) {
    final device = context.read<DeviceLibrary>();
    final (label, color) = switch (item.status) {
      'done' => (formatBytes(item.size), Palette.textMuted),
      'running' => ('${(item.progress * 100).toStringAsFixed(0)} %${item.size != null ? ' de ${formatBytes(item.size)}' : ''}', Palette.accent),
      'paused' => ('En pausa · ${(item.progress * 100).toStringAsFixed(0)} %', Palette.textMuted),
      'failed' => ('Falló', Palette.danger),
      _ => ('En cola', Palette.textMuted),
    };
    final id = int.tryParse(item.key.split(':').last) ?? 0;
    return ListTile(
      onTap: item.done
          ? () => openPlayer(context, PlayRequest(kind: item.kind, id: id, title: item.title, subtitle: item.subtitle))
          : null,
      leading: SizedBox(
        width: 96,
        child: ClipRRect(
          borderRadius: BorderRadius.circular(8),
          child: AspectRatio(
            aspectRatio: 16 / 9,
            child: NetImage(item.thumbnail, icon: item.kind == 'local' ? Icons.movie_outlined : Icons.smart_display_outlined),
          ),
        ),
      ),
      title: Text(item.title, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 14)),
      subtitle: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          if (item.subtitle != null) Text(item.subtitle!, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12)),
          Text(label, style: TextStyle(fontSize: 12, color: color)),
          if (item.status == 'running' || item.status == 'paused')
            Padding(padding: const EdgeInsets.only(top: 4), child: LinearProgressIndicator(value: item.progress > 0 ? item.progress : null)),
        ],
      ),
      trailing: PopupMenuButton<String>(
        onSelected: (action) async {
          switch (action) {
            case 'pause':
              await device.pause(item);
            case 'resume':
              await device.resume(item);
            case 'remove':
              if (context.mounted &&
                  await confirm(context, item.done ? 'Borrar del móvil' : 'Cancelar la descarga',
                      body: item.title, action: item.done ? 'Borrar' : 'Cancelar descarga', danger: true)) {
                await device.remove(item);
              }
          }
        },
        itemBuilder: (_) => [
          if (item.status == 'running' || item.status == 'queued') const PopupMenuItem(value: 'pause', child: Text('Pausar')),
          if (item.status == 'paused' || item.status == 'failed') const PopupMenuItem(value: 'resume', child: Text('Reanudar')),
          PopupMenuItem(value: 'remove', child: Text(item.done ? 'Borrar del móvil' : 'Cancelar')),
        ],
      ),
    );
  }
}
