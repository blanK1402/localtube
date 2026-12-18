import 'package:flutter/material.dart';

/// The colours of the web app (`fe/src/styles/tokens.css`, dark theme), and its typeface, Rubik.
abstract final class Palette {
  static const bg = Color(0xFF1F2023);
  static const surface = Color(0xFF2A2B2E);
  static const surface2 = Color(0xFF3A3B3F);
  static const surface3 = Color(0xFF4A4B50);
  static const text = Color(0xFFF2F2F0);
  static const textMuted = Color(0xFFA6A7AA);
  static const accent = Color(0xFFF5DF4D);
  static const onAccent = Color(0xFF1F2023);
  static const danger = Color(0xFFE5484D);
  static const success = Color(0xFF3FB950);
}

ThemeData buildTheme() {
  const scheme = ColorScheme.dark(
    primary: Palette.accent,
    onPrimary: Palette.onAccent,
    secondary: Palette.accent,
    onSecondary: Palette.onAccent,
    surface: Palette.bg,
    onSurface: Palette.text,
    surfaceContainerLowest: Palette.bg,
    surfaceContainerLow: Palette.surface,
    surfaceContainer: Palette.surface,
    surfaceContainerHigh: Palette.surface2,
    surfaceContainerHighest: Palette.surface3,
    onSurfaceVariant: Palette.textMuted,
    outline: Palette.surface3,
    outlineVariant: Palette.surface2,
    error: Palette.danger,
    onError: Colors.white,
  );
  final base = ThemeData(colorScheme: scheme, useMaterial3: true, fontFamily: 'Rubik', brightness: Brightness.dark);
  return base.copyWith(
    scaffoldBackgroundColor: Palette.bg,
    appBarTheme: const AppBarTheme(
      backgroundColor: Palette.bg,
      foregroundColor: Palette.text,
      elevation: 0,
      scrolledUnderElevation: 0,
      centerTitle: false,
      titleTextStyle: TextStyle(fontFamily: 'Rubik', fontSize: 20, fontWeight: FontWeight.w600, color: Palette.text),
    ),
    navigationBarTheme: NavigationBarThemeData(
      backgroundColor: Palette.surface,
      indicatorColor: Palette.accent,
      iconTheme: WidgetStateProperty.resolveWith(
        (states) => IconThemeData(color: states.contains(WidgetState.selected) ? Palette.onAccent : Palette.textMuted),
      ),
      labelTextStyle: WidgetStateProperty.resolveWith(
        (states) => TextStyle(
          fontFamily: 'Rubik',
          fontSize: 12,
          color: states.contains(WidgetState.selected) ? Palette.text : Palette.textMuted,
        ),
      ),
    ),
    cardTheme: const CardThemeData(color: Palette.surface, elevation: 0, margin: EdgeInsets.zero),
    inputDecorationTheme: const InputDecorationTheme(
      filled: true,
      fillColor: Palette.surface,
      border: OutlineInputBorder(borderSide: BorderSide.none, borderRadius: BorderRadius.all(Radius.circular(12))),
      contentPadding: EdgeInsets.symmetric(horizontal: 16, vertical: 14),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        backgroundColor: Palette.accent,
        foregroundColor: Palette.onAccent,
        textStyle: const TextStyle(fontFamily: 'Rubik', fontWeight: FontWeight.w600),
        shape: const StadiumBorder(),
      ),
    ),
    chipTheme: const ChipThemeData(backgroundColor: Palette.surface, side: BorderSide.none, shape: StadiumBorder()),
    snackBarTheme: const SnackBarThemeData(behavior: SnackBarBehavior.floating, backgroundColor: Palette.surface2, contentTextStyle: TextStyle(color: Palette.text)),
    progressIndicatorTheme: const ProgressIndicatorThemeData(color: Palette.accent, linearTrackColor: Palette.surface2),
    dividerTheme: const DividerThemeData(color: Palette.surface2, space: 1),
  );
}
