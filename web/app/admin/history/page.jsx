'use client'

import {useCallback, useEffect, useState} from 'react'
import AdminShell from '../../../components/admin/AdminShell'
import styles from '../../../components/admin/admin.module.css'
import {useSocket} from '../../../hooks/useSocket'
import {api} from '../../../lib/api'

const formatMoney = (cents) => `$${((cents || 0) / 100).toFixed(2)}`

function HistoryContent() {
  const {user} = useSocket()
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [page, setPage] = useState(1)
  const [data, setData] = useState({orders: [], total: 0, page: 1, totalPages: 1})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const loadHistory = useCallback(async () => {
    if (!user) return
    setLoading(true)
    setError('')
    try {
      const params = new URLSearchParams({page: String(page), limit: '15'})
      if (from) params.set('from', new Date(from + 'T00:00:00').toISOString())
      if (to) params.set('to', new Date(to + 'T23:59:59.999').toISOString())
      const res = await api(`/api/orders?${params.toString()}`)
      setData(res)
    } catch (err) {
      setError(err.message || 'Could not load order history')
    } finally {
      setLoading(false)
    }
  }, [user, page, from, to])

  useEffect(() => {
    loadHistory()
  }, [loadHistory])

  const handleFilter = (e) => {
    e.preventDefault()
    setPage(1)
    loadHistory()
  }

  return (
    <>
      <section className={styles.panel}>
        <h2 className={styles.panelTitle}>Filter by Date</h2>
        <form onSubmit={handleFilter} className={styles.formRow}>
          <div className={styles.field}>
            <label htmlFor="from-date">From</label>
            <input
              id="from-date"
              type="date"
              className={styles.input}
              value={from}
              onChange={(e) => {
                setFrom(e.target.value)
                setPage(1)
              }}
            />
          </div>
          <div className={styles.field}>
            <label htmlFor="to-date">To</label>
            <input
              id="to-date"
              type="date"
              className={styles.input}
              value={to}
              onChange={(e) => {
                setTo(e.target.value)
                setPage(1)
              }}
            />
          </div>
          <button
            type="button"
            className={styles.btn}
            onClick={() => {
              setFrom('')
              setTo('')
              setPage(1)
            }}
          >
            Clear
          </button>
        </form>
      </section>

      {error && <div className={styles.errorBox} role="alert">{error}</div>}

      <section className={styles.panel}>
        <h2 className={styles.panelTitle}>Orders ({data.total})</h2>
        {loading ? (
          <p className={styles.empty}>Loading orders...</p>
        ) : data.orders.length === 0 ? (
          <p className={styles.empty}>No orders match the selected dates.</p>
        ) : (
          <>
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Table</th>
                    <th>Items</th>
                    <th>Status</th>
                    <th>Total</th>
                  </tr>
                </thead>
                <tbody>
                  {data.orders.map((order) => (
                    <tr key={order._id}>
                      <td>{new Date(order.createdAt).toLocaleString()}</td>
                      <td>Table {order.tableNumber}</td>
                      <td>
                        {order.items.map((item) => `${item.quantity}x ${item.name}`).join(', ')}
                      </td>
                      <td>{order.status}</td>
                      <td>{formatMoney(order.totalCents)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className={styles.actions} style={{marginTop: 14, justifyContent: 'space-between'}}>
              <span className={styles.meta}>
                Page {data.page} of {data.totalPages}
              </span>
              <div className={styles.actions}>
                <button
                  type="button"
                  className={styles.btn}
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </button>
                <button
                  type="button"
                  className={styles.btn}
                  disabled={page >= data.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </button>
              </div>
            </div>
          </>
        )}
      </section>
    </>
  )
}

export default function AdminHistoryPage() {
  return (
    <AdminShell title="Order History">
      <HistoryContent />
    </AdminShell>
  )
}
