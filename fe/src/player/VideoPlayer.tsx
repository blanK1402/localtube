import { useState } from 'react'

import type { Video } from '../types/video'
import LocalPlayer from './LocalPlayer'
import NotDownloaded from './NotDownloaded'

interface VideoPlayerProps {
  video: Video
  onEnded: () => void
  /** Drag down on the downloaded file; see LocalPlayer. */
  onSwipeDown?: (time: number, element: HTMLVideoElement, landing: Promise<void>) => boolean
  /** Called when the stored file cannot be played; the card takes its place. */
  onLocalFailed?: () => void
  /** Starts again from the beginning when it ends, instead of calling `onEnded`. */
  loop?: boolean
  /** A Short: called on a double tap. See LocalPlayer. */
  onDoubleTap?: () => void
  /** A Short: whether it is liked now. See LocalPlayer. */
  liked?: boolean
  /** A Short: the position and length on each time update. See LocalPlayer. */
  onProgress?: (time: number, duration: number) => void
}

/** Plays the file stored on this machine when the video is downloaded; otherwise a card that offers the download. */
function VideoPlayer({
  video,
  onEnded,
  onSwipeDown,
  onLocalFailed,
  loop = false,
  onDoubleTap,
  liked,
  onProgress,
}: VideoPlayerProps) {
  const [localFailed, setLocalFailed] = useState(false)

  if (video.download_status === 'ready' && !localFailed) {
    return (
      <LocalPlayer
        video={video}
        onEnded={onEnded}
        loop={loop}
        onDoubleTap={onDoubleTap}
        liked={liked}
        onProgress={onProgress}
        onError={() => {
          setLocalFailed(true)
          onLocalFailed?.()
        }}
        onSwipeDown={onSwipeDown}
      />
    )
  }
  // Not stored here: no YouTube player. The card says so and offers the download.
  return <NotDownloaded video={video} />
}

export default VideoPlayer
