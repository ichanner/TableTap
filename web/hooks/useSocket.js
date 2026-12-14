'use client'

import {useContext, useEffect, useRef} from 'react'
import {SocketContext} from '../components/SocketProvider'

export function useSocket() {
  const context = useContext(SocketContext)
  if (!context) throw new Error('Wrap this screen in SocketProvider')
  return context
}

export function useSocketEvent(event, handler) {
  const {socket} = useSocket()
  const latest = useRef(handler)
  latest.current = handler

  useEffect(() => {
    if (!socket) return
    const listener = data => latest.current(data)
    socket.on(event, listener)
    return () => socket.off(event, listener)
  }, [socket, event])
}

export function useSocketRefresh(refresh) {
  const {revision, status} = useSocket()
  const latest = useRef(refresh)
  latest.current = refresh

  useEffect(() => {
    if (status !== 'connected') return
    latest.current()
  }, [revision, status])
}
