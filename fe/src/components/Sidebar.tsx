import { User } from 'lucide-react'
import { NavLink, useLocation } from 'react-router'

import { useUser } from '../context/useUser'
import { useFollowedChannels } from '../hooks/useFollowedChannels'
import { useChannelsWithNews } from '../hooks/useSubscriptionVideos'
import { usePreferences } from '../preferences/usePreferences'
import { avatarUrl } from '../utils/cacheUrl'
import { channelPagePath } from '../utils/channelUrl'
import { backOfficeFor } from './backOffice'
import UserAvatar from './UserAvatar'
import { SidebarIcon, type SidebarIconName } from './SidebarIcon'
import './Sidebar.css'

/** The icon of each administrator entry, by its path (the same entries as `BACK_OFFICE`). */
const BACK_OFFICE_ICONS: Record<string, SidebarIconName> = {
  '/downloads': 'downloads',
  '/channels': 'channels',
  '/management': 'management',
  '/users': 'users',
  '/settings': 'settings',
}

interface SidebarLinkProps {
  to: string
  end?: boolean
  label: string
  /** The YouTube-style icon, outline that fills when selected. */
  tab?: SidebarIconName
  className?: string
  /** The column is folded to its icons: the label is not drawn, so it goes in a tooltip. */
  iconOnly?: boolean
}

/** One entry of the navigation, with its YouTube-style icon. */
function SidebarLink({ to, end, label, tab, className, iconOnly = false }: SidebarLinkProps) {
  const classes = ['sidebar__item', tab && 'sidebar__item--tab', className].filter(Boolean).join(' ')
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) => (isActive ? `${classes} active` : classes)}
      title={iconOnly ? label : undefined}
    >
      <>
        {tab && (
          <span className="sidebar__icon">
            <SidebarIcon name={tab} />
          </span>
        )}
        <span className="sidebar__label">{label}</span>
      </>
    </NavLink>
  )
}

/** The pages the phone's last tab ("Tú") opens or leads to: the menu, the activity and the tools. */
const ME_PATHS = ['/menu', '/activity', '/downloads', '/channels', '/management', '/users', '/settings']

/** Followed channels listed in the column; the rest are on the activity page. */
const CHANNELS_SHOWN = 12

/**
 * The followed channels, as YouTube's column lists them: avatar, name and a dot when the channel has
 * a downloaded video the account has not watched yet. Desktop column only.
 */
function FollowedChannels() {
  const { t } = usePreferences()
  const { channels } = useFollowedChannels()
  const withNews = useChannelsWithNews()
  if (channels.length === 0) return null
  // The ones with news first, then by name, as they come.
  const sorted = [...channels].sort((a, b) => Number(withNews.has(b.channel_id)) - Number(withNews.has(a.channel_id)))
  return (
    <>
      <hr className="sidebar__divider" />
      <h2 className="sidebar__heading">{t('activity.subscriptions')}</h2>
      {sorted.slice(0, CHANNELS_SHOWN).map((channel) => (
        <NavLink
          key={channel.channel_id}
          to={channelPagePath(channel.channel_id)}
          className={({ isActive }) => (isActive ? 'sidebar__item sidebar__item--column sidebar__channel active' : 'sidebar__item sidebar__item--column sidebar__channel')}
          title={channel.name}
        >
          <UserAvatar name={channel.name} avatar={avatarUrl(channel.channel_id)} size={24} />
          <span className="sidebar__label">{channel.name}</span>
          {withNews.has(channel.channel_id) && <span className="sidebar__news" aria-label={t('subscriptions.hasNew')} />}
        </NavLink>
      ))}
      {channels.length > CHANNELS_SHOWN && (
        <SidebarLink to="/activity/subscriptions" label={t('subscriptions.allChannels')} className="sidebar__item--column sidebar__more" />
      )}
    </>
  )
}

/**
 * Navigation column on the left, next to the page; on phones, the bar at the bottom. Users get
 * the phone's entries. Administrators also get the back-office ones, in a plain list under a divider; on phones, they are in the menu page (`MenuPage`). `hidden` leaves the column out of the
 * player pages on the PC to give the video its width; the phone's bar stays.
 */
function Sidebar({ collapsed, hidden = false }: { collapsed: boolean; hidden?: boolean }) {
  const { t } = usePreferences()
  const { isAdmin } = useUser()
  const backOffice = backOfficeFor(isAdmin)
  const { pathname } = useLocation()
  const onMePages = ME_PATHS.some((root) => pathname === root || pathname.startsWith(`${root}/`))
  return (
    <aside className={['sidebar', collapsed && 'sidebar--mini', hidden && 'sidebar--hidden'].filter(Boolean).join(' ')} aria-label={t('nav.label')}>
      <SidebarLink to="/" end label={t('nav.home')} tab="home" iconOnly={collapsed} />
      <SidebarLink to="/shorts" label={t('nav.shorts')} tab="shorts" iconOnly={collapsed} />
      <SidebarLink to="/subscriptions" label={t('subscriptions.title')} tab="subscriptions" iconOnly={collapsed} />
      <hr className="sidebar__divider" />
      {!collapsed && <h2 className="sidebar__heading">{t('nav.me')}</h2>}
      <SidebarLink to="/activity/watched" label={t('activity.watched')} tab="watched" className="sidebar__item--column" iconOnly={collapsed} />
      <SidebarLink to="/activity/liked" label={t('activity.liked')} tab="liked" className="sidebar__item--column" iconOnly={collapsed} />
      <SidebarLink to="/activity/subscriptions" label={t('subscriptions.channels')} tab="channels" className="sidebar__item--column" iconOnly={collapsed} />
      {!collapsed && <FollowedChannels />}
      {backOffice.length > 0 && <hr className="sidebar__divider" />}
      {backOffice.map(({ to, label }) => (
          <SidebarLink key={to} to={to} label={t(label)} tab={BACK_OFFICE_ICONS[to]} className="sidebar__item--column" iconOnly={collapsed} />
        ))}
      {/* Phones: the last tab opens the full menu page (every entry of the column). */}
      <NavLink
        to="/menu"
        className={`sidebar__item sidebar__item--tab sidebar__item--bar${onMePages ? ' active' : ''}`}
        aria-current={onMePages ? 'page' : undefined}
      >
        <span className="sidebar__icon">
          <User className="sidebar__tab-icon" strokeWidth={1.8} aria-hidden="true" />
        </span>
        <span className="sidebar__label">{t('nav.me')}</span>
      </NavLink>
    </aside>
  )
}

export default Sidebar
