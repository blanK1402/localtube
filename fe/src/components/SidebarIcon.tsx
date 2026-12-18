import type { ReactNode } from 'react'

/**
 * The icons of the navigation, drawn like YouTube's: an outline that fills in when the entry is
 * selected. The filling is done in CSS (Sidebar.css): `.ico-fill` takes the current colour when its
 * entry is active, and `.ico-cut` is a detail (a play triangle, an arrow) that turns to the
 * background colour, so it reads as a cut-out in the filled shape.
 */
export type SidebarIconName =
  | 'home'
  | 'shorts'
  | 'activity'
  | 'downloads'
  | 'channels'
  | 'management'
  | 'users'
  | 'settings'
  | 'liked'
  | 'disliked'
  | 'watched'
  | 'subscriptions'

const PATHS: Record<SidebarIconName, ReactNode> = {
  home: <path className="ico-fill" d="M3.5 10.5 12 3.5l8.5 7v10h-6v-6h-5v6h-6z" />,
  shorts: (
    <>
      <rect className="ico-fill" x="6.5" y="3.5" width="11" height="17" rx="3.5" />
      <path className="ico-cut" d="M10.5 9.5v5l4-2.5z" />
    </>
  ),
  activity: (
    <>
      <path d="M7 3.8h10" />
      <rect className="ico-fill" x="3.5" y="6.5" width="17" height="13" rx="2.5" />
      <path className="ico-cut" d="M10 10.2v4.6l3.8-2.3z" />
    </>
  ),
  downloads: (
    <>
      <circle className="ico-fill" cx="12" cy="12" r="8.5" />
      <path className="ico-cut" d="M12 7.5v6.5M9.2 11.4l2.8 2.8 2.8-2.8" />
    </>
  ),
  channels: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <circle className="ico-fill" cx="12" cy="9.3" r="3" />
      <path className="ico-fill" d="M6.9 17.9c.8-2.5 2.8-3.9 5.1-3.9s4.3 1.4 5.1 3.9a8.4 8.4 0 0 1-10.2 0z" />
    </>
  ),
  management: (
    <>
      <rect className="ico-fill" x="3.5" y="5.5" width="10.5" height="13" rx="2.5" />
      <path className="ico-cut" d="M7.3 9.6v4.8l3.8-2.4z" />
      <path d="M17 8.5h3.5M17 12h3.5M17 15.5h3.5" />
    </>
  ),
  users: (
    <>
      <circle className="ico-fill" cx="9" cy="8.3" r="3.3" />
      <path className="ico-fill" d="M3 19.5c0-3.4 2.7-5.7 6-5.7s6 2.3 6 5.7z" />
      <path d="M15.2 5.4a3.3 3.3 0 0 1 0 5.9M17.6 14c2.3.6 3.4 2.5 3.4 5.5" />
    </>
  ),
  liked: (
    <>
      <rect className="ico-fill" x="3" y="11" width="4" height="8.5" rx="1" />
      <path
        className="ico-fill"
        d="M7 11l3.5-6.5c.8-1.2 2.5-.8 2.5.8V9h4.2c1.3 0 2.2 1.2 1.9 2.4l-1.4 5.6c-.2.9-1 1.5-1.9 1.5H7z"
      />
    </>
  ),
  disliked: (
    <g transform="rotate(180 12 12)">
      <rect className="ico-fill" x="3" y="11" width="4" height="8.5" rx="1" />
      <path
        className="ico-fill"
        d="M7 11l3.5-6.5c.8-1.2 2.5-.8 2.5.8V9h4.2c1.3 0 2.2 1.2 1.9 2.4l-1.4 5.6c-.2.9-1 1.5-1.9 1.5H7z"
      />
    </g>
  ),
  watched: (
    <>
      <circle className="ico-fill" cx="12" cy="12" r="8.5" />
      <path className="ico-cut" d="M12 7.5V12l3 2" />
    </>
  ),
  subscriptions: (
    <>
      <rect x="6" y="3.5" width="12" height="3" rx="1" />
      <rect className="ico-fill" x="3.5" y="7.5" width="17" height="13" rx="2.5" />
      <path className="ico-cut" d="M10 10.8v5.4l4.6-2.7z" />
    </>
  ),
  settings: (
    <path
      d="M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58a.49.49 0 0 0 .12-.61l-1.92-3.32a.488.488 0 0 0-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54a.484.484 0 0 0-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96c-.22-.08-.47 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58a.49.49 0 0 0-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6z"
    />
  ),
}

/** A navigation icon, 24px on the desktop column and 22px on the phone bar (Sidebar.css). */
export function SidebarIcon({ name }: { name: SidebarIconName }) {
  return (
    <svg
      className="sidebar__tab-icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinejoin="round"
      strokeLinecap="round"
      aria-hidden="true"
    >
      {PATHS[name]}
    </svg>
  )
}
