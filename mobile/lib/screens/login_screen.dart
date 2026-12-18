import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../api/api.dart';
import '../api/models.dart';
import '../state/session.dart';
import '../theme.dart';
import '../widgets/common.dart';

/// The server, the list of accounts, and the password of the one chosen. Every sign-in asks for it.
class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key});

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  late Future<List<Account>> _accounts;

  @override
  void initState() {
    super.initState();
    _accounts = context.read<Session>().accounts();
  }

  void _reload() => setState(() => _accounts = context.read<Session>().accounts());

  Future<void> _editServer() async {
    final session = context.read<Session>();
    final controller = TextEditingController(text: session.server);
    final value = await showDialog<String>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Servidor'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            TextField(controller: controller, keyboardType: TextInputType.url, autofocus: true),
            const SizedBox(height: 8),
            const Text('La dirección de la API, por ejemplo http://192.168.0.101:8100',
                style: TextStyle(color: Palette.textMuted, fontSize: 13)),
          ],
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(context), child: const Text('Cancelar')),
          FilledButton(onPressed: () => Navigator.pop(context, controller.text), child: const Text('Guardar')),
        ],
      ),
    );
    if (value == null || value.trim().isEmpty) return;
    await session.setServer(value);
    _reload();
  }

  Future<void> _signIn(Account account) async {
    final session = context.read<Session>();
    final controller = TextEditingController();
    final firstTime = !account.hasPassword;
    String? error;
    await showDialog<void>(
      context: context,
      builder: (context) => StatefulBuilder(
        builder: (context, setDialog) {
          Future<void> submit() async {
            try {
              if (firstTime) {
                await session.setPassword(account.id, controller.text);
              } else {
                await session.signIn(account.id, controller.text);
              }
              if (context.mounted) Navigator.pop(context);
            } on ApiException catch (e) {
              setDialog(() => error = e.message);
            }
          }

          return AlertDialog(
            title: Text(account.name),
            content: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                if (firstTime)
                  const Padding(
                    padding: EdgeInsets.only(bottom: 8),
                    child: Text('Esta cuenta aún no tiene contraseña: elige una (mínimo 6 caracteres).'),
                  ),
                TextField(
                  controller: controller,
                  obscureText: true,
                  autofocus: true,
                  decoration: const InputDecoration(hintText: 'Contraseña'),
                  onSubmitted: (_) => submit(),
                ),
                if (error != null) ...[
                  const SizedBox(height: 8),
                  Text(error!, style: const TextStyle(color: Palette.danger)),
                ],
              ],
            ),
            actions: [
              TextButton(onPressed: () => Navigator.pop(context), child: const Text('Cancelar')),
              FilledButton(onPressed: submit, child: const Text('Entrar')),
            ],
          );
        },
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final session = context.watch<Session>();
    return Scaffold(
      body: SafeArea(
        child: Column(
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(24, 32, 12, 8),
              child: Row(
                children: [
                  const Icon(Icons.play_circle_fill, color: Palette.accent, size: 36),
                  const SizedBox(width: 10),
                  const Expanded(child: Text('LocalTube', style: TextStyle(fontSize: 28, fontWeight: FontWeight.w600))),
                  IconButton(onPressed: _editServer, icon: const Icon(Icons.dns_outlined), tooltip: 'Servidor'),
                ],
              ),
            ),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 24),
              child: Align(
                alignment: Alignment.centerLeft,
                child: Text('¿Quién está viendo?  ·  ${session.server}', style: const TextStyle(color: Palette.textMuted)),
              ),
            ),
            const SizedBox(height: 16),
            Expanded(
              child: FutureBuilder<List<Account>>(
                future: _accounts,
                builder: (context, snapshot) {
                  if (snapshot.connectionState != ConnectionState.done) {
                    return const Center(child: CircularProgressIndicator());
                  }
                  if (snapshot.hasError) {
                    return CenteredMessage(
                      '${snapshot.error}',
                      icon: Icons.cloud_off_outlined,
                      action: Wrap(spacing: 8, children: [
                        FilledButton(onPressed: _reload, child: const Text('Reintentar')),
                        OutlinedButton(onPressed: _editServer, child: const Text('Cambiar servidor')),
                      ]),
                    );
                  }
                  final accounts = snapshot.data!;
                  if (accounts.isEmpty) {
                    return const CenteredMessage('El servidor aún no tiene cuentas. Crea la primera desde la web.');
                  }
                  return GridView.builder(
                    padding: const EdgeInsets.all(24),
                    gridDelegate: const SliverGridDelegateWithMaxCrossAxisExtent(
                      maxCrossAxisExtent: 160,
                      mainAxisSpacing: 20,
                      crossAxisSpacing: 20,
                      childAspectRatio: 0.8,
                    ),
                    itemCount: accounts.length,
                    itemBuilder: (context, index) {
                      final account = accounts[index];
                      return InkWell(
                        borderRadius: BorderRadius.circular(16),
                        onTap: () => _signIn(account),
                        child: Column(
                          children: [
                            Expanded(
                              child: AspectRatio(
                                aspectRatio: 1,
                                child: ClipRRect(
                                  borderRadius: BorderRadius.circular(16),
                                  child: NetImage(session.api.image(account.avatar), icon: Icons.person),
                                ),
                              ),
                            ),
                            const SizedBox(height: 8),
                            Text(account.name, maxLines: 1, overflow: TextOverflow.ellipsis),
                          ],
                        ),
                      );
                    },
                  );
                },
              ),
            ),
          ],
        ),
      ),
    );
  }
}
