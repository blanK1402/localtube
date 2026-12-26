import 'dart:async';

import 'package:flutter/material.dart';

import '../api/api.dart';
import '../theme.dart';

String formatBytes(num? bytes) {
  if (bytes == null || bytes <= 0) return '—';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  var value = bytes.toDouble();
  var unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  return '${value.toStringAsFixed(value >= 100 || unit == 0 ? 0 : 1)} ${units[unit]}';
}

String formatSpeed(num? bytesPerSecond) => bytesPerSecond == null ? '' : '${formatBytes(bytesPerSecond)}/s';

String formatDuration(int? seconds) {
  if (seconds == null || seconds <= 0) return '';
  final h = seconds ~/ 3600;
  final m = (seconds % 3600) ~/ 60;
  final s = seconds % 60;
  final mm = h > 0 ? m.toString().padLeft(2, '0') : '$m';
  return h > 0 ? '$h:$mm:${s.toString().padLeft(2, '0')}' : '$mm:${s.toString().padLeft(2, '0')}';
}

String formatEta(int? seconds) {
  if (seconds == null || seconds <= 0) return '';
  if (seconds < 60) return '${seconds}s';
  if (seconds < 3600) return '${seconds ~/ 60} min';
  return '${seconds ~/ 3600} h ${(seconds % 3600) ~/ 60} min';
}

void showMessage(BuildContext context, String text, {bool error = false}) {
  ScaffoldMessenger.of(context)
    ..hideCurrentSnackBar()
    ..showSnackBar(SnackBar(
      content: Text(text),
      backgroundColor: error ? Palette.danger : null,
    ));
}

/// Runs an action of the API and says what went wrong, if anything. Returns whether it worked.
Future<bool> runAction(BuildContext context, Future<void> Function() action, {String? done}) async {
  try {
    await action();
    if (done != null && context.mounted) showMessage(context, done);
    return true;
  } on ApiException catch (error) {
    if (context.mounted) showMessage(context, error.message, error: true);
  } catch (error) {
    if (context.mounted) showMessage(context, '$error', error: true);
  }
  return false;
}

/// A picture of the network, with a plain surface while it loads or when it fails.
class NetImage extends StatelessWidget {
  const NetImage(this.url, {super.key, this.fit = BoxFit.cover, this.icon = Icons.image_outlined});

  final String? url;
  final BoxFit fit;
  final IconData icon;

  @override
  Widget build(BuildContext context) {
    final placeholder = Container(
      color: Palette.surface2,
      alignment: Alignment.center,
      child: Icon(icon, color: Palette.textMuted),
    );
    if (url == null) return placeholder;
    return Image.network(
      url!,
      fit: fit,
      errorBuilder: (_, _, _) => placeholder,
      loadingBuilder: (_, child, progress) => progress == null ? child : placeholder,
    );
  }
}

class CenteredMessage extends StatelessWidget {
  const CenteredMessage(this.text, {super.key, this.icon, this.action});

  final String text;
  final IconData? icon;
  final Widget? action;

  @override
  Widget build(BuildContext context) => Center(
        child: Padding(
          padding: const EdgeInsets.all(32),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              if (icon != null) Icon(icon, size: 48, color: Palette.textMuted),
              if (icon != null) const SizedBox(height: 12),
              Text(text, textAlign: TextAlign.center, style: const TextStyle(color: Palette.textMuted)),
              if (action != null) ...[const SizedBox(height: 16), action!],
            ],
          ),
        ),
      );
}

/// Loads something from the API and shows it, a spinner, or the error with a retry button.
/// Pull to refresh reloads it; `poll` reloads it on its own every so often.
class Loader<T> extends StatefulWidget {
  const Loader({super.key, required this.load, required this.builder, this.poll});

  final Future<T> Function() load;
  final Widget Function(BuildContext context, T data, Future<void> Function() reload) builder;
  final Duration? poll;

  @override
  State<Loader<T>> createState() => LoaderState<T>();
}

class LoaderState<T> extends State<Loader<T>> {
  T? _data;
  Object? _error;
  bool _loading = true;
  Timer? _timer;

