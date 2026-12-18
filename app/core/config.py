"""Application configuration, loaded from environment variables."""

from functools import lru_cache
from pathlib import Path

from pydantic import AliasChoices, Field, computed_field
from pydantic_settings import BaseSettings, SettingsConfigDict

_PROJECT_ROOT = Path(__file__).resolve().parents[2]
_DEFAULT_ASSET_CACHE_DIR = _PROJECT_ROOT / "fe" / "public" / "cache"


class Settings(BaseSettings):
    """General configuration of the project."""

    model_config = SettingsConfigDict(
        # Absolute, so the file is found whatever the directory the server starts from.
        env_file=_PROJECT_ROOT / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    app_name: str = "LocalTube"
    app_version: str = "0.1.0"
    debug: bool = False
    api_v1_prefix: str = "/api/v1"

    host: str = "0.0.0.0"

    postgres_user: str = "postgres"
    postgres_password: str = "postgres"
    postgres_db: str = "localtube"
    db_host: str = "localhost"
    db_port: int = 5434
    db_echo: bool = False
    db_pool_size: int = 5
    db_max_overflow: int = 10

    cors_origins: str = "*"

    #: Off by default. When set, `POST /auth/provision` with this key in `X-Provision-Key` creates
    #: or resets an account of any role: how the end-to-end tests make their own administrator.
    provision_key: str | None = None

    log_level: str = "INFO"

    asset_cache_dir: Path = _DEFAULT_ASSET_CACHE_DIR
    video_format: str = "bestvideo+bestaudio/best"
    audio_format: str = "bestaudio/best"
    audio_extension: str = "m4a"
    max_retries: int = 3
    write_subtitles: bool = False
    subtitle_langs: str = "es,en"
    proxy: str | None = None
    #: A Netscape cookies.txt that yt-dlp uses. It wins over the browser chosen in the settings: a PC
    #: without a browser it can read (Edge's cookies cannot be decrypted there) takes the cookies from a file.
    ytdlp_cookie_file: str | None = None

    youtube_api_key: str | None = Field(
        default=None,
        validation_alias=AliasChoices("YOUTUBE_API_KEY", "YT_API_KEY", "YT_APY_KEY"),
    )

    #: OpenSubtitles REST API (api.opensubtitles.com). The key is needed to search; the account
    #: is needed to download a subtitle.
    opensubtitles_api_key: str | None = None
    opensubtitles_username: str | None = None
    opensubtitles_password: str | None = None


    @computed_field  # type: ignore[prop-decorator]
    @property
    def database_url(self) -> str:
        """SQLAlchemy connection URL for PostgreSQL."""
        return (
            f"postgresql+psycopg2://{self.postgres_user}:{self.postgres_password}"
            f"@{self.db_host}:{self.db_port}/{self.postgres_db}"
        )

    @computed_field  # type: ignore[prop-decorator]
    @property
    def cors_origins_list(self) -> list[str]:
        """CORS origins, parsed from the environment variable."""
        if self.cors_origins.strip() == "*":
            return ["*"]
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @computed_field  # type: ignore[prop-decorator]
    @property
    def subtitle_langs_list(self) -> list[str]:
        """Subtitle languages, parsed from the environment variable."""
        return [lang.strip() for lang in self.subtitle_langs.split(",") if lang.strip()]


@lru_cache
def get_settings() -> Settings:
    """Returns the configuration, cached for the process."""
    return Settings()  # pyright: ignore[reportCallIssue]


settings = get_settings()
