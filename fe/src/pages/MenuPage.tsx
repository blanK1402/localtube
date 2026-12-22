import { Clapperboard, House, Rss, type LucideIcon } from 'lucide-react'
import { NavLink } from 'react-router'

import { backOfficeFor, type BackOfficeGroup } from '../components/backOffice'
import { useUser } from '../context/useUser'
import type { MessageKey } from '../i18n'
import { usePreferences } from '../preferences/usePreferences'
import { ACTIVITY_LISTS } from './activityLists'
import './MenuPage.css'

interface MenuEntry {
  to: string
  label: MessageKey
  Icon: LucideIcon
  end?: boolean
}

const GROUP_TITLES: Record<BackOfficeGroup, MessageKey> = {
  downloads: 'nav.group.downloads',
  content: 'nav.group.content',
  admin: 'nav.group.admin',
}

/** The phone's full menu: every entry of the side column, in sections, one tap each. */
function MenuPage() {
  const { t } = usePreferences()
  const { isAdmin } = useUser()
  const backOffice = backOfficeFor(isAdmin)

  const sections: { id: string; title: string | null; entries: MenuEntry[] }[] = [
    {
      id: 'main',
      title: null,
      entries: [
        { to: '/', label: 'nav.home', Icon: House, end: true },
        { to: '/shorts', label: 'nav.shorts', Icon: Clapperboard },
        { to: '/subscriptions', label: 'subscriptions.title', Icon: Rss },
      ],
    },
    {
      id: 'activity',
      title: t('activity.open'),
      entries: [
        { to: '/activity', label: 'activity.open', Icon: ACTIVITY_LISTS[0]?.icon ?? House, end: true },
        ...ACTIVITY_LISTS.map((list) => ({ to: `/activity/${list.path}`, label: list.title, Icon: list.icon })),
      ],
    },
    ...(['downloads', 'content', 'admin'] as const)
      .map((group) => ({
        id: group,
        title: t(GROUP_TITLES[group]),
        entries: backOffice.filter((item) => item.group === group),
      }))
      .filter((section) => section.entries.length > 0),
  ]

  return (
    <section className="menu-page">
      <h1 className="menu-page__title">{t('nav.menu')}</h1>
      {sections.map((section) => (
        <div key={section.id} className="menu-page__section">
          {section.title && <h2 className="menu-page__heading">{section.title}</h2>}
          <ul className="menu-page__list">
            {section.entries.map(({ to, label, Icon, end }) => (
              <li key={to}>
                <NavLink
                  to={to}
                  end={end}
                  className={({ isActive }) => (isActive ? 'menu-page__item menu-page__item--active' : 'menu-page__item')}
                >
                  <span className="menu-page__icon">
                    <Icon size={20} strokeWidth={1.9} aria-hidden="true" />
                  </span>
                  <span>{t(label)}</span>
                </NavLink>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  )
}

export default MenuPage
