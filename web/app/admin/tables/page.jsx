'use client'

import {useCallback, useEffect, useState} from 'react'
import AdminShell from '../../../components/admin/AdminShell'
import styles from '../../../components/admin/admin.module.css'
import {useSocket, useSocketRefresh} from '../../../hooks/useSocket'
import {api} from '../../../lib/api'

function TablesManagerContent() {
  const {user} = useSocket()
  const [tables, setTables] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const [tableNumber, setTableNumber] = useState('')
  const [capacity, setCapacity] = useState('4')

  const loadTables = useCallback(async () => {
    if (!user) return
    try {
      setError('')
      const data = await api('/api/tables')
      setTables(data.tables || [])
    } catch (err) {
      setError(err.message || 'Could not load tables')
    } finally {
      setLoading(false)
    }
  }, [user])

  useEffect(() => {
    loadTables()
  }, [loadTables])

  useSocketRefresh(loadTables)

  const handleCreate = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await api('/api/tables', {
        method: 'POST',
        body: {tableNumber, capacity: Number(capacity) || 4}
      })
      setTableNumber('')
      await loadTables()
    } catch (err) {
      setError(err.message || 'Could not create table')
    } finally {
      setBusy(false)
    }
  }

  const handleDelete = async (table) => {
    if (!window.confirm(`Delete Table ${table.tableNumber}?`)) return
    setBusy(true)
    setError('')
    try {
      await api(`/api/tables/${table._id}`, {method: 'DELETE'})
      await loadTables()
    } catch (err) {
      setError(err.message || 'Could not delete table')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      {error && <div className={styles.errorBox} role="alert">{error}</div>}

      <section className={styles.panel}>
        <h2 className={styles.panelTitle}>Add Table</h2>
        <form onSubmit={handleCreate} className={styles.formRow}>
          <div className={styles.field}>
            <label htmlFor="table-num">Table Label</label>
            <input
              id="table-num"
              className={styles.input}
              value={tableNumber}
              onChange={(e) => setTableNumber(e.target.value)}
              placeholder="e.g. T7"
              required
            />
          </div>
          <div className={styles.field} style={{maxWidth: 140}}>
            <label htmlFor="table-cap">Capacity</label>
            <input
              id="table-cap"
              type="number"
              min="1"
              className={styles.input}
              value={capacity}
              onChange={(e) => setCapacity(e.target.value)}
              required
            />
          </div>
          <button type="submit" className={`${styles.btn} ${styles.btnPrimary}`} disabled={busy}>
            Create Table
          </button>
        </form>
      </section>

      <section className={styles.panel}>
        <h2 className={styles.panelTitle}>Tables &amp; QR Codes ({tables.length})</h2>
        {loading ? (
          <p className={styles.empty}>Loading tables...</p>
        ) : tables.length === 0 ? (
          <p className={styles.empty}>No tables created yet.</p>
        ) : (
          <div className={styles.qrGrid}>
            {tables.map((table) => (
              <article key={table._id} className={styles.qrCard}>
                <strong>Table {table.tableNumber}</strong>
                <span className={styles.meta}>
                  Seats: {table.capacity} &middot; {table.status.replace('_', ' ')}
                </span>
                <img
                  src={`/api/tables/${table._id}/qr.png`}
                  alt={`QR code for Table ${table.tableNumber}`}
                  width={160}
                  height={160}
                />
                <div className={styles.actions}>
                  <a
                    href={`/api/tables/${table._id}/qr.png`}
                    download={`table-${table.tableNumber}-qr.png`}
                    className={styles.btn}
                  >
                    Download PNG
                  </a>
                  <a href={`/t/${table.token}`} target="_blank" rel="noreferrer" className={styles.btn}>
                    Open Menu
                  </a>
                  <button
                    type="button"
                    className={`${styles.btn} ${styles.btnDanger}`}
                    disabled={busy}
                    onClick={() => handleDelete(table)}
                  >
                    Delete
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </>
  )
}

export default function AdminTablesPage() {
  return (
    <AdminShell title="Tables & QR Codes">
      <TablesManagerContent />
    </AdminShell>
  )
}
