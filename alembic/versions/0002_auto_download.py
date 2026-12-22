"""Download lists can download by themselves what their channels upload.

Revision ID: 0002_auto_download
Revises: 0001_initial
Create Date: 2026-12-22
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = '0002_auto_download'
down_revision: str | None = '0001_initial'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column('download_lists', sa.Column('auto_download', sa.Boolean(), server_default=sa.false(), nullable=False))
    op.add_column('download_lists', sa.Column('auto_kind', sa.String(length=8), server_default='video', nullable=False))
    op.add_column('download_lists', sa.Column('auto_quality', sa.Integer(), nullable=True))
    op.add_column('download_lists', sa.Column('auto_since', sa.DateTime(timezone=True), nullable=True))
    op.create_check_constraint(
        op.f('ck_download_lists_auto_kind'), 'download_lists', "auto_kind IN ('all', 'video', 'short')"
    )


def downgrade() -> None:
    op.drop_constraint(op.f('ck_download_lists_auto_kind'), 'download_lists', type_='check')
    op.drop_column('download_lists', 'auto_since')
    op.drop_column('download_lists', 'auto_quality')
    op.drop_column('download_lists', 'auto_kind')
    op.drop_column('download_lists', 'auto_download')
