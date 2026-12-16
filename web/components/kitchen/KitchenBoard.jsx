'use client'

import Link from 'next/link'
import {useCallback, useEffect, useRef, useState} from 'react'
import {api, logout} from '../../lib/api'
import {useSocket, useSocketEvent, useSocketRefresh} from '../../hooks/useSocket'
import ConnectionStatus from '../ConnectionStatus'
import Availability from './Availability'
import styles from './kitchen.module.css'

const nextStatus = {received: 'preparing', preparing: 'ready'}

export default function KitchenBoard() {
  const {user, status} = useSocket()
  const [orders, setOrders] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [now, setNow] = useState(null)
  const [busy, setBusy] = useState(null)
  const request = useRef(0)
  const changes = useRef(0)
  const retired = useRef(new Set())

  const loadOrders = useCallback(async function loadOrders() {
    const id = ++request.current
    const version = changes.current
    setLoading(true)
    setError('')
    try {
      const data = await api('/api/kitchen/orders')
      if (id !== request.current) return
      if (version !== changes.current) {
        await loadOrders()
        return
      }
      setOrders(data.orders.filter(order => !retired.current.has(order._id)))
    }
    catch (failure) {
      if (id === request.current) setError(failure.message)
    }
    finally {
      if (id === request.current) setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadOrders()
    setNow(Date.now())
    const timer = setInterval(() => setNow(Date.now()), 15000)
    return () => {
      clearInterval(timer)
      request.current++
    }
  }, [loadOrders])

  useSocketRefresh(loadOrders)

  function applyOrder(order) {
    changes.current++
    if (order.status === 'served' || order.status === 'closed') retired.current.add(order._id)
    setOrders(current => {
      if (retired.current.has(order._id)) return current.filter(ticket => ticket._id !== order._id)
      const existing = current.find(ticket => ticket._id === order._id)
      if (existing && new Date(existing.updatedAt) > new Date(order.updatedAt)) return current
      return existing
        ? current.map(ticket => ticket._id === order._id ? order : ticket)
        : [...current, order]
    })
  }

  useSocketEvent('order:new', applyOrder)
  useSocketEvent('order:updated', applyOrder)
  useSocketEvent('table:closed', ({tableId}) => {
    changes.current++
    orders.filter(order => order.tableId === tableId).forEach(order => retired.current.add(order._id))
    setOrders(current => current.filter(order => order.tableId !== tableId))
  })

  async function updateItem(order, item) {
    if (busy || status !== 'connected' || !nextStatus[item.status]) return
    setBusy(item._id)
    setError('')
    try {
      const result = await api(`/api/orders/${order._id}/items/${item._id}`, {
        method: 'PATCH', body: {status: nextStatus[item.status]}
      })
      applyOrder(result.order)
    }
    catch (failure) {
      setError(`Table ${order.tableNumber}, ${item.name}: ${failure.message}`)
    }
    finally {
      setBusy(null)
    }
  }

  async function signOut() {
    try {
      await logout()
    }
    catch (failure) {
      setError(failure.message)
    }
  }

  const queue = [...orders].sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt))

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <div>
          <h1>Kitchen</h1>
          <p>{user.name} · {queue.length} open tickets</p>
        </div>
        <div className={styles.actions}>
          {user.role === 'manager' && <Link href="/admin/menu">Manager</Link>}
          <button type="button" onClick={loadOrders} disabled={loading || busy !== null}>Refresh</button>
          <button type="button" onClick={signOut}>Sign out</button>
        </div>
      </header>

      <ConnectionStatus />
      {error && <p className={styles.error} role="alert">{error}</p>}
      {loading && <p role="status">Loading tickets...</p>}
      {!loading && !error && queue.length === 0 && <p>No orders waiting.</p>}

      <section className={styles.grid} aria-label="Kitchen tickets">
        {queue.map(order => {
          const minutes = now === null ? null : Math.max(0, Math.floor((now - new Date(order.createdAt)) / 60000))
          return (
            <article key={order._id} className={styles.ticket}>
              <div className={styles.ticketHead}>
                <h2>Table {order.tableNumber}</h2>
                <span>{minutes === null ? '...' : `${minutes} min`}</span>
              </div>
              <p className={styles.meta}>Ticket {order._id.slice(-6)} · {order.status}</p>
              <ul className={styles.items}>
                {order.items.map(item => (
                  <li key={item._id}>
                    <strong>{item.quantity} × {item.name}</strong>
                    {item.modifiers.length > 0 && <p className={styles.meta}>
                      {item.modifiers.map(mod => typeof mod === 'string' ? mod : `${mod.name}: ${mod.option}`).join(' · ')}
                    </p>}
                    {item.notes && <p className={styles.notes}>{item.notes}</p>}
                    <div className={styles.itemAction}>
                      <span className={styles.meta}>{item.status}</span>
                      {nextStatus[item.status] && (
                        <button type="button" disabled={busy !== null || status !== 'connected'}
                          onClick={() => updateItem(order, item)}>
                          {busy === item._id ? 'Saving...' : item.status === 'received' ? 'Start preparing' : 'Mark ready'}
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </article>
          )
        })}
      </section>
      <Availability />
    </main>
  )
}
