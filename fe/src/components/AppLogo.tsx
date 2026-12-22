interface AppLogoProps {
  /** Height (and width) in pixels. */
  height?: number
}

/** The app's mark: a mint screen with the play button, on a green-black tile. Fixed colours: it is the brand, in either theme. */
function AppLogo({ height = 22 }: AppLogoProps) {
  return (
    <svg className="app-logo" width={height} height={height} viewBox="0 0 48 48" aria-hidden="true">
      <rect width="48" height="48" rx="11" fill="#151d1a" />
      <rect x="7" y="12.5" width="34" height="23" rx="7" fill="#3ddc97" />
      <path
        d="M20.5 18.6v10.8c0 .8.9 1.3 1.6.9l8.6-5.4c.6-.4.6-1.3 0-1.7l-8.6-5.4c-.7-.5-1.6 0-1.6.8z"
        fill="#04140c"
      />
    </svg>
  )
}

export default AppLogo
