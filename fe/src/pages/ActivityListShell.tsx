import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router'

import EmptyState from '../components/EmptyState'
import PageColumn from '../components/PageColumn'
import PageHeader from '../components/PageHeader'
import StatusMessage from '../components/StatusMessage'
import TabBar from '../components/TabBar'
import type { MessageKey } from '../i18n'
import { usePreferences } from '../preferences/usePreferences'
import { ACTIVITY_LISTS } from './activityLists'
import './ActivityPage.css'

interface ActivityListShellProps {
  /** Icon shown next to the title. */
  icon: LucideIcon
  /** Items of the list; zero shows the empty message. */
  count: number
  loading: boolean
  error: boolean
  emptyMessage: MessageKey
  errorMessage: MessageKey
  children?: ReactNode
}

/** The tabs of the activity, one per list, with how many items each has. They are the lists' own addresses. */
function ActivityTabs() {
  const { t } = usePreferences()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  // The lists are a fixed array, so the hooks of their counts run in the same order every time.
  const tabs = ACTIVITY_LISTS.map((list) => ({ id: list.path, label: t(list.title), count: list.useCount() }))
  const current = ACTIVITY_LISTS.find((list) => pathname === `/activity/${list.path}`)?.path ?? ACTIVITY_LISTS[0].path
  return <TabBar idPrefix="activity" tabs={tabs} value={current} onChange={(path) => void navigate(`/activity/${path}`)} />
}

/** Page of one list of the activity: the title, the tabs, and the messages for a failure and for an empty list. */
function ActivityListShell({
  icon,
  count,
  loading,
  error,
  emptyMessage,
  errorMessage,
  children,
}: ActivityListShellProps) {
  const { t } = usePreferences()

  // An empty list shows only its message: the list's own surface and grid are not drawn around nothing.
  const empty = !loading && count === 0

  return (
    <PageColumn className="activity">
      <PageHeader title={t('activity.title')} />
      <ActivityTabs />

      {error && <StatusMessage error>{t(errorMessage)}</StatusMessage>}
      {!loading && !error && count === 0 && <EmptyState icon={icon} title={t(emptyMessage)} />}

      {!empty && children}
    </PageColumn>
  )
}

export default ActivityListShell
