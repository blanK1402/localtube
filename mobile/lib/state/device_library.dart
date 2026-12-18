import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:background_downloader/background_downloader.dart';
import 'package:flutter/foundation.dart';
import 'package:path_provider/path_provider.dart';

/// A YouTube video kept on the phone, to watch without the server.
class DeviceItem {
  DeviceItem({
    required this.key,
    required this.kind,
    required this.title,
    required this.filename,
    required this.url,
    this.subtitle,
    this.thumbnail,
    this.status = 'queued',
    this.received = 0,
    this.size,
  });

  factory DeviceItem.fromJson(Map<String, dynamic> json) => DeviceItem(
        key: json['key'] as String,
        kind: json['kind'] as String,
        title: json['title'] as String,
        filename: json['filename'] as String,
        url: json['url'] as String,
        subtitle: json['subtitle'] as String?,
        thumbnail: json['thumbnail'] as String?,
        status: json['status'] as String? ?? 'queued',
        received: json['received'] as int? ?? 0,
        size: json['size'] as int?,
      );

  /// `video:12` or `local:34`: the server's id of the file.
  final String key;

  /// `video` (YouTube).
  final String kind;
  final String title;
  final String? subtitle;
  final String? thumbnail;
  final String filename;
  final String url;

  /// `queued`, `running`, `paused`, `done`, `failed`.
  String status;

  /// Bytes on the phone so far, and the size of the whole file once the server said it.
  int received;
  int? size;

  bool get done => status == 'done';
  double get progress => size != null && size! > 0 ? (received / size!).clamp(0, 1) : 0;

  /// The id of its download in background_downloader.
  String get taskId => key.replaceAll(':', '-');

  Map<String, dynamic> toJson() => {
        'key': key,
        'kind': kind,
        'title': title,
        'subtitle': subtitle,
        'thumbnail': thumbnail,
        'filename': filename,
        'url': url,
        'status': status,
        'received': received,
        'size': size,
      };
}

/// The files kept on the phone, in the app's own folder (no storage permission needed), with the
/// list in a JSON file beside them. Android downloads them (background_downloader): they go on with
/// the app closed, with a notification, and continue after a cut where the server allows it.
class DeviceLibrary extends ChangeNotifier {
  static const _folder = 'offline';

  final List<DeviceItem> _items = [];
  late Directory _dir;
  StreamSubscription<TaskUpdate>? _updates;
  bool _askedNotifications = false;
  DateTime _lastSave = DateTime.fromMillisecondsSinceEpoch(0);

  FileDownloader get _downloader => FileDownloader();

  List<DeviceItem> get items => List.unmodifiable(_items);

  DeviceItem? find(String key) {
    for (final item in _items) {
      if (item.key == key) return item;
    }
    return null;
  }

  DeviceItem? _byTask(String taskId) {
    for (final item in _items) {
      if (item.taskId == taskId) return item;
    }
    return null;
  }

  Future<void> init() async {
    final docs = await getApplicationDocumentsDirectory();
    _dir = Directory('${docs.path}/$_folder');
    await _dir.create(recursive: true);
    final index = File('${_dir.path}/index.json');
    if (await index.exists()) {
      try {
        final list = jsonDecode(await index.readAsString()) as List;
        _items.addAll(list.map((item) => DeviceItem.fromJson(item as Map<String, dynamic>)));
      } catch (_) {
        // A broken list starts empty; the files stay in the folder.
      }
    }

    _downloader.configureNotification(
      running: const TaskNotification('{displayName}', 'Guardando en el móvil · {progress}'),
      complete: const TaskNotification('{displayName}', 'Guardado en el móvil'),
      error: const TaskNotification('{displayName}', 'No se pudo guardar en el móvil'),
      paused: const TaskNotification('{displayName}', 'En pausa'),
      progressBar: true,
    );
    // Long files: the download runs as a foreground service, without Android's 9-minute limit.
    await _downloader.configure(globalConfig: [(Config.runInForeground, Config.always)]);
    _updates = _downloader.updates.listen(_onUpdate);
    // Tracks the tasks in its database, delivers what happened while the app was closed, and
    // starts again what Android stopped.
    await _downloader.start();

    // A file still waiting that the downloader does not know (an older version of the app kept
    // its own list) is queued now; its old `.part` goes.
    for (final item in _items.where((item) => !item.done && item.status != 'paused')) {
      final record = await _downloader.database.recordForId(item.taskId);
      if (record != null) continue;
      final part = File('${pathOf(item)}.part');
      if (await part.exists()) await part.delete();
      item.received = 0;
      await _enqueue(item);
    }
    await _save();
  }

