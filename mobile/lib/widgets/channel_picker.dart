import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../api/models.dart';
import '../state/session.dart';
import '../theme.dart';
import 'common.dart';

/// The stored channels, by name. Read once per screen that asks.
Future<List<Channel>> loadChannels(BuildContext context) async {
  final session = context.read<Session>();
  final list = await session.api.get('/channels', query: {'user_id': '${session.user!.id}'}) as List;
  return list.map((item) => Channel.fromJson(item as Map<String, dynamic>)).toList();
}

/// A round channel picture, or its first letter when it has none.
class ChannelAvatar extends StatelessWidget {
  const ChannelAvatar(this.channel, {super.key, this.size = 36});

  final Channel channel;
  final double size;

  @override
  Widget build(BuildContext context) {
    final api = context.read<Session>().api;
    final url = api.image(channel.avatar);
    return ClipOval(
      child: SizedBox(
        width: size,
        height: size,
        child: url == null
            ? ColoredBox(
                color: Palette.surface2,
                child: Center(child: Text(channel.name.isEmpty ? '?' : channel.name[0].toUpperCase())),
              )
            : NetImage(url),
      ),
    );
  }
}

/// Picks channels from a list with a search field. Returns the chosen ids, or null when cancelled.
Future<Set<int>?> pickChannels(BuildContext context, {required List<Channel> channels, required Set<int> selected, String title = 'Canales'}) {
  return Navigator.of(context).push<Set<int>>(
    MaterialPageRoute(builder: (_) => _ChannelPickerPage(channels: channels, selected: selected, title: title), fullscreenDialog: true),
  );
}

class _ChannelPickerPage extends StatefulWidget {
  const _ChannelPickerPage({required this.channels, required this.selected, required this.title});

  final List<Channel> channels;
  final Set<int> selected;
  final String title;

  @override
  State<_ChannelPickerPage> createState() => _ChannelPickerPageState();
}

class _ChannelPickerPageState extends State<_ChannelPickerPage> {
  late final Set<int> _selected = {...widget.selected};
  String _query = '';

  @override
  Widget build(BuildContext context) {
    final query = _query.trim().toLowerCase();
    final shown = widget.channels.where((channel) => query.isEmpty || channel.name.toLowerCase().contains(query)).toList();
    return Scaffold(
      appBar: AppBar(
        title: Text(widget.title),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context, _selected),
            child: Text('Listo (${_selected.length})'),
          ),
        ],
      ),
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 8),
            child: TextField(
              decoration: const InputDecoration(prefixIcon: Icon(Icons.search), hintText: 'Buscar canal'),
              onChanged: (value) => setState(() => _query = value),
            ),
          ),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 8),
            child: Row(
              children: [
                TextButton(
                  onPressed: () => setState(() => _selected.addAll(shown.map((channel) => channel.id))),
                  child: const Text('Marcar todos'),
                ),
                TextButton(
                  onPressed: () => setState(() => _selected.removeAll(shown.map((channel) => channel.id))),
                  child: const Text('Desmarcar'),
                ),
              ],
            ),
          ),
          Expanded(
            child: ListView.builder(
              itemCount: shown.length,
              itemBuilder: (context, index) {
                final channel = shown[index];
                return CheckboxListTile(
                  value: _selected.contains(channel.id),
                  onChanged: (value) => setState(() => value == true ? _selected.add(channel.id) : _selected.remove(channel.id)),
                  secondary: ChannelAvatar(channel),
                  title: Text(channel.name, maxLines: 1, overflow: TextOverflow.ellipsis),
                  subtitle: Text('${channel.videoCount} videos', style: const TextStyle(color: Palette.textMuted, fontSize: 12)),
                );
              },
            ),
          ),
        ],
      ),
    );
  }
}
