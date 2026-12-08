import { Avatar } from './Avatar'

export type MemberOption = {
  id: string
  display_name: string
  avatar_url?: string | null
}

type MemberPickerProps = {
  options: MemberOption[]
  selected: string[]
  onChange: (ids: string[]) => void
  emptyLabel?: string
}

export function MemberPicker({
  options,
  selected,
  onChange,
  emptyLabel = 'No friends available yet.',
}: MemberPickerProps) {
  if (options.length === 0) {
    return <p className="muted small">{emptyLabel}</p>
  }

  function toggle(id: string) {
    onChange(
      selected.includes(id)
        ? selected.filter((value) => value !== id)
        : [...selected, id],
    )
  }

  return (
    <div className="member-picker">
      {options.map((option) => (
        <label key={option.id} className="member-option">
          <input
            type="checkbox"
            checked={selected.includes(option.id)}
            onChange={() => toggle(option.id)}
          />
          <Avatar name={option.display_name} url={option.avatar_url} size={30} />
          <span>{option.display_name}</span>
        </label>
      ))}
    </div>
  )
}
