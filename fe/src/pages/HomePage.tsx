import { Inbox } from 'lucide-react'
import { Fragment, memo, useEffect, useMemo } from 'react'

import EmptyState, { NoResults } from '../components/EmptyState'
import HomeFilterBar from '../components/HomeFilterBar'
import ContinueWatching from '../components/ContinueWatching'
import StatusMessage from '../components/StatusMessage'
import ShortsRail from '../components/ShortsRail'
import VideoSection from '../components/VideoSection'
import { useActiveUser } from '../context/useUser'
import { useApiResource } from '../hooks/useApiResource'
import { useCategories } from '../hooks/useCategories'
import { useDebouncedValue } from '../hooks/useDebouncedValue'
import { useFeed } from '../hooks/useFeed'
import { useInfiniteScroll } from '../hooks/useInfiniteScroll'
import { useSubscriptionVideos } from '../hooks/useSubscriptionVideos'
import { useLongColumns } from '../hooks/useMediaQuery'
import { useVideoDeletion } from '../hooks/useVideoDeletion'
import { usePersistedState } from '../hooks/usePersistedState'
import { usePreferences } from '../preferences/usePreferences'
import type { SearchMode } from '../types/search'
import type { Video } from '../types/video'
import { chunk } from '../utils/chunk'
import { feedBlocks } from '../utils/feedBlocks'
import { splitVideos } from '../utils/splitVideos'
import './HomePage.css'

/** How long the search waits after the last keystroke before asking the API. */
const SEARCH_DELAY_MS = 300
/** Rows of long videos in each block of the feed. */
const LONG_ROWS_PER_BLOCK = 3
/** New videos of the followed channels in the first row. */
const NEW_FROM_SUBSCRIPTIONS = 16
/** Long videos left in progress shown in the continue-watching row. */
const CONTINUE_LIMIT = 20
/** A row of Shorts comes after every this many blocks of long videos. */
const SHORTS_EVERY_BLOCKS = 2
/** Shorts in each row, which slides sideways. */
const SHORTS_PER_ROW = 10
/** Shorts drawn from the account's feed for those rows. */
const SHORTS_IN_FEED = 40

function isCategory(value: unknown): value is string | null {
  return value === null || typeof value === 'string'
}

interface HomePageProps {
  /** Text typed in the search bar. */
  query: string
  /** Where the text search is answered from. */
  searchMode: SearchMode
  /** Changes where the search looks; the switch is in the filters of this page. */
  /** Empties the search bar. */
  onClearSearch: () => void
  onSearchModeChange: (mode: SearchMode) => void
  /** Opens the watch page of a video. */
  onPlay: (video: Video) => void
}

