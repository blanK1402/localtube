import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../screens/player_screen.dart';
import '../state/device_library.dart';
import '../state/session.dart';
import '../theme.dart';
import 'common.dart';

/// Saves a video or an episode on the phone, or shows how far that is. Only for the accounts that
/// manage the downloads; for the others it is not shown.
class KeepButton extends StatelessWidget {
  const KeepButton({super.key, required this.request, this.thumbnail, this.extension = 'mp4'});

  final PlayRequest request;
  final String? thumbnail;

  /// Of the file on the server: the video's own.
  final String extension;

  @override
  Widget build(BuildContext context) {
    final session = context.read<Session>();
    if (!(session.user?.isAdmin ?? false)) return const SizedBox.shrink();
    final device = context.watch<DeviceLibrary>();
    final item = device.find(request.key);
    if (item == null || item.status == 'failed') {
      return IconButton(
        tooltip: item == null ? 'Guardar en el móvil' : 'Falló: volver a intentar',
        icon: Icon(item == null ? Icons.download_for_offline_outlined : Icons.error_outline,
            color: item == null ? null : Palette.danger),
        onPressed: () => keepOnPhone(context, request, thumbnail: thumbnail, extension: extension),
      );
    }
    if (item.done) {
      return const Tooltip(
        message: 'En el móvil',
        child: Padding(padding: EdgeInsets.all(12), child: Icon(Icons.offline_pin, color: Palette.success)),
      );
    }
    return Tooltip(
      message: 'Guardando en el móvil',
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: SizedBox(
          width: 22,
          height: 22,
          child: CircularProgressIndicator(strokeWidth: 2.5, value: item.progress > 0 ? item.progress : null),
        ),
      ),
    );
  }
}

Future<void> keepOnPhone(BuildContext context, PlayRequest request, {String? thumbnail, String extension = 'mp4'}) async {
  final session = context.read<Session>();
  final device = context.read<DeviceLibrary>();
  await device.add(
    key: request.key,
    kind: request.kind,
    url: session.api.url(request.filePath),
    title: request.title,
    subtitle: request.subtitle,
    thumbnail: thumbnail,
    extension: extension,
  );
  if (context.mounted) showMessage(context, 'Guardando en el móvil: ${request.title}');
}
