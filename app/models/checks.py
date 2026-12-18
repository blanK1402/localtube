"""CHECK constraints shared by the models."""

from collections.abc import Iterable

from sqlalchemy import CheckConstraint


def one_of(column: str, values: Iterable[str]) -> CheckConstraint:
    """A CHECK that ``column`` holds one of ``values``. NULL passes, so a nullable column stays
    optional. Named after its column; the naming convention in ``database.py`` adds the table, so
    it comes out as ``ck_<table>_<column>``."""
    quoted = ", ".join(f"'{value}'" for value in values)
    return CheckConstraint(f"{column} IN ({quoted})", name=column)
