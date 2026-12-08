import { initials } from '../lib/format'

type AvatarProps = {
  name: string
  url?: string | null
  size?: number
}

export function Avatar({ name, url, size = 36 }: AvatarProps) {
  if (url) {
    return (
      <img
        className="avatar"
        src={url}
        alt=""
        width={size}
        height={size}
        style={{ width: size, height: size }}
      />
    )
  }

  return (
    <span
      className="avatar avatar-fallback"
      aria-hidden="true"
      style={{ width: size, height: size, fontSize: size * 0.36 }}
    >
      {initials(name)}
    </span>
  )
}
