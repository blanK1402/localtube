"""Splitting of the requests that the external APIs limit in size."""

from collections.abc import Iterator, Sequence
from typing import TypeVar

T = TypeVar("T")


def chunked(items: Sequence[T], size: int) -> Iterator[Sequence[T]]:
    """Yields consecutive pieces of at most `size` items, in the same order."""
    for start in range(0, len(items), size):
        yield items[start : start + size]
