# Diagrama de la base de datos

Generado a partir de `app/models/`. PostgreSQL. Se ve en VS Code (vista previa de Markdown con soporte Mermaid), GitHub o <https://mermaid.live>.

```mermaid
erDiagram
    users {
        int id PK
        string name
        string avatar_url
        string role "admin | user"
        string password_hash
    }
    channels {
        int id PK
        string channel_id UK "id de YouTube"
        string name
        text url
        text avatar_url
        text banner_url
    }
    videos {
        int id PK
        string video_id UK "id de YouTube"
        string title
        string url
        int duration
        text location "archivo en disco"
        string download_status "cola de YT: queued, downloading, paused, failed"
        string format
        string category
        datetime published_at
        int view_count
        text_array tags
        int channel_id FK
    }
    download_lists {
        int id PK
        string name UK
    }
    user_follows {
        int user_id PK, FK
        int channel_id PK, FK
    }
    download_list_channels {
        int list_id PK, FK
        int channel_id PK, FK
    }
    channel_rates {
        int user_id PK, FK
        int channel_id PK, FK
        string format PK
        float rate
    }
    user_video_reactions {
        int user_id PK, FK
        int video_id PK, FK
        string reaction
    }
    watched_videos {
        int id PK
        int user_id FK
        int video_id FK
        int watched_seconds
        int last_position
        datetime last_reported_at
    }

    app_settings {
        string key PK
        text value
        datetime updated_at
    }

    users ||--o{ user_follows : "sigue"
    channels ||--o{ user_follows : "seguido por"
    download_lists ||--o{ download_list_channels : "contiene"
    channels ||--o{ download_list_channels : "en listas"
    users ||--o{ channel_rates : "tarifa"
    channels ||--o{ channel_rates : "tiene"
    channels |o--o{ videos : "publica"
    users ||--o{ user_video_reactions : "reacciona"
    videos ||--o{ user_video_reactions : "recibe"
    users ||--o{ watched_videos : "ve"
    videos ||--o{ watched_videos : "visto por"

```

## Lectura rápida

| Bloque | Tablas | Qué guarda |
|---|---|---|
| Cuentas | `users` | Administradores y usuarios, con contraseña y bloqueo |
| YouTube | `channels`, `videos`, `download_lists`, `user_follows`, `download_list_channels`, `channel_rates` | Canales, videos descargados, listas de descarga y tarifas por canal y formato |
| Actividad | `user_video_reactions`, `watched_videos` | Reacciones y progreso de reproducción por usuario |
| Configuración | `app_settings` | Pares clave/valor (carpeta de descargas, trabajadores, algoritmo, clave de firma de tokens) |

Notas:
- Todas las claves foráneas a `users`, `videos` y `channels` usan `ON DELETE CASCADE`, salvo `videos.channel_id`, que usa `SET NULL`.
- `watched_videos` tiene restricción única `(user_id, video_id)`.

## Explicación de las tablas

### Cuentas
- **`users`**: personas que usan la app. El `role` es `admin` (ve y gestiona todo) o `user` (ve los videos, los Shorts y su actividad). Guarda el hash de la contraseña.

### YouTube
- **`channels`**: canales de YouTube conocidos. `channel_id` es el id de YouTube; `id` es el interno.
- **`videos`**: videos descargados y también la cola de descargas (no hay tabla aparte): `download_status` vale `queued`, `downloading`, `paused` o `failed`, y vuelve a `NULL` si se cancela. El progreso y la velocidad solo están en memoria. `location` es el archivo en disco y `channel_id` el canal. Si se borra el canal, el video se queda sin canal.
- **`download_lists`**: listas con nombre para agrupar canales y descargarlos juntos.
- **`download_list_channels`**: relación muchos a muchos entre listas y canales.
- **`user_follows`**: qué usuarios siguen qué canales (muchos a muchos).
- **`channel_rates`**: tarifa de un usuario por canal y formato (`video` o `short`), que usa el algoritmo de la portada.

### Actividad de los usuarios
- **`user_video_reactions`**: la reacción de cada usuario a un video (una por par usuario-video).
- **`watched_videos`**: progreso de reproducción de un usuario en un video: segundos vistos y última posición, para retomar donde se quedó.

### Configuración
- **`app_settings`**: tabla de clave y valor con los ajustes: carpeta de descargas, descargas simultáneas, límite de velocidad, pesos del algoritmo y la clave con la que se firman los tokens de sesión.
