import { useEffect, useState, type FormEvent, type InputHTMLAttributes } from 'react'
import { Eye, EyeOff } from 'lucide-react'

import AppLogo from '../components/AppLogo'
import Button from '../components/Button'
import StatusMessage from '../components/StatusMessage'
import TextInput from '../components/TextInput'
import UserAvatar from '../components/UserAvatar'
import { useUser } from '../context/useUser'
import { ApiError } from '../services/api'
import { usePreferences } from '../preferences/usePreferences'
import { PASSWORD_MIN_LENGTH, type AccountSummary } from '../types/user'
import './LoginPage.css'

/** A text box with its label above. A password has "Show" on the label's right, like the usual sign-in forms. */
function Field({ id, label, type, ...input }: InputHTMLAttributes<HTMLInputElement> & { id: string; label: string }) {
  const { t } = usePreferences()
  const [shown, setShown] = useState(false)
  const isPassword = type === 'password'
  return (
    <div className="login__field">
      <label htmlFor={id} className="login__label">{label}</label>
      <div className="login__input">
        <TextInput id={id} type={isPassword && shown ? 'text' : type} {...input} />
        {isPassword && (
          <button
            type="button"
            className="login__reveal"
            aria-pressed={shown}
            aria-label={shown ? t('login.hidePassword') : t('login.showPassword')}
            onClick={() => setShown((value) => !value)}
          >
            {shown ? <EyeOff size={18} strokeWidth={1.75} aria-hidden="true" /> : <Eye size={18} strokeWidth={1.75} aria-hidden="true" />}
          </button>
        )}
      </div>
    </div>
  )
}

/** The screens of the sign-in: the list of accounts, one account's password, or a new account. */
type Step = { kind: 'accounts' } | { kind: 'password'; account: AccountSummary } | { kind: 'create' }

