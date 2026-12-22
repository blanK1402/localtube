"""The text of every error code, as (English, Spanish). `{name}` marks are filled with the params of the error."""

MESSAGES: dict[str, tuple[str, str]] = {
    # Accounts and access
    "sign_in_required": ("Sign in to continue", "Inicia sesión para continuar"),
    "admin_only": ("Only administrators can do this", "Solo los administradores pueden hacer esto"),
    "other_account": ("This is another account", "Esta es otra cuenta"),
    "accounts_exist": ("The accounts already exist", "Las cuentas ya existen"),
    "name_empty": ("The name is empty", "El nombre está vacío"),
    "admin_first": ("Create the administrator account first", "Crea primero la cuenta de administrador"),
    "not_found": ("Not Found", "No encontrado"),
    "forbidden": ("You cannot do this", "No puedes hacer esto"),
    # Requests the framework refuses by itself
    "bad_request": ("The request is not valid", "La petición no es válida"),
    "method_not_allowed": (
        "This address does not take that method",
        "Esta dirección no admite ese método",
    ),
    "request_too_large": ("The request is too large", "La petición es demasiado grande"),
    "too_many_requests": ("Too many requests: wait a moment", "Demasiadas peticiones: espera un momento"),
    "http_error": ("The request failed (HTTP {status})", "La petición falló (HTTP {status})"),
    "invalid_request": ("The request is not valid", "La petición no es válida"),
    "invalid_fields": ("These values are not valid: {fields}", "Estos valores no son válidos: {fields}"),
    "wrong_provision_key": ("Wrong provisioning key", "Clave de aprovisionamiento incorrecta"),
    "last_admin": (
        "At least one administrator account is needed",
        "Hace falta al menos una cuenta de administrador",
    ),
    "cannot_change_own_role": ("You cannot change your own role", "No puedes cambiar tu propio rol"),
    "account_name_taken": ("An account named '{name}' already exists", "Ya existe una cuenta llamada '{name}'"),
    "no_password_yet": ("This account has no password yet", "Esta cuenta aún no tiene contraseña"),
    "wrong_password": ("Wrong password", "Contraseña incorrecta"),
    "too_many_attempts": (
        "Too many failed attempts. Try again in {minutes} min",
        "Demasiados intentos fallidos. Prueba de nuevo en {minutes} min",
    ),
    "has_password": ("This account already has a password", "Esta cuenta ya tiene contraseña"),
    "name_role_null": ("The name and the role cannot be null", "El nombre y el rol no pueden estar vacíos"),
    "password_null": ("The password cannot be null", "La contraseña no puede estar vacía"),
    "confirmation_mismatch": ("Confirmation does not match", "La confirmación no coincide"),
    # Not found
    "user_not_found": ("User not found", "Usuario no encontrado"),
    "channel_not_found": ("Channel not found", "Canal no encontrado"),
    "download_list_not_found": ("Download list not found", "Lista de descarga no encontrada"),
    "download_not_found": ("Download not found", "Descarga no encontrada"),
    "file_not_found": ("File not found", "Archivo no encontrado"),
    "video_not_found": ("Video not found", "Video no encontrado"),
    "video_not_downloaded": ("Video is not downloaded", "El video no está descargado"),
    "watched_video_not_found": ("Watched video not found", "Video visto no encontrado"),
    "user_or_video_not_found": ("User or video not found", "Usuario o video no encontrado"),
    "user_or_channel_not_found": ("User or channel not found", "Usuario o canal no encontrado"),
    "no_audio_track": ("No such audio track", "No existe esa pista de audio"),
    "no_subtitles": ("No such subtitles", "No existen esos subtítulos"),
    # Videos, downloads and folders
    "feed_needs_format": (
        "The feed needs one format: video or short.",
        "El feed necesita un formato: video o short.",
    ),
    "only_downloaded_deletable": (
        "Only a downloaded video can be deleted",
        "Solo se puede eliminar un video descargado",
    ),
    "video_has_reaction": (
        "The video is liked or disliked. Remove the reaction first.",
        "El video tiene me gusta o no me gusta. Quita antes la reacción.",
    ),
    "download_not_active": ("It is not queued or downloading", "No está en cola ni descargando"),
    "download_not_paused": ("It is not paused", "No está en pausa"),
    "download_not_failed": ("It did not fail", "No falló"),
    "video_unreadable": ("Could not read the video: {error}", "No se pudo leer el video: {error}"),
    "auto_download_running": (
        "The server is already looking for new uploads",
        "El servidor ya está buscando videos nuevos",
    ),
    "list_name_taken": ("A list named '{name}' already exists", "Ya existe una lista llamada '{name}'"),
    "youtube_key_missing": (
        "The YouTube API key is not configured",
        "La clave de la API de YouTube no está configurada",
    ),
    "youtube_unreachable": ("YouTube could not be reached: {error}", "No se pudo conectar con YouTube: {error}"),
    "subtitles_unreadable": ("The subtitles could not be read", "No se pudieron leer los subtítulos"),
    "audio_copy_failed": ("The audio track could not be copied", "No se pudo copiar la pista de audio"),
    # Settings
    "unknown_setting": ("Unknown setting: {name}", "Ajuste desconocido: {name}"),
    "value_required": ("This value cannot be empty", "Este valor no puede estar vacío"),
    "value_range": (
        "The value must be between {lowest} and {highest}",
        "El valor debe estar entre {lowest} y {highest}",
    ),
    "browser_invalid": ("The browser must be one of: {browsers}", "El navegador debe ser uno de: {browsers}"),
    "profile_invalid": (
        "The profile has no spaces and is at most 64 characters",
        "El perfil no lleva espacios y tiene como máximo 64 caracteres",
    ),
    "quality_range": (
        "The quality must be between {lowest} and {highest}",
        "La calidad debe estar entre {lowest} y {highest}",
    ),
    "workers_range": (
        "The number of downloads at once must be between {lowest} and {highest}",
        "La cantidad de descargas a la vez debe estar entre {lowest} y {highest}",
    ),
    "speed_limit_range": (
        "The speed limit must be between 0 (no limit) and {highest} KB/s",
        "El límite de velocidad debe estar entre 0 (sin límite) y {highest} KB/s",
    ),
    "picture_too_large": ("The picture is larger than 5 MB", "La imagen pesa más de 5 MB"),
    "picture_download_failed": ("The picture could not be downloaded", "No se pudo descargar la imagen"),
    "picture_file_not_picture": ("The file is not a picture", "El archivo no es una imagen"),
    # Subtitles (OpenSubtitles)
    "opensubtitles_limit": (
        "The OpenSubtitles download limit is reached",
        "Se alcanzó el límite de descargas de OpenSubtitles",
    ),
    "subtitle_exists": ("{name} already exists", "{name} ya existe"),
    "subtitle_save_failed": ("The subtitle could not be saved: {error}", "No se pudo guardar el subtítulo: {error}"),
    "os_no_link": ("OpenSubtitles gave no download link", "OpenSubtitles no dio un enlace de descarga"),
    "os_file_http": (
        "The subtitle file could not be read (HTTP {status})",
        "No se pudo leer el archivo de subtítulos (HTTP {status})",
    ),
    "os_file_too_large": ("The subtitle file is too large", "El archivo de subtítulos es demasiado grande"),
    "os_file_failed": (
        "The subtitle file could not be read: {error}",
        "No se pudo leer el archivo de subtítulos: {error}",
    ),
    "os_account_missing": (
        "The OpenSubtitles account is not configured",
        "La cuenta de OpenSubtitles no está configurada",
    ),
    "os_no_token": ("OpenSubtitles did not give a token", "OpenSubtitles no dio un token"),
    "os_key_missing": (
        "The OpenSubtitles API key is not configured",
        "La clave de la API de OpenSubtitles no está configurada",
    ),
    "os_unreachable": ("OpenSubtitles did not answer: {error}", "OpenSubtitles no respondió: {error}"),
    "os_refused": ("OpenSubtitles answered {status}{reason}", "OpenSubtitles respondió {status}{reason}"),
    # Any other error: its own text
    "error": ("{message}", "{message}"),
}
