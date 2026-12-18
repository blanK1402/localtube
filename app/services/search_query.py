"""Search text normalization and search options, shared by the YouTube and the local search."""

import unicodedata
from typing import Literal

#: Sort orders of a video listing. ``random`` repeats for the same ``seed``.
VideoSort = Literal["newest", "relevance", "date", "views", "random"]

#: Duration filter: ``short`` under 4 minutes, ``medium`` 4 to 20, ``long`` over 20.
SearchDuration = Literal["any", "short", "medium", "long"]


def normalize_query(text: str | None) -> str:
    """Search text in lowercase, without accents and with single spaces. ``None`` becomes ``""``."""
    decomposed = unicodedata.normalize("NFKD", text or "")
    without_accents = "".join(char for char in decomposed if not unicodedata.combining(char))
    return " ".join(without_accents.casefold().split())


def query_words(text: str | None) -> list[str]:
    """Distinct normalized words of the search text, sorted."""
    return sorted(set(normalize_query(text).split()))
