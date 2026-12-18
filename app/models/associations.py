"""Association tables between users and channels."""

from sqlalchemy import Column, ForeignKey, Integer, Table

from app.core.database import Base

user_follows = Table(
    "user_follows",
    Base.metadata,
    Column("user_id", Integer, ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
    Column("channel_id", Integer, ForeignKey("channels.id", ondelete="CASCADE"), primary_key=True),
)

download_list_channels = Table(
    "download_list_channels",
    Base.metadata,
    Column("list_id", Integer, ForeignKey("download_lists.id", ondelete="CASCADE"), primary_key=True),
    Column("channel_id", Integer, ForeignKey("channels.id", ondelete="CASCADE"), primary_key=True),
)
