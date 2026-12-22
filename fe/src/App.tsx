import { lazy, Suspense, useCallback, useState } from 'react'
import { ArrowLeft, Download, PanelLeftClose, PanelLeftOpen, Search, WifiOff } from 'lucide-react'
import { Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router'

import AdminRoute from './components/AdminRoute'
import AppLogo from './components/AppLogo'
import ErrorBoundary from './components/ErrorBoundary'
import SearchBar from './components/SearchBar'
import Sidebar from './components/Sidebar'
import UserSelector from './components/UserSelector'
import ChannelPage from './pages/ChannelPage'
import CrashTestPage, { CRASH_TEST_ENABLED } from './pages/CrashTestPage'
import StatusMessage from './components/StatusMessage'
import { ACTIVITY_LISTS } from './pages/activityLists'
import MenuPage from './pages/MenuPage'
import NotFoundPage from './pages/NotFoundPage'
import ShortsPage from './pages/ShortsPage'
import SubscriptionsPage from './pages/SubscriptionsPage'
import HomePage from './pages/HomePage'
import WatchRoute, { SHORTS_PATH, VIDEO_PARAM, WATCH_PATH } from './pages/WatchRoute'
import MiniPlayer from './player/MiniPlayer'
import { useMiniPlayerActions } from './player/useMiniPlayer'
import { useActiveDownloads } from './hooks/useActiveDownloads'
import { useConnectivity } from './hooks/useConnectivity'
import { usePersistedState } from './hooks/usePersistedState'
import { useUser } from './context/useUser'
import { usePreferences } from './preferences/usePreferences'
import { isSearchMode, type SearchMode } from './types/search'
import { VIDEO_FORMAT, type Video } from './types/video'
import './App.css'
import './mobile.css'

// Administrator screens are loaded when first opened: a user never downloads their code.
const ChannelsPage = lazy(() => import('./pages/ChannelsPage'))
const DownloadsPage = lazy(() => import('./pages/DownloadsPage'))
const VideoManagementPage = lazy(() => import('./pages/VideoManagementPage'))
const SettingsPage = lazy(() => import('./pages/SettingsPage'))
const UsersPage = lazy(() => import('./pages/UsersPage'))
const UserEditPage = lazy(() => import('./pages/UserEditPage'))

const HOME_PATH = '/'

const isBoolean = (value: unknown): value is boolean => typeof value === 'boolean'

function watchUrl(videoId: string): string {
  return `${WATCH_PATH}?${VIDEO_PARAM}=${encodeURIComponent(videoId)}`
}

/** Shorts play on their own page, so a Short opens there. */
function shortsUrl(videoId: string): string {
  return `${SHORTS_PATH}?${VIDEO_PARAM}=${encodeURIComponent(videoId)}`
}

function App() {
  const { t } = usePreferences()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const { close: closeMini } = useMiniPlayerActions()
  const { isAdmin } = useUser()
  const [searchOpen, setSearchOpen] = useState(false)
  const [collapsed, setCollapsed] = usePersistedState('menuCollapsed', false, isBoolean)
  const [query, setQuery] = useState('')
  const [searchMode, setSearchMode] = usePersistedState<SearchMode>(
    'searchMode',
    'offline',
    isSearchMode,
  )

  // The Shorts page is a Short full screen, so it takes the same layout as the watch page.
  const watching = pathname === WATCH_PATH || pathname === SHORTS_PATH
  const searchable = pathname === HOME_PATH
  // On a phone the search is a button that turns the header into the search field.
  const searching = searchOpen && searchable
  const downloading = useActiveDownloads(isAdmin)
  const online = useConnectivity()

  const openVideo = useCallback(
    (video: Video) => {
      closeMini()
      const url = video.format === VIDEO_FORMAT.SHORT ? shortsUrl(video.video_id) : watchUrl(video.video_id)
      navigate(url, { state: { video } })
    },
    [closeMini, navigate],
  )

  return (
    <div className={pathname === SHORTS_PATH ? 'app app--shorts' : 'app'}>
      <header
        className={['app__header', watching && 'app__header--watch', searching && 'app__header--searching'].filter(Boolean).join(' ')}
        data-testid="app-header"
      >
        <div className="app__start">
          {pathname === SHORTS_PATH && (
            <Link to={HOME_PATH} className="app__menu-button app__back" aria-label={t('app.goHome')} title={t('app.goHome')}>
              <ArrowLeft size={22} strokeWidth={1.8} aria-hidden="true" />
            </Link>
          )}
          <Link to={HOME_PATH} className="app__home" aria-label={t('app.goHome')}>
            <AppLogo height={26} />
            <span className="app__home-title">LocalTube</span>
          </Link>
          {/* Desktop: folds the sidebar to its icons and opens it again; on the pages with no sidebar it is not shown. */}
          {!watching && (
            <button
              type="button"
              className="app__menu-button"
              aria-label={t(collapsed ? 'nav.expand' : 'nav.collapse')}
              aria-expanded={!collapsed}
              title={t(collapsed ? 'nav.expand' : 'nav.collapse')}
              onClick={() => setCollapsed(!collapsed)}
            >
              {collapsed ? <PanelLeftOpen size={22} strokeWidth={1.8} aria-hidden="true" /> : <PanelLeftClose size={22} strokeWidth={1.8} aria-hidden="true" />}
            </button>
          )}
        </div>

        {searching && (
          <button
            type="button"
            className="app__search-back"
            aria-label={t('search.close')}
            onClick={() => {
              setSearchOpen(false)
              setQuery('')
            }}
          >
            <ArrowLeft size={22} strokeWidth={1.8} aria-hidden="true" />
          </button>
        )}
        {searchable && <SearchBar value={query} onChange={setQuery} autoFocus={searching} />}
        <div className="app__account">
          {!online && (
            <span className="app__offline" role="status" title={t('offline.hint')}>
              <WifiOff size={16} strokeWidth={2} aria-hidden="true" />
              <span className="app__offline-text">{t('offline.label')}</span>
            </span>
          )}
          {searchable && (
            <button type="button" className="app__search-open" aria-label={t('search.open')} onClick={() => setSearchOpen(true)}>
              <Search size={22} strokeWidth={1.8} aria-hidden="true" />
            </button>
          )}
          {isAdmin && (
            <Link
              to="/downloads"
              className={downloading ? 'app__downloads app__downloads--busy' : 'app__downloads'}
              aria-label={t(downloading ? 'topbar.downloadsActive' : 'topbar.downloads')}
              title={t(downloading ? 'topbar.downloadsActive' : 'topbar.downloads')}
            >
              <Download size={22} strokeWidth={1.8} aria-hidden="true" />
            </Link>
          )}
          <UserSelector />
        </div>
      </header>

      <div className="app__body">
        <Sidebar collapsed={collapsed} hidden={watching} />
        <main className={watching ? 'app__main app__main--watch' : 'app__main'}>
          {/* The home page stays mounted with its feed loaded, and is only hidden on the other
              pages. Minimising a video then shows a page that is ready, instead of building the
              feed again at the moment the video is dragged away. */}
          <div hidden={pathname !== HOME_PATH}>
            <HomePage
              query={query}
              searchMode={searchMode}
              onSearchModeChange={setSearchMode}
              onClearSearch={() => setQuery('')}
              onPlay={openVideo}
            />
          </div>
          <ErrorBoundary>
          <Suspense fallback={<StatusMessage role="status">{t('common.loading')}</StatusMessage>}>
            <Routes>
              <Route path={HOME_PATH} element={null} />
              <Route
                path={WATCH_PATH}
                element={<WatchRoute onPlay={openVideo} searchMode={searchMode} />}
              />
              <Route path="/menu" element={<MenuPage />} />
              <Route path="/subscriptions" element={<SubscriptionsPage onPlay={openVideo} />} />
              <Route path="/activity" element={<Navigate to={`/activity/${ACTIVITY_LISTS[0].path}`} replace />} />
              {ACTIVITY_LISTS.map((list) => (
                <Route key={list.path} path={`/activity/${list.path}`} element={list.page(openVideo)} />
              ))}
              {/* Administrator screens: a user is sent home. A channel page stays open, as on the phone. */}
              <Route path="/channels" element={<AdminRoute><ChannelsPage /></AdminRoute>} />
              <Route path="/channels/:channelId" element={<ChannelPage onPlay={openVideo} />} />
              <Route path="/downloads" element={<AdminRoute><DownloadsPage /></AdminRoute>} />
              <Route path="/management" element={<AdminRoute><VideoManagementPage /></AdminRoute>} />
              <Route path="/settings" element={<AdminRoute><SettingsPage /></AdminRoute>} />
              <Route path="/users" element={<AdminRoute><UsersPage /></AdminRoute>} />
              <Route path="/users/:userId" element={<AdminRoute><UserEditPage /></AdminRoute>} />
              <Route path={SHORTS_PATH} element={<ShortsPage onPlay={openVideo} />} />
              {CRASH_TEST_ENABLED && <Route path="/crash-test" element={<CrashTestPage />} />}
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </Suspense>
          </ErrorBoundary>
        </main>
      </div>

      {/* It decides by itself when it shows, so a change of its video redraws only the mini player. */}
      <MiniPlayer />
    </div>
  )
}

export default App
