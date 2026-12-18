import type { ReactNode } from 'react'

import type { Video } from '../types/video'
import { thumbnailUrl } from '../utils/cacheUrl'
import Thumbnail from './Thumbnail'

interface VideoThumbnailButtonProps {
  video: Video
  onPlay: (video: Video) => void
  /** Class of the button, which also holds the overlays. */
  className: string
  /** Class of the image. */
  imageClassName: string
  /** Thumbnail instead of the YouTube one, such as the one of a local video. */
  thumbnailSrc?: string
  /**
   * Another control in the same card plays the video too (its title). This button then leaves the
   * tab order and the accessibility tree, so a keyboard user gets one stop per card. It still
   * takes the focus from script.
   */
  secondary?: boolean
  /** Overlays drawn on top of the image, such as the duration or a badge. */
  children?: ReactNode
}

/** Thumbnail of a video that plays it when clicked. */
function VideoThumbnailButton({
  video,
  onPlay,
  className,
  imageClassName,
  thumbnailSrc,
  secondary = false,
  children,
}: VideoThumbnailButtonProps) {
  return (
    <button
      type="button"
      className={className}
      title={video.title}
      tabIndex={secondary ? -1 : undefined}
      aria-hidden={secondary ? true : undefined}
      onClick={() => onPlay(video)}
    >
      <Thumbnail src={thumbnailSrc ?? thumbnailUrl(video.video_id)} alt={video.title} className={imageClassName} />
      {children}
    </button>
  )
}

export default VideoThumbnailButton
