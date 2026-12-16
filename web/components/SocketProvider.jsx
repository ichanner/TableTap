'use client'

import {createContext, useEffect, useRef, useState} from 'react'
import {io} from 'socket.io-client'
import {api, logout as endSession} from '../lib/api'

export const SocketContext = createContext(null)

const socketUrl = process.env.NEXT_PUBLIC_SOCKET_URL ||
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000'

export default function SocketProvider({type = 'staff', token, visit, children}) {
  const socketRef = useRef(null)
  const [socket, setSocket] = useState(null)
  const [status, setStatus] = useState('connecting')
  const [error, setError] = useState(null)
  const [user, setUser] = useState(null)
  const [sessionId, setSessionId] = useState(null)
  const [revision, setRevision] = useState(0)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    let active = true
    let connection
    let stopped = false
    let retry

    const clearSession = () => {
      if (!active) return
      stopped = true
      controller.abort()
      connection?.disconnect()
      setSocket(null)
      setUser(null)
      setSessionId(null)
      setError(null)
      setStatus('signed-out')
    }

    const login = () => {
      if (type === 'staff') setAttempt(value => value + 1)
    }

    async function connect() {
      setSocket(null)
      setStatus('connecting')
      setError(null)
      setUser(null)
      setSessionId(null)

      try {
        let auth
        if (type === 'diner') {
          if (!token) throw new Error('A table code is required')
          const menu = await api(`/api/diner/menu?token=${encodeURIComponent(token)}`, {
            signal: controller.signal
          })
          if (!active || stopped) return
          setSessionId(menu.sessionId)
          auth = {type: 'diner', token, visit}
        }
        else if (type === 'staff') {
          const result = await api('/api/auth/me', {signal: controller.signal})
          if (!active || stopped) return
          setUser(result.user)
          auth = {type: 'staff'}
        }
        else {
          throw new Error('Unknown connection type')
        }

        connection = io(socketUrl, {auth, withCredentials: true, autoConnect: false})
        socketRef.current = connection
        setSocket(connection)

        connection.on('connect', () => {
          if (!active || stopped) return
          setStatus('connected')
          setError(null)
          setRevision(value => value + 1)
        })

        connection.on('disconnect', reason => {
          if (!active || stopped) return
          if (reason === 'io client disconnect') return
          if (reason === 'io server disconnect') {
            setUser(null)
            setSessionId(null)
            setStatus('disconnected')
            if (type === 'diner') retry = setTimeout(reconnect, 500)
          }
          else {
            setStatus('reconnecting')
          }
        })

        connection.on('connect_error', failure => {
          if (!active || stopped) return
          if (type === 'diner' && failure.message === 'Table closed') {
            setStatus('table-closed')
            return
          }
          setError(failure.message)
          if (failure.message === 'Unauthorized') {
            clearSession()
          }
          else {
            setStatus(connection.active ? 'reconnecting' : 'error')
          }
        })

        connection.on('table:closed', () => {
          if (!active || stopped || type !== 'diner') return
          setSessionId(null)
          stopped = true
          setStatus('table-closed')
          connection.disconnect()
        })

        connection.connect()
      }
      catch (failure) {
        if (!active || stopped || failure.name === 'AbortError') return
        setError(failure.message)
        setStatus('error')
      }
    }

    window.addEventListener('tabletap:login', login)
    window.addEventListener('tabletap:logout', clearSession)
    window.addEventListener('tabletap:unauthorized', clearSession)
    connect()

    return () => {
      active = false
      clearTimeout(retry)
      controller.abort()
      window.removeEventListener('tabletap:login', login)
      window.removeEventListener('tabletap:logout', clearSession)
      window.removeEventListener('tabletap:unauthorized', clearSession)
      connection?.removeAllListeners()
      connection?.disconnect()
      if (socketRef.current === connection) socketRef.current = null
    }
  }, [type, token, visit, attempt])

  function reconnect() {
    socketRef.current?.disconnect()
    setAttempt(value => value + 1)
  }

  return (
    <SocketContext.Provider value={{
      socket, status, error, user, sessionId, revision, logout: endSession, reconnect
    }}>
      {children}
    </SocketContext.Provider>
  )
}
