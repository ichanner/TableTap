'use client'

import Link from 'next/link'
import {useCallback, useEffect, useState} from 'react'
import {useSocket, useSocketEvent, useSocketRefresh} from '../../hooks/useSocket'
import {api, logout} from '../../lib/api'
import ConnectionStatus from '../ConnectionStatus'
import styles from './floor.module.css'

const formatMoney = (cents) => `$${((cents || 0) / 100).toFixed(2)}`

export default function FloorBoard() {
  const {user, status} = useSocket()
  const [tables, setTables] = useState([])
  const [requests, setRequests] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState(null)

  const allowed = user && (user.role === 'server' || user.role === 'manager')

  const loadFloor = useCallback(async () => {
    if (!allowed) return
    try {
      setError('')
      const data = await api('/api/floor')
      setTables(data.tables || [])
      setRequests(data.requests || [])
    } catch (err) {
      setError(err.message || 'Could not load floor view')
    } finally {
      setLoading(false)
    }
  }, [allowed])

  useEffect(() => {
    if (allowed) {
      loadFloor()
    } else if (status === 'signed-out' || (user && !allowed)) {
      setLoading(false)
    }
  }, [allowed, status, user, loadFloor])

  useSocketRefresh(loadFloor)

  useSocketEvent('order:new', (order) => {
    if (!order?._id) return
    setTables((prev) =>
      prev.map((table) => {
        if (table._id !== order.tableId) return table
        const exists = table.openOrders?.some((o) => o._id === order._id)
        const openOrders = exists ? table.openOrders : [...(table.openOrders || []), order]
        return {
          ...table,
          status: table.status === 'available' ? 'occupied' : table.status,
          openOrders
        }
      })
    )
  })

  useSocketEvent('order:updated', (order) => {
    if (!order?._id) return
    setTables((prev) =>
      prev.map((table) => {
        if (table._id !== order.tableId) return table
        const existing = table.openOrders || []
        const openOrders =
          order.status === 'closed'
            ? existing.filter((o) => o._id !== order._id)
            : existing.some((o) => o._id === order._id)
              ? existing.map((o) => (o._id === order._id ? order : o))
              : [...existing, order]
        return {...table, openOrders}
      })
    )
  })

  useSocketEvent('table:closed', (payload) => {
    if (!payload?.tableId) return
    setTables((prev) =>
      prev.map((table) =>
        table._id === payload.tableId
          ? {...table, status: 'available', openOrders: []}
          : table
      )
    )
  })

  useSocketEvent('service:request', (reqItem) => {
    if (!reqItem?._id) return
    setRequests((prev) => (prev.some((r) => r._id === reqItem._id) ? prev : [...prev, reqItem]))
    if (reqItem.type === 'request_bill') {
      setTables((prev) =>
        prev.map((table) =>
          table._id === reqItem.tableId ? {...table, status: 'bill_requested'} : table
        )
      )
    }
  })

  useSocketEvent('service:ack', (reqItem) => {
    if (!reqItem?._id) return
    setRequests((prev) => prev.filter((r) => r._id !== reqItem._id))
  })

  const handleMarkServed = async (orderId) => {
    setBusyId(orderId)
    setError('')
    try {
      const {order} = await api(`/api/orders/${orderId}/served`, {method: 'PATCH'})
      setTables((prev) =>
        prev.map((table) =>
          table._id === order.tableId
            ? {
                ...table,
                openOrders: (table.openOrders || []).map((o) => (o._id === order._id ? order : o))
              }
            : table
        )
      )
    } catch (err) {
      setError(err.message || 'Could not mark order as served')
    } finally {
      setBusyId(null)
    }
  }

  const handleAckRequest = async (requestId) => {
    setBusyId(requestId)
    setError('')
    try {
      await api(`/api/requests/${requestId}/ack`, {method: 'PATCH'})
      setRequests((prev) => prev.filter((r) => r._id !== requestId))
    } catch (err) {
      setError(err.message || 'Could not acknowledge request')
    } finally {
      setBusyId(null)
    }
  }

  const handleCloseTable = async (table) => {
    if (!window.confirm(`Close Table ${table.tableNumber} and clear open orders?`)) {
      return
    }
    setBusyId(table._id)
    setError('')
    try {
      await api(`/api/tables/${table._id}/close`, {method: 'PATCH'})
      setTables((prev) =>
        prev.map((t) => (t._id === table._id ? {...t, status: 'available', openOrders: []} : t))
      )
    } catch (err) {
      setError(err.message || 'Could not close table')
    } finally {
      setBusyId(null)
    }
  }

  if (status === 'signed-out' || (!loading && !user)) {
    return (
      <main className={styles.page}>
        <h1>Staff sign in required</h1>
        <p className={styles.meta}>Sign in with a server or manager account to open the floor view.</p>
        <p><Link href="/login">Go to staff login</Link></p>
      </main>
    )
  }

  if (user && !allowed) {
    return (
      <main className={styles.page}>
        <h1>Access restricted</h1>
        <p className={styles.meta}>Only server or manager accounts can view the floor board.</p>
        <button type="button" className={styles.btn} onClick={logout}>Sign out</button>
      </main>
    )
  }

  const readyOrders = tables.flatMap((t) =>
    (t.openOrders || []).filter((o) => o.status === 'ready')
  )

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <div>
          <h1 className={styles.title}>Floor View</h1>
          <p className={styles.meta}>
            {user ? `Signed in as ${user.name} (${user.role})` : 'Loading session...'}
          </p>
        </div>
        <div className={styles.headerActions}>
          <ConnectionStatus />
          <button type="button" className={styles.btn} onClick={loadFloor} disabled={loading}>
            Refresh
          </button>
          {user?.role === 'manager' && (
            <Link href="/admin/menu" className={styles.btn}>Admin</Link>
          )}
          <button type="button" className={styles.btn} onClick={logout}>Sign out</button>
        </div>
      </header>

      {error && <div className={styles.errorBox} role="alert">{error}</div>}

      {readyOrders.length > 0 && (
        <section className={styles.alertBox} aria-live="polite">
          <strong>Food ready for pickup ({readyOrders.length}): </strong>
          {readyOrders.map((o) => `Table ${o.tableNumber}`).join(', ')}
        </section>
      )}

      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>Service Requests ({requests.length})</h2>
        {requests.length === 0 ? (
          <p className={styles.empty}>No active help or bill requests.</p>
        ) : (
          <div className={styles.requestList}>
            {requests.map((reqItem) => (
              <div key={reqItem._id} className={styles.requestCard}>
                <div>
                  <strong>Table {reqItem.tableNumber}</strong> &middot;{' '}
                  {reqItem.type === 'request_bill' ? 'Bill requested' : 'Needs server'}
                  {reqItem.note ? ` — "${reqItem.note}"` : ''}
                </div>
                <button
                  type="button"
                  className={`${styles.btn} ${styles.btnPrimary}`}
                  disabled={busyId === reqItem._id}
                  onClick={() => handleAckRequest(reqItem._id)}
                >
                  Acknowledge
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>Tables ({tables.length})</h2>
        {loading ? (
          <p className={styles.empty}>Loading tables...</p>
        ) : tables.length === 0 ? (
          <p className={styles.empty}>No tables configured yet.</p>
        ) : (
          <div className={styles.grid}>
            {tables.map((table) => (
              <article key={table._id} className={styles.tableCard}>
                <div className={styles.tableTop}>
                  <span className={styles.tableName}>Table {table.tableNumber}</span>
                  <span className={`${styles.badge} ${styles[`badge_${table.status}`] || ''}`}>
                    {table.status.replace('_', ' ')}
                  </span>
                </div>
                <div className={styles.meta}>Seats: {table.capacity}</div>

                {(table.openOrders || []).length === 0 ? (
                  <p className={styles.meta}>No open orders</p>
                ) : (
                  table.openOrders.map((order) => (
                    <div key={order._id} className={styles.orderBox}>
                      <div className={styles.orderHeader}>
                        <strong>{order.status.toUpperCase()}</strong>
                        <span>{formatMoney(order.totalCents)}</span>
                      </div>
                      <ul className={styles.itemList}>
                        {order.items.map((item) => (
                          <li key={item._id}>
                            {item.quantity}x {item.name} ({item.status})
                          </li>
                        ))}
                      </ul>
                      {order.status !== 'served' && (
                        <button
                          type="button"
                          className={`${styles.btn} ${styles.btnPrimary}`}
                          disabled={busyId === order._id}
                          onClick={() => handleMarkServed(order._id)}
                        >
                          Mark Served
                        </button>
                      )}
                    </div>
                  ))
                )}

                <div className={styles.tableActions}>
                  {(table.status !== 'available' || (table.openOrders || []).length > 0) && (
                    <button
                      type="button"
                      className={`${styles.btn} ${styles.btnSecondary}`}
                      disabled={busyId === table._id}
                      onClick={() => handleCloseTable(table)}
                    >
                      Close Table
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </main>
  )
}
