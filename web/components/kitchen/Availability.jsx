'use client'

import {useCallback, useEffect, useRef, useState} from 'react'
import {api} from '../../lib/api'
import {useSocket, useSocketEvent, useSocketRefresh} from '../../hooks/useSocket'
import styles from './kitchen.module.css'

export default function Availability() {
  const {status} = useSocket()
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState('')
  const request = useRef(0)
  const changes = useRef(0)

  const loadMenu = useCallback(async function loadMenu() {
    const id = ++request.current
    const version = changes.current
    setLoading(true)
    setError('')
    try {
      const menu = await api('/api/menu-items')
      if (id !== request.current) return
      if (version !== changes.current) {
        await loadMenu()
        return
      }
      setItems(menu.items)
    }
    catch (failure) {
      if (id === request.current) setError(failure.message)
    }
    finally {
      if (id === request.current) setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadMenu()
    return () => { request.current++ }
  }, [loadMenu])
  useSocketRefresh(loadMenu)

  function updateItem(item) {
    changes.current++
    setItems(current => current.map(existing => existing._id === item._id ? item : existing))
  }

  useSocketEvent('menu:soldout', updateItem)
  useSocketEvent('menu:updated', change => {
    if (change.entity === 'item') loadMenu()
  })

  async function toggle(item) {
    if (busy || status !== 'connected') return
    setBusy(item._id)
    setError('')
    try {
      await api(`/api/menu-items/${item._id}/availability`, {
        method: 'PATCH', body: {isAvailable: !item.isAvailable}
      })
      await loadMenu()
    }
    catch (failure) {
      setError(`${item.name}: ${failure.message}`)
    }
    finally {
      setBusy(null)
    }
  }

  return (
    <section className={styles.availability} aria-labelledby="availability-title">
      <div className={styles.ticketHead}>
        <h2 id="availability-title">Menu availability</h2>
        <button type="button" onClick={loadMenu} disabled={loading || busy !== null}>Refresh menu</button>
      </div>
      {error && <p className={styles.error} role="alert">{error}</p>}
      {loading && <p role="status">Loading menu...</p>}
      {!loading && !error && items.length === 0 && <p>No menu items yet.</p>}
      <ul className={styles.menu}>
        {[...items].sort((a, b) => a.name.localeCompare(b.name)).map(item => (
          <li key={item._id}>
            <span>{item.name} <small>{item.isAvailable ? 'Available' : 'Sold out'}</small></span>
            <button type="button" disabled={busy !== null || loading || status !== 'connected'}
              aria-label={`${item.isAvailable ? 'Mark sold out' : 'Restock'}: ${item.name}`}
              onClick={() => toggle(item)}>
              {busy === item._id ? 'Saving...' : item.isAvailable ? 'Mark sold out' : 'Restock'}
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