  @override
  void initState() {
    super.initState();
    reload();
    if (widget.poll != null) {
      _timer = Timer.periodic(widget.poll!, (_) => reload(quiet: true));
    }
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  Future<void> reload({bool quiet = false}) async {
    if (!quiet && mounted) setState(() => _loading = true);
    try {
      final data = await widget.load();
      if (!mounted) return;
      setState(() {
        _data = data;
        _error = null;
        _loading = false;
      });
    } catch (error) {
      if (!mounted) return;
      setState(() {
        // A quiet reload that fails keeps what was shown.
        if (!quiet || _data == null) _error = error;
        _loading = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_data == null && _loading) return const Center(child: CircularProgressIndicator());
    if (_data == null || (_error != null && !_loading && _data == null)) {
      return CenteredMessage(
        _error is ApiException ? (_error as ApiException).message : 'No se pudo cargar',
        icon: Icons.cloud_off_outlined,
        action: FilledButton(onPressed: reload, child: const Text('Reintentar')),
      );
    }
    return RefreshIndicator(onRefresh: reload, child: widget.builder(context, _data as T, reload));
  }
}

/// A rounded box around a group of rows, as the web app's panels.
class Panel extends StatelessWidget {
  const Panel({super.key, required this.child, this.padding = const EdgeInsets.all(16)});

  final Widget child;
  final EdgeInsets padding;

  @override
  Widget build(BuildContext context) => Container(
        decoration: BoxDecoration(color: Palette.surface, borderRadius: BorderRadius.circular(16)),
        padding: padding,
        child: child,
      );
}

class SectionTitle extends StatelessWidget {
  const SectionTitle(this.text, {super.key, this.trailing});

  final String text;
  final Widget? trailing;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.fromLTRB(16, 20, 16, 8),
        child: Row(
          children: [
            Expanded(child: Text(text, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w600))),
            ?trailing,
          ],
        ),
      );
}

/// A small coloured label: a status of a download.
class StatusChip extends StatelessWidget {
  const StatusChip(this.label, {super.key, this.color = Palette.textMuted});

  final String label;
  final Color color;

  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
        decoration: BoxDecoration(color: color.withValues(alpha: 0.16), borderRadius: BorderRadius.circular(99)),
        child: Text(label, style: TextStyle(fontSize: 12, color: color, fontWeight: FontWeight.w600)),
      );
}

/// Asks a number between `min` and `max`; null when cancelled.
Future<int?> askNumber(BuildContext context, {required String title, required int value, required int min, required int max, String? help}) {
  final controller = TextEditingController(text: '$value');
  return showDialog<int>(
    context: context,
    builder: (context) => AlertDialog(
      title: Text(title),
      content: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          TextField(controller: controller, keyboardType: TextInputType.number, autofocus: true),
          if (help != null) ...[const SizedBox(height: 8), Text(help, style: const TextStyle(color: Palette.textMuted, fontSize: 13))],
        ],
      ),
      actions: [
        TextButton(onPressed: () => Navigator.pop(context), child: const Text('Cancelar')),
        FilledButton(
          onPressed: () {
            final number = int.tryParse(controller.text.trim());
            if (number == null || number < min || number > max) return;
            Navigator.pop(context, number);
          },
          child: const Text('Guardar'),
        ),
      ],
    ),
  );
}

Future<bool> confirm(BuildContext context, String title, {String? body, String action = 'Aceptar', bool danger = false}) async {
  final answer = await showDialog<bool>(
    context: context,
    builder: (context) => AlertDialog(
      title: Text(title),
      content: body == null ? null : Text(body),
      actions: [
        TextButton(onPressed: () => Navigator.pop(context, false), child: const Text('Cancelar')),
        FilledButton(
          style: danger ? FilledButton.styleFrom(backgroundColor: Palette.danger, foregroundColor: const Color(0xFF1A0505)) : null,
          onPressed: () => Navigator.pop(context, true),
          child: Text(action),
        ),
      ],
    ),
  );
  return answer ?? false;
}

/// A filter chip as YouTube's: grey when off, the light text colour when on.
class FilterPill extends StatelessWidget {
  const FilterPill({super.key, required this.label, required this.selected, required this.onTap});

  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => Semantics(
        button: true,
        selected: selected,
        child: Material(
          color: selected ? Palette.text : Palette.surface2,
          shape: const StadiumBorder(),
          child: InkWell(
            customBorder: const StadiumBorder(),
            onTap: onTap,
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 14),
              child: Center(
                widthFactor: 1,
                child: Text(
                  label,
                  style: TextStyle(fontSize: 14, fontWeight: FontWeight.w500, color: selected ? Palette.bg : Palette.text),
                ),
              ),
            ),
          ),
        ),
      );
}
