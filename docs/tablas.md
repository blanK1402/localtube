# Tablas de la base de datos

- **`users`**: las cuentas de la app, con su rol (`admin` o `user`), contraseña y bloqueo temporal.
- **`channels`**: los canales de YouTube conocidos.
- **`videos`**: los videos de YouTube descargados, que también hacen de cola de descargas de YouTube.
- **`download_lists`**: listas con nombre para agrupar canales y descargarlos juntos.
- **`download_list_channels`**: une cada lista de descarga con los canales que contiene.
- **`user_follows`**: indica qué usuario sigue qué canal.
- **`channel_rates`**: la tarifa de un usuario para un canal y un formato.
- **`user_video_reactions`**: la reacción de cada usuario a un video.
- **`watched_videos`**: el progreso de cada usuario en un video de YouTube.
- **`app_settings`**: los ajustes de la app guardados como pares clave y valor.