/** Home page: category chips and the feed. */
function HomePage({ query, searchMode, onSearchModeChange, onClearSearch, onPlay }: HomePageProps) {
  const { t } = usePreferences()
  const user = useActiveUser()
  const debouncedQuery = useDebouncedValue(query, SEARCH_DELAY_MS)
  const [category, setCategory] = usePersistedState<string | null>('category', null, isCategory)
  const { categories } = useCategories()
  const continueWatching = useApiResource<Video[]>(
    `/users/${user.id}/watched-videos/continue?limit=${CONTINUE_LIMIT}`,
  )
  const watchAgain = useApiResource<Video[]>(
    `/users/${user.id}/watched-videos/finished?limit=${CONTINUE_LIMIT}`,
  )
  const fromSubscriptions = useSubscriptionVideos({ unwatched: true, limit: NEW_FROM_SUBSCRIPTIONS })
  const { videos, loading, loadingMore, hasMore, error, loadMore, removeVideo } = useFeed({
    query: debouncedQuery,
    category,
    mode: searchMode,
    userId: user.id,
    // Without a search, Shorts play from the Shorts tab, so the feed lists long videos only.
    format: 'video',
    // A search finds videos and Shorts.
    searchAllFormats: true,
  })

  useEffect(() => {
    if (category !== null && categories.length > 0 && !categories.includes(category)) {
      setCategory(null)
    }
  }, [category, categories, setCategory])

  const longColumns = useLongColumns()
  // Shorts have no section on the home page: they play from the Shorts tab. So no block waits
  // for them, and only long videos fill the blocks.
  // A search lists videos and Shorts: the videos in rows first, then the Shorts in rows of their own.
  // Its blocks are never held back, or a page that is mostly Shorts would show nothing.
  const searching = debouncedQuery.trim() !== ''
  const blocks = useMemo(
    () => feedBlocks(videos, longColumns * LONG_ROWS_PER_BLOCK, !hasMore || searching),
    [videos, longColumns, hasMore, searching],
  )
  const searchShortRows = useMemo(
    () => (searching ? chunk(splitVideos(videos).shortVideos, SHORTS_PER_ROW) : []),
    [videos, searching],
  )

  // The rows of Shorts: one row is as many Shorts as the page has columns for them. A row is
  // shown among the blocks, so the feed is not only long videos. Not while
  // searching or filtering (the Shorts are not filtered).
  const shortsFeed = useApiResource<Video[]>(
    `/videos/feed?user_id=${user.id}&format=short&status=ready&limit=${SHORTS_IN_FEED}`,
  )
  const shortRows = useMemo(() => chunk(shortsFeed.data ?? [], SHORTS_PER_ROW), [shortsFeed.data])

  const sentinel = useInfiniteScroll(loadMore, hasMore && !loading && !loadingMore)
  const filtered = debouncedQuery.trim() !== '' || category !== null
  const showShorts = !filtered && shortRows.length > 0
  const ready = !loading && !error
  const continueVideos = continueWatching.data ?? []
  const watchAgainVideos = watchAgain.data ?? []
  const deletion = useVideoDeletion((id) => {
    removeVideo(id)
    continueWatching.reload()
    watchAgain.reload()
  })

  return (
    <section className="home">
      <HomeFilterBar
        mode={searchMode}
        onModeChange={onSearchModeChange}
        categories={categories}
        category={category}
        onCategoryChange={setCategory}
      />

      {error && <StatusMessage error>{t('home.error')}</StatusMessage>}

      {ready && videos.length === 0 && (
        filtered ? (
          <NoResults
            query={debouncedQuery}
            clearLabel={debouncedQuery.trim() ? t('empty.clearSearch') : t('empty.clearFilters')}
            onClear={() => {
              onClearSearch()
              setCategory(null)
            }}
          />
        ) : (
          <EmptyState icon={Inbox} title={t('home.empty')} />
        )
      )}

      {loading && (
        <>
          <VideoSection videos={[]} variant="long" loading onPlay={onPlay} />
        </>
      )}

      {/* What the followed channels published and the account has not watched: YouTube's first row. */}
      {!filtered && fromSubscriptions.videos.length > 0 && (
        <ContinueWatching
          title={t('home.newFromSubscriptions')}
          videos={fromSubscriptions.videos}
          onPlay={onPlay}
          onDelete={deletion.requestDelete}
        />
      )}

      {blocks.map((block, index) => {
        const shortsRow =
          showShorts && (index + 1) % SHORTS_EVERY_BLOCKS === 0
            ? shortRows[Math.floor(index / SHORTS_EVERY_BLOCKS) % shortRows.length]
            : null
        return (
          <Fragment key={index}>
            <VideoSection videos={block} variant="long" onPlay={onPlay} onDelete={deletion.requestDelete} />
            {index === 0 && !filtered && continueVideos.length > 0 && (
              <ContinueWatching
                title={t('home.continueWatching')}
                videos={continueVideos}
                onPlay={onPlay}
                onDelete={deletion.requestDelete}
              />
            )}
            {index === 0 && !filtered && watchAgainVideos.length > 0 && (
              <ContinueWatching
                title={t('home.watchAgain')}
                videos={watchAgainVideos}
                onPlay={onPlay}
                onDelete={deletion.requestDelete}
              />
            )}
            {shortsRow && (
              <ShortsRail title={t('nav.shorts')} videos={shortsRow} onPlay={onPlay} onDelete={deletion.requestDelete} />
            )}
          </Fragment>
        )
      })}

      {searchShortRows.map((row, index) => (
        <ShortsRail key={`search-shorts-${index}`} title={t('nav.shorts')} videos={row} onPlay={onPlay} onDelete={deletion.requestDelete} />
      ))}

      {loadingMore && <VideoSection videos={[]} variant="long" loading onPlay={onPlay} />}

      <div ref={sentinel} className="home__sentinel" aria-hidden="true" />

      {ready && !hasMore && videos.length > longColumns * LONG_ROWS_PER_BLOCK && (
        <p className="home__end">{t('home.end')}</p>
      )}

      {deletion.dialog}
    </section>
  )
}

export default memo(HomePage)
