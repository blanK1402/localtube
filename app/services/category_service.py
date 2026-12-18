from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.video import Video, VideoFormat, not_deleted


def common_categories(db: Session, limit: int = 10) -> list[str]:
    """Most common categories of the regular videos. Ties are sorted by name."""
    count = func.count(Video.id)
    rows = db.execute(
        select(Video.category)
        .where(
            Video.format == VideoFormat.VIDEO,
            not_deleted(),
            Video.category.is_not(None),
            Video.category != "",
        )
        .group_by(Video.category)
        .order_by(count.desc(), Video.category.asc())
        .limit(limit)
    ).scalars()
    return [category for category in rows if category]
