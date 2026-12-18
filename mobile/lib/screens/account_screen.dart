import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../state/session.dart';
import '../theme.dart';
import '../widgets/common.dart';

/// The signed-in account, its role, the server, and signing out.
class AccountScreen extends StatelessWidget {
  const AccountScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final session = context.watch<Session>();
    final user = session.user!;
    return Scaffold(
      appBar: AppBar(title: const Text('Cuenta')),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Panel(
            child: Row(
              children: [
                ClipOval(child: SizedBox(width: 64, height: 64, child: NetImage(session.api.image(user.avatar), icon: Icons.person))),
                const SizedBox(width: 16),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(user.name, style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w600)),
                      const SizedBox(height: 4),
                      StatusChip(user.role.label, color: user.isAdmin ? Palette.accent : Palette.textMuted),
                    ],
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 16),
          Panel(
            padding: const EdgeInsets.symmetric(vertical: 4),
            child: Column(
              children: [
                ListTile(
                  leading: const Icon(Icons.dns_outlined),
                  title: const Text('Servidor'),
                  subtitle: Text(session.server),
                ),
                if (user.isAdmin)
                  const ListTile(
                    leading: Icon(Icons.computer),
                    title: Text('Canales, usuarios, ajustes y gestión de videos'),
                    subtitle: Text('Se gestionan desde la web en el PC.'),
                  ),
                ListTile(
                  leading: const Icon(Icons.logout, color: Palette.danger),
                  title: const Text('Cerrar sesión', style: TextStyle(color: Palette.danger)),
                  onTap: () async {
                    if (await confirm(context, 'Cerrar sesión', action: 'Salir')) await session.signOut();
                  },
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
