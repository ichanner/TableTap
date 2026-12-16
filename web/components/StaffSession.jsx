'use client'

import {useEffect, useState} from 'react'
import {useRouter} from 'next/navigation'
import {useSocket} from '../hooks/useSocket'
import {api} from '../lib/api'
import {staffHome} from '../lib/staff'
import SocketProvider from './SocketProvider'
import ConnectionStatus from './ConnectionStatus'

function SessionGate({roles, children}) {
  const router = useRouter()
  const {user, status, reconnect} = useSocket()
  const [error, setError] = useState('')
  const allowed = user && roles.includes(user.role)

  useEffect(() => {
    if (status === 'signed-out') router.replace('/login')
    else if (user && !allowed) router.replace(staffHome(user.role))
  }, [status, user, allowed, router])

  useEffect(() => {
    if (status !== 'disconnected') return
    const controller = new AbortController()
    api('/api/auth/me', {signal: controller.signal})
      .then(() => {
        if (!controller.signal.aborted) reconnect()
      })
      .catch(failure => {
        if (!controller.signal.aborted && failure.status !== 401) setError(failure.message)
      })
    return () => controller.abort()
  }, [status])

  if (!allowed) {
    return (
      <main className="staff-message">
        <h1>TableTap staff</h1>
        <p role="status">{user ? 'Opening your workspace...' : 'Checking staff session...'}</p>
        <ConnectionStatus />
        {error && <p className="staff-error" role="alert">{error}</p>}
      </main>
    )
  }

  return children
}

export default function StaffSession({roles, children}) {
  return (
    <SocketProvider type="staff">
      <SessionGate roles={roles}>{children}</SessionGate>
    </SocketProvider>
  )
}
