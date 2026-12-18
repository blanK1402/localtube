import './VideoCardSkeleton.css'

interface VideoCardSkeletonProps {
  /** Same shape as the card it stands for: a long video or a Short. */
  variant: 'long' | 'short'
}

/** Placeholder of a video card while the results load. */
function VideoCardSkeleton({ variant }: VideoCardSkeletonProps) {
  if (variant === 'short') {
    return (
      <div className="video-card-skeleton video-card-skeleton--short" aria-hidden="true">
        <span className="video-card-skeleton__thumb" />
        <span className="video-card-skeleton__line video-card-skeleton__line--wide" />
      </div>
    )
  }

  return (
    <div className="video-card-skeleton" aria-hidden="true">
      <span className="video-card-skeleton__thumb" />
      <div className="video-card-skeleton__body">
        <span className="video-card-skeleton__avatar" />
        <div className="video-card-skeleton__text">
          <span className="video-card-skeleton__line video-card-skeleton__line--wide" />
          <span className="video-card-skeleton__line" />
        </div>
      </div>
    </div>
  )
}

export default VideoCardSkeleton
