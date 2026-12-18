"""The whole schema of LocalTube, and the settings it starts with.

Revision ID: 0001_initial
Revises:
Create Date: 2026-12-18

The download folder has no default in the code: change the ``downloads.path`` row by hand to use
another folder (and move the files there).
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = '0001_initial'
down_revision: str | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


#: The settings a new database starts with.
_SETTINGS = {
    "downloads.path": "C:\\localtube\\yt",
    "downloads.default_quality": "360",
    "algorithm.new_channel_rate_video": "0.436508",
    "algorithm.new_channel_rate_short": "0.436508",
    "algorithm.watched_max": "3.000000",
    "algorithm.watched_saturation": "3.000000",
    "algorithm.weight_dislike": "1.000000",
    "algorithm.weight_follow": "1.000000",
    "algorithm.weight_like": "1.000000",
    "algorithm.weight_watched_seconds": "1.000000",
}


def upgrade() -> None:
    op.create_table('app_settings',
    sa.Column('key', sa.String(length=64), nullable=False),
    sa.Column('value', sa.Text(), nullable=True),
    sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.PrimaryKeyConstraint('key', name=op.f('pk_app_settings'))
    )
    op.create_table('channels',
    sa.Column('id', sa.Integer(), autoincrement=True, nullable=False),
    sa.Column('channel_id', sa.String(length=32), nullable=False),
    sa.Column('name', sa.String(length=256), nullable=False),
    sa.Column('url', sa.Text(), nullable=True),
    sa.Column('avatar_url', sa.Text(), nullable=True),
    sa.Column('banner_url', sa.Text(), nullable=True),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_channels')),
    sa.UniqueConstraint('channel_id', name=op.f('uq_channels_channel_id'))
    )
    op.create_table('download_lists',
    sa.Column('id', sa.Integer(), autoincrement=True, nullable=False),
    sa.Column('name', sa.String(length=64), nullable=False),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_download_lists')),
    sa.UniqueConstraint('name', name=op.f('uq_download_lists_name'))
    )
    op.create_table('users',
    sa.Column('id', sa.Integer(), autoincrement=True, nullable=False),
    sa.Column('name', sa.String(length=128), nullable=False),
    sa.Column('avatar_url', sa.Text(), nullable=True),
    sa.Column('role', sa.String(length=16), nullable=False),
    sa.Column('password_hash', sa.String(length=255), nullable=True),
    sa.CheckConstraint("role IN ('admin', 'user')", name=op.f('ck_users_role')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_users'))
    )
    op.create_index('uq_users_name_lower', 'users', [sa.literal_column('lower(name)')], unique=True)
    op.create_table('channel_rates',
    sa.Column('user_id', sa.Integer(), nullable=False),
    sa.Column('channel_id', sa.Integer(), nullable=False),
    sa.Column('format', sa.String(length=8), server_default='video', nullable=False),
    sa.Column('rate', sa.Float(), nullable=False),
    sa.CheckConstraint("format IN ('video', 'short')", name=op.f('ck_channel_rates_format')),
    sa.ForeignKeyConstraint(['channel_id'], ['channels.id'], name=op.f('fk_channel_rates_channel_id_channels'), ondelete='CASCADE'),
    sa.ForeignKeyConstraint(['user_id'], ['users.id'], name=op.f('fk_channel_rates_user_id_users'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('user_id', 'channel_id', 'format', name=op.f('pk_channel_rates'))
    )
    op.create_table('download_list_channels',
    sa.Column('list_id', sa.Integer(), nullable=False),
    sa.Column('channel_id', sa.Integer(), nullable=False),
    sa.ForeignKeyConstraint(['channel_id'], ['channels.id'], name=op.f('fk_download_list_channels_channel_id_channels'), ondelete='CASCADE'),
    sa.ForeignKeyConstraint(['list_id'], ['download_lists.id'], name=op.f('fk_download_list_channels_list_id_download_lists'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('list_id', 'channel_id', name=op.f('pk_download_list_channels'))
    )
    op.create_table('user_follows',
    sa.Column('user_id', sa.Integer(), nullable=False),
    sa.Column('channel_id', sa.Integer(), nullable=False),
    sa.ForeignKeyConstraint(['channel_id'], ['channels.id'], name=op.f('fk_user_follows_channel_id_channels'), ondelete='CASCADE'),
    sa.ForeignKeyConstraint(['user_id'], ['users.id'], name=op.f('fk_user_follows_user_id_users'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('user_id', 'channel_id', name=op.f('pk_user_follows'))
    )
    op.create_table('videos',
    sa.Column('id', sa.Integer(), autoincrement=True, nullable=False),
    sa.Column('video_id', sa.String(length=32), nullable=False),
    sa.Column('title', sa.String(length=512), nullable=False),
    sa.Column('url', sa.String(length=512), nullable=False),
    sa.Column('duration', sa.Integer(), nullable=False),
    sa.Column('location', sa.Text(), nullable=True),
    sa.Column('download_status', sa.String(length=16), nullable=True),
    sa.Column('format', sa.String(length=8), nullable=True),
    sa.Column('category', sa.String(length=64), nullable=True),
    sa.Column('published_at', sa.DateTime(timezone=True), nullable=True),
    sa.Column('view_count', sa.Integer(), nullable=True),
    sa.Column('tags', postgresql.ARRAY(sa.String()), server_default='{}', nullable=False),
    sa.Column('channel_id', sa.Integer(), nullable=True),
    sa.CheckConstraint("download_status IN ('queued', 'downloading', 'paused', 'ready', 'failed', 'deleted')", name=op.f('ck_videos_download_status')),
    sa.CheckConstraint("format IN ('video', 'short')", name=op.f('ck_videos_format')),
    sa.ForeignKeyConstraint(['channel_id'], ['channels.id'], name=op.f('fk_videos_channel_id_channels'), ondelete='SET NULL'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_videos')),
    sa.UniqueConstraint('video_id', name=op.f('uq_videos_video_id'))
    )
    op.create_index(op.f('ix_videos_channel_id'), 'videos', ['channel_id'], unique=False)
    op.create_index('ix_videos_tags', 'videos', ['tags'], unique=False, postgresql_using='gin')
    op.create_table('user_video_reactions',
    sa.Column('user_id', sa.Integer(), nullable=False),
    sa.Column('video_id', sa.Integer(), nullable=False),
    sa.Column('reaction', sa.String(length=8), nullable=False),
    sa.CheckConstraint("reaction IN ('like', 'dislike')", name=op.f('ck_user_video_reactions_reaction')),
    sa.ForeignKeyConstraint(['user_id'], ['users.id'], name=op.f('fk_user_video_reactions_user_id_users'), ondelete='CASCADE'),
    sa.ForeignKeyConstraint(['video_id'], ['videos.id'], name=op.f('fk_user_video_reactions_video_id_videos'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('user_id', 'video_id', name=op.f('pk_user_video_reactions'))
    )
    op.create_index(op.f('ix_user_video_reactions_video_id'), 'user_video_reactions', ['video_id'], unique=False)
    op.create_table('watched_videos',
    sa.Column('video_id', sa.Integer(), nullable=False),
    sa.Column('id', sa.Integer(), autoincrement=True, nullable=False),
    sa.Column('user_id', sa.Integer(), nullable=False),
    sa.Column('watched_seconds', sa.Integer(), server_default='0', nullable=False),
    sa.Column('last_position', sa.Integer(), server_default='0', nullable=False),
    sa.Column('last_reported_at', sa.DateTime(timezone=True), nullable=True),
    sa.ForeignKeyConstraint(['user_id'], ['users.id'], name=op.f('fk_watched_videos_user_id_users'), ondelete='CASCADE'),
    sa.ForeignKeyConstraint(['video_id'], ['videos.id'], name=op.f('fk_watched_videos_video_id_videos'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_watched_videos')),
    sa.UniqueConstraint('user_id', 'video_id', name=op.f('uq_watched_videos_user_id_video_id'))
    )
    op.create_index(op.f('ix_watched_videos_user_id'), 'watched_videos', ['user_id'], unique=False)
    op.create_index(op.f('ix_watched_videos_video_id'), 'watched_videos', ['video_id'], unique=False)
    # Search without accents: trigram indexes on the titles and the channel names. unaccent() is not
    # immutable, and an index needs an immutable expression.
    op.execute("CREATE EXTENSION IF NOT EXISTS unaccent")
    op.execute("CREATE EXTENSION IF NOT EXISTS pg_trgm")
    op.execute(
        """
        CREATE OR REPLACE FUNCTION immutable_unaccent(text) RETURNS text
        LANGUAGE sql IMMUTABLE PARALLEL SAFE STRICT
        AS $$ SELECT public.unaccent('public.unaccent'::regdictionary, $1) $$
        """
    )
    op.execute(
        "CREATE INDEX ix_videos_title_search ON videos "
        "USING gin (immutable_unaccent(title) gin_trgm_ops)"
    )
    op.execute(
        "CREATE INDEX ix_channels_name_search ON channels "
        "USING gin (immutable_unaccent(name) gin_trgm_ops)"
    )
    op.bulk_insert(
        sa.table("app_settings", sa.column("key", sa.String), sa.column("value", sa.Text)),
        [{"key": key, "value": value} for key, value in _SETTINGS.items()],
    )


def downgrade() -> None:
    op.execute("DROP INDEX IF EXISTS ix_channels_name_search")
    op.execute("DROP INDEX IF EXISTS ix_videos_title_search")
    op.execute("DROP FUNCTION IF EXISTS immutable_unaccent(text)")
    op.drop_index(op.f('ix_watched_videos_video_id'), table_name='watched_videos')
    op.drop_index(op.f('ix_watched_videos_user_id'), table_name='watched_videos')
    op.drop_table('watched_videos')
    op.drop_index(op.f('ix_user_video_reactions_video_id'), table_name='user_video_reactions')
    op.drop_table('user_video_reactions')
    op.drop_index('ix_videos_tags', table_name='videos', postgresql_using='gin')
    op.drop_index(op.f('ix_videos_channel_id'), table_name='videos')
    op.drop_table('videos')
    op.drop_table('user_follows')
    op.drop_table('download_list_channels')
    op.drop_table('channel_rates')
    op.drop_index('uq_users_name_lower', table_name='users')
    op.drop_table('users')
    op.drop_table('download_lists')
    op.drop_table('channels')
    op.drop_table('app_settings')
