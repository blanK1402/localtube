import { useState } from 'react'

import './UserAvatar.css'

interface UserAvatarProps {
  name: string
  avatar: string | null
  /** Width and height in pixels. */
  size?: number
}

/** Round picture of a profile. */
function UserAvatar({ name, avatar, size = 32 }: UserAvatarProps) {
  const [failed, setFailed] = useState<string | null>(null)
  const style = { width: size, height: size, fontSize: Math.round(size * 0.45) }

  if (avatar && failed !== avatar) {
    return (
      <img
        className="user-avatar"
        src={avatar}
        alt={name}
        style={style}
        onError={() => setFailed(avatar)}
      />
    )
  }

  const hue = [...name].reduce((sum, char) => sum + char.charCodeAt(0), 0) % 360
  return (
    <span
      className="user-avatar user-avatar--initial"
      style={{ ...style, backgroundColor: `hsl(${hue} 45% 42%)` }}
      aria-hidden="true"
    >
      {name.charAt(0).toUpperCase()}
    </span>
  )
}

export default UserAvatar
