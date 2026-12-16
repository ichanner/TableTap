'use client'

import {useEffect, useState} from 'react'
import {useRouter} from 'next/navigation'
import {api} from '../../lib/api'
import {staffHome} from '../../lib/staff'

export default function LoginPage() {
  const router = useRouter()
  const [checking, setChecking] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    api('/api/auth/me', {signal: controller.signal})
      .then(({user}) => router.replace(staffHome(user.role)))
      .catch(failure => {
        if (controller.signal.aborted) return
        if (failure.status !== 401) setError(failure.message)
        setChecking(false)
      })
    return () => controller.abort()
  }, [router])

  async function signIn(event) {
    event.preventDefault()
    if (busy) return
    const form = new FormData(event.currentTarget)
    setBusy(true)
    setError('')
    try {
      const {user} = await api('/api/auth/login', {
        method: 'POST',
        body: {email: form.get('email').trim(), password: form.get('password')}
      })
      router.replace(staffHome(user.role))
    }
    catch (failure) {
      setError(failure.message)
      setBusy(false)
    }
  }

  return (
    <main className="staff-message">
      <h1>Staff sign in</h1>
      <p>Sign in to your TableTap staff account.</p>
      {checking ? <p role="status">Checking session...</p> : (
        <form className="staff-form" onSubmit={signIn}>
          <label>
            Email
            <input name="email" type="email" autoComplete="username" required disabled={busy} />
          </label>
          <label>
            Password
            <input name="password" type="password" autoComplete="current-password" required disabled={busy} />
          </label>
          {error && <p className="staff-error" role="alert">{error}</p>}
          <button disabled={busy}>{busy ? 'Signing in...' : 'Sign in'}</button>
        </form>
      )}
    </main>
  )
}
