import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../state/session.dart';
import '../state/watch.dart';
import 'account_screen.dart';
import 'downloads_screen.dart';
import 'shorts_screen.dart';
import 'subscriptions_screen.dart';
import 'videos_screen.dart';

/// The bottom bar, as YouTube's: Inicio, Shorts, Suscripciones and Tú. Administrators also get
/// Descargas; what is saved on the phone is inside Tú.
class HomeShell extends StatefulWidget {
  const HomeShell({super.key});

  @override
  State<HomeShell> createState() => _HomeShellState();
}

class _HomeShellState extends State<HomeShell> {
  int _index = 0;

  @override
  Widget build(BuildContext context) {
    final user = context.watch<Session>().user!;
    final tabs = <({IconData icon, IconData selected, String label, Widget page})>[
      (
        icon: Icons.home_outlined,
        selected: Icons.home,
        label: 'Inicio',
        page: VideosScreen(
          onOpenSubscriptions: () => setState(() => _index = 2),
          onOpenShorts: () => setState(() => _index = 1),
        ),
      ),
      (icon: Icons.smart_display_outlined, selected: Icons.smart_display, label: 'Shorts', page: ShortsScreen(active: _index == 1)),
      (icon: Icons.subscriptions_outlined, selected: Icons.subscriptions, label: 'Suscripciones', page: const SubscriptionsScreen()),
      if (user.isAdmin)
        (icon: Icons.download_outlined, selected: Icons.download, label: 'Descargas', page: const DownloadsScreen()),
      (icon: Icons.person_outline, selected: Icons.person, label: 'Tú', page: const AccountScreen()),
    ];
    final index = _index.clamp(0, tabs.length - 1);
    // The mini player sits over the bottom bar: the tabs end above it, so it hides nothing.
    final mini = context.select<WatchController, bool>((watch) => watch.request != null && !watch.expanded);
    return Scaffold(
      body: Padding(
        padding: EdgeInsets.only(bottom: mini ? 64 : 0),
        child: IndexedStack(index: index, children: [for (final tab in tabs) tab.page]),
      ),
      bottomNavigationBar: NavigationBar(
        selectedIndex: index,
        onDestinationSelected: (value) => setState(() => _index = value),
        labelBehavior: NavigationDestinationLabelBehavior.alwaysShow,
        destinations: [
          for (final tab in tabs)
            NavigationDestination(icon: Icon(tab.icon), selectedIcon: Icon(tab.selected), label: tab.label),
        ],
      ),
    );
  }
}