/** Seconds as m:ss, for the lock countdown. */
function formatCountdown(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

/**
 * The sign-in, shown when nobody is signed in. Styled like the rest of the app: the accounts in
 * a list, one password screen, and a button that creates an account of one's own. With no account
 * yet, the first one (an administrator) is created here.
 */
function LoginPage() {
  const { t } = usePreferences()
  const { accounts, accountsError, refreshAccounts, signIn, signUp, setInitialPassword, setupFirstAccount } = useUser()
  const [retrying, setRetrying] = useState(false)
  const [step, setStep] = useState<Step>({ kind: 'accounts' })
  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // The account the API locked after too many wrong passwords, and when it can try again.
  const [lock, setLock] = useState<{ id: number; until: number } | null>(null)
  const [now, setNow] = useState(() => Date.now())
  // The account highlighted in the list; the first one until the user picks another.
  const [pickedId, setPickedId] = useState<number | null>(null)

  const hasAccounts = accounts.length > 0
  // The accounts could not be read and none is known: not a first start, so no administrator is offered.
  const loadFailed = accountsError && !hasAccounts
  // No account yet: this screen creates the administrator.
  const firstAccount = !hasAccounts && !loadFailed
  const selected = step.kind === 'password' ? step.account : null
  // An account without a password defines one, typed twice.
  const definingPassword = selected !== null && !selected.has_password
  const creating = firstAccount || step.kind === 'create'
  const picked = accounts.find((account) => account.id === pickedId) ?? accounts[0] ?? null

  const lockLeft = lock !== null && selected?.id === lock.id ? Math.max(0, Math.ceil((lock.until - now) / 1000)) : 0
  const locked = lockLeft > 0

  // Counts down while a lock is on: one tick a second until it ends.
  useEffect(() => {
    if (lock === null) {
      return
    }
    const timer = window.setInterval(() => {
      const current = Date.now()
      setNow(current)
      if (current >= lock.until) {
        setLock(null)
      }
    }, 1000)
    return () => window.clearInterval(timer)
  }, [lock])

  const go = (next: Step) => {
    setStep(next)
    setName('')
    setPassword('')
    setConfirm('')
    setError(null)
  }

  const run = async (action: () => Promise<void>, failure: string) => {
    setBusy(true)
    setError(null)
    try {
      await action()
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 429 && selected) {
        const current = Date.now()
        setNow(current)
        setLock({ id: selected.id, until: current + (caught.retryAfter ?? 60) * 1000 })
        setError(null)
      } else {
        setError(failure)
      }
      setBusy(false)
    }
  }

  // Length and the repeated password, for a password being created. Shows the reason when it fails.
  const checkNewPassword = (): boolean => {
    if (password.length < PASSWORD_MIN_LENGTH) {
      setError(t('login.passwordShort'))
      return false
    }
    if (password !== confirm) {
      setError(t('login.passwordMismatch'))
      return false
    }
    return true
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (busy || locked) {
      return
    }
    if (firstAccount) {
      if (!name.trim() || !checkNewPassword()) {
        return
      }
      await run(() => setupFirstAccount(name.trim(), password), t('login.createFailed'))
      return
    }
    if (step.kind === 'create') {
      if (!name.trim() || !checkNewPassword()) {
        return
      }
      await run(() => signUp(name.trim(), password), t('login.createFailed'))
      return
    }
    if (!selected) {
      return
    }
    if (definingPassword) {
      if (!checkNewPassword()) {
        return
      }
      await run(() => setInitialPassword(selected.id, password), t('login.passwordFailed'))
      return
    }
    await run(() => signIn(selected.id, password), t('login.wrongPassword'))
  }

  const retry = async () => {
    setRetrying(true)
    await refreshAccounts()
    setRetrying(false)
  }

  const caption = (account: AccountSummary): string =>
    account.has_password ? t('login.captionPassword') : t('login.captionNoPassword')

  // The heading of each screen.
  let title: string
  let subtitle: string | null
  if (loadFailed) {
    title = t('login.loadFailedTitle')
    subtitle = t('login.loadFailedSubtitle')
  } else if (firstAccount) {
    title = t('login.adminTitle')
    subtitle = t('login.adminSubtitle')
  } else if (step.kind === 'create') {
    title = t('login.createTitle')
    subtitle = t('login.createSubtitle')
  } else if (selected) {
    title = definingPassword ? t('login.setPasswordTitle') : t('login.passwordTitle')
    subtitle = definingPassword ? t('login.setPasswordHint') : t('login.passwordHint')
  } else {
    title = t('login.chooseTitle')
    subtitle = t('login.chooseSubtitle')
  }

  let submitLabel: string
  if (busy) {
    submitLabel = t('login.entering')
  } else if (firstAccount) {
    submitLabel = t('login.createAdmin')
  } else if (step.kind === 'create') {
    submitLabel = t('login.createSubmit')
  } else if (definingPassword) {
    submitLabel = t('login.saveAndEnter')
  } else {
    submitLabel = t('login.signInTitle')
  }

  const formReady = creating
    ? name.trim().length > 0 && password.length > 0
    : selected !== null && password.length > 0

  const backLabel = selected !== null ? t('login.switchAccount') : t('login.back')

  return (
    <main className="login">
      <section className="login__card login__card--choose" aria-labelledby="login-title">
        <div className="login__brand">
          <AppLogo height={24} />
          <span className="login__app-name">LocalTube</span>
        </div>

        <div className="login__heading">
          <h1 id="login-title" className="login__title">{title}</h1>
          {subtitle && <p className="login__subtitle">{subtitle}</p>}
        </div>

        {selected && (
          <div className="login__chip">
            <UserAvatar name={selected.name} avatar={selected.avatar} size={32} />
            <span className="login__chip-name">{selected.name}</span>
          </div>
        )}

        {loadFailed && (
          <>
            <StatusMessage error role="alert" testId="login-load-error">{t('login.loadFailedTitle')}</StatusMessage>
            <div className="login__actions">
              <Button type="button" variant="primary" size="lg" className="login__continue" data-testid="login-retry" disabled={retrying} onClick={() => void retry()}>
                {retrying ? t('login.retrying') : t('login.retry')}
              </Button>
            </div>
          </>
        )}

        {!loadFailed && !creating && selected === null && (
          <>
            <ul className="login__accounts">
              {accounts.map((account) => (
                <li key={account.id}>
                  <button
                    type="button"
                    className="login__row"
                    aria-pressed={picked?.id === account.id}
                    onClick={() => setPickedId(account.id)}
                    onDoubleClick={() => go({ kind: 'password', account })}
                  >
                    <UserAvatar name={account.name} avatar={account.avatar} size={40} />
                    <span className="login__row-text">
                      <span className="login__row-name">{account.name}</span>
                      <span className="login__row-caption">{caption(account)}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            <div className="login__actions">
              <button type="button" className="login__secondary" data-testid="login-create" onClick={() => go({ kind: 'create' })}>
                {t('login.createAccount')}
              </button>
              {picked && (
                <Button
                  type="button"
                  variant="primary"
                  size="lg"
                  className="login__continue"
                  data-testid="login-continue"
                  onClick={() => go({ kind: 'password', account: picked })}
                >
                  {t('login.continueAs', { name: picked.name })}
                </Button>
              )}
            </div>
          </>
        )}

        {(creating || selected !== null) && (
          <form className="login__form" onSubmit={handleSubmit}>
            {creating && (
              <Field
                id="login-name"
                data-testid="login-name"
                label={t('login.nameLabel')}
                type="text"
                maxLength={128}
                autoComplete="off"
                autoFocus
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            )}
            <Field
              id="login-password"
              data-testid="login-password"
              label={t('login.passwordLabel')}
              type="password"
              maxLength={128}
              autoComplete={creating || definingPassword ? 'new-password' : 'current-password'}
              autoFocus={!creating}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
            {(creating || definingPassword) && (
              <Field
                id="login-confirm"
                data-testid="login-confirm"
                label={t('login.confirmLabel')}
                type="password"
                maxLength={128}
                autoComplete="new-password"
                value={confirm}
                onChange={(event) => setConfirm(event.target.value)}
              />
            )}
            {locked && (
              <div className="login__locked" data-testid="login-locked">
                <StatusMessage error role="alert">
                  {t('login.locked', { time: formatCountdown(lockLeft) })}
                </StatusMessage>
              </div>
            )}
            {error && <StatusMessage error role="alert" testId="login-error">{error}</StatusMessage>}
            <div className="login__actions">
              {!firstAccount && (
                <button type="button" className="login__secondary" onClick={() => go({ kind: 'accounts' })}>
                  {backLabel}
                </button>
              )}
              <Button type="submit" variant="primary" size="lg" className="login__continue" data-testid="login-submit" disabled={!formReady || busy || locked}>
                {submitLabel}
              </Button>
            </div>
          </form>
        )}
      </section>
    </main>
  )
}

export default LoginPage
