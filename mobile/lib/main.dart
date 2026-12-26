import 'package:flutter/material.dart';
import 'package:media_kit/media_kit.dart';
import 'package:provider/provider.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'screens/home_shell.dart';
import 'screens/login_screen.dart';
import 'screens/watch_screen.dart';
import 'state/device_library.dart';
import 'state/session.dart';
import 'state/watch.dart';
import 'theme.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  MediaKit.ensureInitialized();
  final prefs = await SharedPreferences.getInstance();
  final session = Session(prefs);
  final device = DeviceLibrary();
  await device.init();
  runApp(
    MultiProvider(
      providers: [
        ChangeNotifierProvider.value(value: session),
        ChangeNotifierProvider.value(value: device),
        ChangeNotifierProvider(create: (_) => WatchController()),
      ],
      child: const LocalTubeApp(),
    ),
  );
  await session.restore();
}

class LocalTubeApp extends StatelessWidget {
  const LocalTubeApp({super.key});

  @override
  Widget build(BuildContext context) {
    final session = context.watch<Session>();
    final Widget home;
    if (!session.ready) {
      home = const Scaffold(body: Center(child: CircularProgressIndicator()));
    } else if (session.signedIn) {
      // A new account starts again from its first tab.
      home = HomeShell(key: ValueKey('${session.server}#${session.user!.id}'));
    } else {
      home = const LoginScreen();
    }
    // Signed out: nothing keeps playing.
    if (!session.signedIn) WidgetsBinding.instance.addPostFrameCallback((_) => context.read<WatchController>().close());
    return MaterialApp(
      title: 'LocalTube',
      navigatorKey: rootNavigatorKey,
      navigatorObservers: [RouteDepthObserver()],
      builder: (context, child) => WatchLayer(child: child!),
      debugShowCheckedModeBanner: false,
      theme: buildTheme(),
      darkTheme: buildTheme(),
      themeMode: ThemeMode.dark,
      home: home,
    );
  }
}
