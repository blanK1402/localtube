import 'package:flutter/material.dart';

/// The colours of the web app (`fe/src/styles/tokens.css`, "Jade" dark theme), and its typeface, Rubik.
abstract final class Palette {
  static const bg = Color(0xFF0D1311);
  static const surface = Color(0xFF151D1A);
  static const surface2 = Color(0xFF1F2A26);
  static const surface3 = Color(0xFF2B3833);
  static const line = Color(0xFF24322D);
  static const text = Color(0xFFEAF2EE);
  static const textMuted = Color(0xFF93A69D);
  static const accent = Color(0xFF3DDC97);
  static const accentInk = Color(0xFF6FE8B3);
  static const accentSoft = Color(0xFF123326);
  static const onAccent = Color(0xFF04140C);
  static const danger = Color(0xFFFF6B6B);
  static const success = Color(0xFF3DDC97);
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
    outline: Palette.line,
    outlineVariant: Palette.surface2,
    error: Palette.danger,
    onError: Color(0xFF1A0505),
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
      backgroundColor: Palette.bg,
      surfaceTintColor: Colors.transparent,
      height: 64,
      indicatorColor: Palette.accentSoft,
      iconTheme: WidgetStateProperty.resolveWith(
        (states) => IconThemeData(color: states.contains(WidgetState.selected) ? Palette.accentInk : Palette.text),
      ),
      labelTextStyle: WidgetStateProperty.resolveWith(
        (states) => TextStyle(
          fontFamily: 'Rubik',
          fontSize: 11,
          fontWeight: states.contains(WidgetState.selected) ? FontWeight.w600 : FontWeight.w400,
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
