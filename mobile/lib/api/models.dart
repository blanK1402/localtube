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
    this.channelPk,
    this.channelId,
    this.channelTitle,
    this.duration,
    this.viewCount,
    this.likeCount,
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
        channelPk: _int(json['channel_pk']),
        channelId: json['channel_id'] as String?,
        channelTitle: json['channel_title'] as String?,
        duration: _int(json['duration_seconds']),
        viewCount: _int(json['view_count']),
        likeCount: _int(json['like_count']),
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

  /// The channel's id in the database, for following it.
  final int? channelPk;

  /// The channel's YouTube id (`UC…`).
  final String? channelId;
  final String? channelTitle;
  final int? duration;
  final int? viewCount;

  /// Likes on YouTube when it was stored.
  final int? likeCount;

  /// The thumbnail the server keeps (`/cache/thumbnails/<id>.jpg`), as the web uses it: it loads
  /// without internet. The API sends no thumbnail field of its own.
  String get thumbnail => '/cache/thumbnails/$videoId.jpg';

  /// The channel's avatar as the server keeps it, or null for a video with no channel.
  String? get channelAvatar => channelId == null ? null : '/cache/avatars/$channelId.jpg';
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


/// A stored channel, as the download screens list it.
class Channel {
  Channel({
    required this.id,
    required this.channelId,
    required this.name,
    this.videoCount = 0,
    this.likeCount = 0,
    this.subscribed = false,
    this.hasBanner = false,
  });

  factory Channel.fromJson(Map<String, dynamic> json) => Channel(
        id: json['id'] as int,
        channelId: json['channel_id'] as String? ?? '',
        name: json['name'] as String? ?? '',
        videoCount: _int(json['video_count']) ?? 0,
        likeCount: _int(json['like_count']) ?? 0,
        subscribed: json['subscribed'] as bool? ?? false,
        hasBanner: (json['channel_banner'] as String?)?.isNotEmpty ?? false,
      );

  /// Videos of the channel the account likes (`GET /channels?user_id=` only).
  final int likeCount;

  /// Whether the account follows the channel (`GET /channels?user_id=` only).
  final bool subscribed;
  final bool hasBanner;

  /// The banner as the server keeps it.
  String get banner => '/cache/banners/$channelId.jpg';

  final int id;

  /// The YouTube id (`UC…`).
  final String channelId;
  final String name;
  final int videoCount;

  /// The avatar as the server keeps it: it loads without internet.
  String get avatar => '/cache/avatars/$channelId.jpg';
}

/// What a list downloads by itself: `all`, `video` (long videos) or `short`.
const autoKinds = {'video': 'Videos largos', 'short': 'Shorts', 'all': 'Todo'};

/// A download list: a name, its channels and its auto download.
class DownloadList {
  DownloadList({
    required this.id,
    required this.name,
    required this.channelIds,
    this.auto = false,
    this.autoKind = 'video',
    this.autoQuality,
    this.autoSince,
  });

  factory DownloadList.fromJson(Map<String, dynamic> json) => DownloadList(
        id: json['id'] as int,
        name: json['name'] as String? ?? '',
        channelIds: (json['channel_ids'] as List? ?? const []).whereType<num>().map((id) => id.toInt()).toList(),
        auto: json['auto_download'] as bool? ?? false,
        autoKind: json['auto_kind'] as String? ?? 'video',
        autoQuality: _int(json['auto_quality']),
        autoSince: DateTime.tryParse(json['auto_since'] as String? ?? '')?.toLocal(),
      );

  final int id;
  final String name;
  final List<int> channelIds;
  final bool auto;
  final String autoKind;
  final int? autoQuality;
  final DateTime? autoSince;
}

/// One look of the server for new uploads.
class AutoRun {
  AutoRun({required this.finishedAt, required this.channels, required this.queued, required this.errors, required this.details});

  factory AutoRun.fromJson(Map<String, dynamic> json) => AutoRun(
        finishedAt: DateTime.tryParse(json['finished_at'] as String? ?? '')?.toLocal() ?? DateTime.now(),
        channels: _int(json['channels']) ?? 0,
        queued: _int(json['queued']) ?? 0,
        errors: _int(json['errors']) ?? 0,
        details: [
          for (final item in (json['details'] as List? ?? const []).cast<Map<String, dynamic>>())
            (name: item['name'] as String? ?? '', queued: _int(item['queued']) ?? 0, error: item['error'] as String?),
        ],
      );

  final DateTime finishedAt;
  final int channels;
  final int queued;
  final int errors;
  final List<({String name, int queued, String? error})> details;
}

/// The server's watcher of new uploads.
class AutoStatus {
  AutoStatus({required this.interval, required this.lists, required this.channels, required this.running, this.nextRun, this.lastRun});

  factory AutoStatus.fromJson(Map<String, dynamic> json) => AutoStatus(
        interval: _int(json['interval_minutes']) ?? 30,
        lists: _int(json['lists']) ?? 0,
        channels: _int(json['channels']) ?? 0,
        running: json['running'] as bool? ?? false,
        nextRun: DateTime.tryParse(json['next_run_at'] as String? ?? '')?.toLocal(),
        lastRun: json['last_run'] is Map ? AutoRun.fromJson(json['last_run'] as Map<String, dynamic>) : null,
      );

  final int interval;
  final int lists;
  final int channels;
  final bool running;
  final DateTime? nextRun;
  final AutoRun? lastRun;
}
