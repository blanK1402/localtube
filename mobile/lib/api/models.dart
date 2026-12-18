// What the API sends, as the app reads it. Only the fields the app uses.

int? _int(dynamic value) => value is num ? value.toInt() : null;
double? _double(dynamic value) => value is num ? value.toDouble() : null;

/// `admin` may do everything; `user` only watches.
enum Role {
  admin('Administrador'),
  user('Usuario');

  const Role(this.label);
  final String label;

  static Role parse(String? value) => Role.values.firstWhere((role) => role.name == value, orElse: () => Role.user);
}

class User {
  User({required this.id, required this.name, required this.role, this.avatar});

  factory User.fromJson(Map<String, dynamic> json) => User(
        id: json['id'] as int,
        name: json['name'] as String,
        role: Role.parse(json['role'] as String?),
        avatar: json['avatar'] as String?,
      );

  final int id;
  final String name;
  final Role role;
  final String? avatar;

  /// May do everything: the downloads, and keeping videos on the phone.
  bool get isAdmin => role == Role.admin;

  Map<String, dynamic> toJson() => {'id': id, 'name': name, 'role': role.name, 'avatar': avatar};
}

/// An account as the sign-in screen lists it.
class Account {
  Account({required this.id, required this.name, required this.hasPassword, this.avatar});

  factory Account.fromJson(Map<String, dynamic> json) => Account(
        id: json['id'] as int,
        name: json['name'] as String,
        hasPassword: json['has_password'] as bool? ?? true,
        avatar: json['avatar'] as String?,
      );

  final int id;
  final String name;
  final bool hasPassword;
  final String? avatar;
}

/// `queued`, `downloading`, `paused`, `ready`, `failed`, `deleted`, or null (never downloaded).
class Video {
  Video({
    required this.id,
    required this.videoId,
    required this.title,
    required this.url,
    required this.format,
    this.channelTitle,
    this.channelAvatar,
    this.thumbnail,
    this.duration,
    this.publishedAt,
    this.downloadStatus,
    this.description,
    this.location,
  });

  factory Video.fromJson(Map<String, dynamic> json) => Video(
        id: json['id'] as int,
        videoId: json['video_id'] as String,
        title: json['title'] as String? ?? '',
        url: json['url'] as String? ?? '',
        format: json['format'] as String? ?? 'video',
        channelTitle: json['channel_title'] as String?,
        channelAvatar: json['channel_avatar'] as String?,
        thumbnail: json['thumbnail_url'] as String?,
        duration: _int(json['duration_seconds']),
        publishedAt: DateTime.tryParse(json['published_at'] as String? ?? ''),
        downloadStatus: json['download_status'] as String?,
        description: json['description'] as String?,
        location: json['location'] as String?,
      );

  final int id;
  final String videoId;
  final String title;
  final String url;
  final String format;
  final String? channelTitle;
  final String? channelAvatar;
  final String? thumbnail;
  final int? duration;
  final DateTime? publishedAt;
  final String? downloadStatus;
  final String? description;

  /// The file on the server's disk, once downloaded.
  final String? location;

  /// The extension of the file on the server (`mp4`, `webm`, `m4a`).
  String get extension {
    final name = location ?? '';
    final dot = name.lastIndexOf('.');
    return dot < 0 || dot < name.length - 6 ? 'mp4' : name.substring(dot + 1).toLowerCase();
  }

  bool get isShort => format == 'short';
  bool get ready => downloadStatus == 'ready';
  bool get active => const {'queued', 'downloading', 'paused'}.contains(downloadStatus);
}

/// A YouTube download that is running.
class DownloadProgress {
  DownloadProgress({required this.id, this.done, this.total, this.speed, this.eta});

  factory DownloadProgress.fromJson(Map<String, dynamic> json) => DownloadProgress(
        id: json['id'] as int,
        done: _int(json['downloaded_bytes']),
        total: _int(json['total_bytes']),
        speed: _double(json['speed']),
        eta: _int(json['eta']),
      );

  final int id;
  final int? done;
  final int? total;
  final double? speed;
  final int? eta;

  double? get fraction => done != null && total != null && total! > 0 ? done! / total! : null;
}

/// How the YouTube downloads go: downloads at once and the speed of each one (KB/s, 0 no limit).
class DownloadOptions {
  DownloadOptions({required this.workers, required this.speedLimit, required this.defaultQuality});

  factory DownloadOptions.fromJson(Map<String, dynamic> json) => DownloadOptions(
        workers: _int(json['workers']) ?? 1,
        speedLimit: _int(json['speed_limit']) ?? 0,
        defaultQuality: _int(json['default_quality']) ?? 720,
      );

  final int workers;
  final int speedLimit;
  final int defaultQuality;
}

/// A subtitle file beside a video on the server (the subtitles inside an MKV play by themselves).
class ServerSubtitle {
  ServerSubtitle({required this.id, required this.language, required this.source, this.title});

  factory ServerSubtitle.fromJson(Map<String, dynamic> json) => ServerSubtitle(
        id: json['id'].toString(),
        language: json['language'] as String? ?? '',
        source: json['source'] as String? ?? 'file',
        title: json['title'] as String?,
      );

  final String id;
  final String language;
  final String source;
  final String? title;
}
