import { Download, Settings, SlidersHorizontal, Tv, UserCog, type LucideIcon } from 'lucide-react'

import type { MessageKey } from '../i18n'

export type BackOfficeGroup = 'downloads' | 'content' | 'admin'

export interface BackOfficeItem {
  to: string
  label: MessageKey
  Icon: LucideIcon
  /** Which section of the side column the entry is in. */
  group: BackOfficeGroup
}

/**
 * The administrator's entries, in the order of the work: the downloads, fetch content, manage it, then administer the app. The side column
 * shows them all; the phone shows them in the menu page.
 */
export const BACK_OFFICE: BackOfficeItem[] = [
  { to: '/downloads', label: 'downloads.youtube', Icon: Download, group: 'downloads' },
  { to: '/channels', label: 'nav.channels', Icon: Tv, group: 'content' },
  { to: '/management', label: 'management.title', Icon: SlidersHorizontal, group: 'content' },
  { to: '/users', label: 'nav.users', Icon: UserCog, group: 'admin' },
  { to: '/settings', label: 'nav.settings', Icon: Settings, group: 'admin' },
]

/** The entries an account sees: all of them for an administrator, none for a user. */
export function backOfficeFor(isAdmin: boolean): BackOfficeItem[] {
  return isAdmin ? BACK_OFFICE : []
}