  String pathOf(DeviceItem item) => '${_dir.path}/${item.filename}';

  DownloadTask _taskOf(DeviceItem item) => DownloadTask(
        taskId: item.taskId,
        url: item.url,
        filename: item.filename,
        directory: _folder,
        baseDirectory: BaseDirectory.applicationDocuments,
        updates: Updates.statusAndProgress,
        allowPause: true,
        retries: 3,
        // 0 with a notification: on Android 14+ a user-initiated transfer, with no time limit.
        priority: 0,
        displayName: item.title,
      );

  /// Starts keeping a file on the phone. `url` is the server's address of the file.
  Future<void> add({
    required String key,
    required String kind,
    required String url,
    required String title,
    required String extension,
    String? subtitle,
    String? thumbnail,
  }) async {
    final existing = find(key);
    if (existing != null) {
      if (existing.status == 'failed' || existing.status == 'paused') await resume(existing);
      return;
    }
    if (!_askedNotifications) {
      _askedNotifications = true;
      await _downloader.permissions.request(PermissionType.notifications);
    }
    final item = DeviceItem(
      key: key,
      kind: kind,
      title: title,
      subtitle: subtitle,
      thumbnail: thumbnail,
      filename: '${key.replaceAll(':', '-')}.$extension',
      url: url,
    );
    _items.insert(0, item);
    await _enqueue(item);
    await _save();
    notifyListeners();
  }

  Future<void> _enqueue(DeviceItem item) async {
    item.status = 'queued';
    final queued = await _downloader.enqueue(_taskOf(item));
    if (!queued) item.status = 'failed';
  }

  Future<void> pause(DeviceItem item) async {
    final task = await _downloader.taskForId(item.taskId) ?? _taskOf(item);
    final paused = await _downloader.pause(task);
    if (!paused) {
      // Not running yet: it leaves the queue and starts from the beginning when resumed.
      await _downloader.cancelTaskWithId(item.taskId);
    }
    item.status = 'paused';
    await _save();
    notifyListeners();
  }

  Future<void> resume(DeviceItem item) async {
    final resumed = item.status == 'paused' && await _downloader.resume(_taskOf(item));
    if (resumed) {
      item.status = 'queued';
    } else {
      await _downloader.database.deleteRecordWithId(item.taskId);
      item.received = 0;
      await _enqueue(item);
    }
    await _save();
    notifyListeners();
  }

  /// Stops a download and deletes the file from the phone.
  Future<void> remove(DeviceItem item) async {
    _items.remove(item);
    await _downloader.cancelTaskWithId(item.taskId);
    await _downloader.database.deleteRecordWithId(item.taskId);
    final file = File(pathOf(item));
    if (await file.exists()) await file.delete();
    await _save();
    notifyListeners();
  }

  void _onUpdate(TaskUpdate update) {
    final item = _byTask(update.task.taskId);
    if (item == null) return;
    switch (update) {
      case TaskStatusUpdate(:final status):
        final next = switch (status) {
          TaskStatus.enqueued || TaskStatus.waitingToRetry => 'queued',
          TaskStatus.running => 'running',
          TaskStatus.paused => 'paused',
          TaskStatus.complete => 'done',
          // A cancel from the notification leaves it paused; a cancel from remove() finds no item.
          TaskStatus.canceled => 'paused',
          TaskStatus.failed || TaskStatus.notFound => 'failed',
        };
        item.status = next;
        if (next == 'done') {
          final file = File(pathOf(item));
          if (file.existsSync()) item.size = file.lengthSync();
          item.received = item.size ?? item.received;
        }
        unawaited(_save());
        notifyListeners();
      case TaskProgressUpdate(:final progress, :final expectedFileSize):
        if (progress < 0 || progress > 1) return;
        if (expectedFileSize > 0) item.size = expectedFileSize;
        final size = item.size;
        if (size != null) item.received = (size * progress).round();
        notifyListeners();
        final now = DateTime.now();
        if (now.difference(_lastSave) > const Duration(seconds: 10)) {
          _lastSave = now;
          unawaited(_save());
        }
    }
  }

  Future<void> _save() async {
    final index = File('${_dir.path}/index.json');
    await index.writeAsString(jsonEncode(_items.map((item) => item.toJson()).toList()));
  }

  @override
  void dispose() {
    _updates?.cancel();
    super.dispose();
  }
}
