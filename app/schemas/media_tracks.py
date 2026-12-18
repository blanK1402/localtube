"""Schemas of the audio and subtitle tracks of a video."""

from typing import Literal

from pydantic import BaseModel


class AudioTrackRead(BaseModel):
    """An audio track. ``index`` is the one the ``audio`` parameter of the video files takes."""

    index: int
    language: str
    title: str | None
    channels: int | None


class SubtitleTrackRead(BaseModel):
    """A subtitle track. ``id`` is the one the subtitles URL takes; the subtitles are WebVTT."""

    id: str
    language: str
    title: str | None
    #: ``embedded``: a text track inside the file. ``file``: an SRT or VTT file beside it.
    source: Literal["embedded", "file"]
    #: The codec inside the file, or the extension of the file.
    format: str


class MediaTracksRead(BaseModel):
    audio: list[AudioTrackRead]
    subtitles: list[SubtitleTrackRead]
