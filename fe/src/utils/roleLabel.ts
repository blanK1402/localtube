import type { MessageKey } from '../i18n'
import type { Role } from '../types/user'

const ROLE_LABELS: Record<Role, MessageKey> = {
  admin: 'users.roleAdmin',
  user: 'users.roleUser',
}

/** The text key of a role's name. */
export function roleLabel(role: Role): MessageKey {
  return ROLE_LABELS[role]
}
