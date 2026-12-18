"""Removal of files on disk. A file that cannot be removed is logged, and the caller goes on."""

import logging
from pathlib import Path

logger = logging.getLogger(__name__)


def remove_file(path: Path) -> None:
    """Deletes the file if it exists. A failure is logged, not raised."""
    try:
        path.unlink(missing_ok=True)
    except OSError:
        logger.exception("Could not delete the file %s", path)
