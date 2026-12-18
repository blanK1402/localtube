"""Emptying the database, keeping one account.

Every table is emptied, the watch history and reactions of the kept account too. Kept: the
account itself (its name, role and password), and the settings (the download folder, the signing
key of the sign-ins). The files on disk stay: nothing is deleted from the drives.
"""

from sqlalchemy import delete
from sqlalchemy.orm import Session

from app.core.database import Base
from app.models.user import User

#: Tables that are not emptied: the settings and Alembic's version.
_KEPT_TABLES = {"app_settings", "alembic_version"}


def wipe_database(db: Session, keep_user_id: int) -> dict[str, int]:
    """Empties the database except the account `keep_user_id`. Returns the number of rows removed
    per table. Commits once, at the end."""
    removed: dict[str, int] = {}
    # Children first: a table is emptied before the table its rows point to.
    for table in reversed(Base.metadata.sorted_tables):
        if table.name in _KEPT_TABLES:
            continue
        if table.name == "users":
            statement = delete(User).where(User.id != keep_user_id)
        else:
            statement = table.delete()
        removed[table.name] = db.execute(statement).rowcount or 0
    db.commit()
    return removed
