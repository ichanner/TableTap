'use client'

import {useCallback, useEffect, useReducer, useRef, useState} from 'react'
import SocketProvider from '../../../components/SocketProvider'
import ConnectionStatus from '../../../components/ConnectionStatus'
import {useSocket, useSocketEvent, useSocketRefresh} from '../../../hooks/useSocket'
import {api} from '../../../lib/api'
import {
  cartCount,
  cartReducer,
  cartTotal,
  formatMoney,
  newestFirst,
  toOrderPayload,
  upsertById
} from '../../../lib/diner'
import MenuBrowser from '../../../components/diner/MenuBrowser'
import ItemModal from '../../../components/diner/ItemModal'
import CartView from '../../../components/diner/CartView'
import OrdersView from '../../../components/diner/OrdersView'
import styles from '../../../components/diner/diner.module.css'

const idleRequests = {call_server: 'idle', request_bill: 'idle'}

export default function DinerApp({token, initialMenu}) {
  return (
    <SocketProvider type="diner" token={token} visit={initialMenu.table.visit}>
      <Diner token={token} initialMenu={initialMenu} />
    </SocketProvider>
  )
}

function Diner({token, initialMenu}) {
  const {status} = useSocket()
  const [menu, setMenu] = useState(initialMenu)
  const [orders, setOrders] = useState([])
  const [savedCart, dispatch] = useReducer(cartReducer, [])
  const cart = savedCart.map(line => {
    const item = menu.items.find(item => item._id === line.menuItemId)
    if (!item || item.price === line.unitPriceCents) return line
    return {...line, unitPriceCents: item.price}
  })
  const priceChanged = cart.some((line, i) => line.unitPriceCents !== savedCart[i].unitPriceCents)
  const [cartLoaded, setCartLoaded] = useState(false)
  const [tab, setTab] = useState('menu')
  const [selected, setSelected] = useState(null)
  const [placing, setPlacing] = useState(false)
  const [orderError, setOrderError] = useState('')
  const [notice, setNotice] = useState('')
  const [requests, setRequests] = useState(idleRequests)
  const [requestError, setRequestError] = useState('')
  const noticeTimer = useRef(null)

  const visit = initialMenu.table.visit
  const storageKey = `tabletap:cart:${token}`
  const pending = useRef(null)
  const [closed, setClosed] = useState(false)

  // The cart lives in sessionStorage so a page refresh does not lose it.
  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(storageKey))
      if (saved?.visit === visit) {
        pending.current = saved.pending
        dispatch({type: 'hydrate', lines: saved.lines})
      }
    }
    catch {
      dispatch({type: 'hydrate', lines: []})
    }
    setCartLoaded(true)
  }, [storageKey, visit])

  useEffect(() => {
    if (!cartLoaded) return
    try {
      sessionStorage.setItem(storageKey, JSON.stringify({visit, lines: savedCart, pending: pending.current}))
    }
    catch {}
  }, [savedCart, cartLoaded, storageKey, visit])

  useEffect(() => () => clearTimeout(noticeTimer.current), [])

  function flash(message) {
    setNotice(message)
    clearTimeout(noticeTimer.current)
    noticeTimer.current = setTimeout(() => setNotice(''), 4000)
  }

  // Re-syncs the menu and this diner's orders; runs on every (re)connect so
  // nothing is missed while the phone was offline.
  const refresh = useCallback(async () => {
    try {
      const data = await api(`/api/diner/menu?token=${encodeURIComponent(token)}`)
      if (data.table.visit !== visit) {
        setClosed(true)
        return
      }
      if (pending.current && data.openOrders.some(order => order.requestId === pending.current.id)) {
        pending.current = null
        dispatch({type: 'clear'})
        setTab('orders')
      }
      setMenu({
        restaurant: data.restaurant,
        table: data.table,
        categories: data.categories,
        items: data.items
      })
      setOrders(data.openOrders)
      const restored = {...idleRequests}
      if (data.table.status === 'bill_requested') restored.request_bill = 'acknowledged'
      for (const type of data.openRequests) restored[type] = 'open'
      setRequests(restored)
    }
    catch {
      // The connection banner already explains network problems.
    }
  }, [token, visit])

  useSocketRefresh(refresh)

  useSocketEvent('order:new', order => setOrders(current => upsertById(current, order)))
  useSocketEvent('order:updated', order => setOrders(current => upsertById(current, order)))

  useSocketEvent('menu:soldout', item => {
    setMenu(current => ({
      ...current,
      items: current.items.map(existing =>
        existing._id === item._id ? {...existing, isAvailable: item.isAvailable} : existing)
    }))
  })

  useSocketEvent('menu:updated', change => {
    setMenu(current => {
      if (change.entity === 'item') {
        if (change.action === 'deleted') {
          return {...current, items: current.items.filter(item => item._id !== change.id)}
        }
        return change.item ? {...current, items: upsertById(current.items, change.item)} : current
      }
      if (change.entity === 'category') {
        if (change.action === 'deleted') {
          return {...current, categories: current.categories.filter(c => c._id !== change.id)}
        }
        if (!change.category) return current
        const categories = upsertById(current.categories, change.category)
          .sort((a, b) => a.sortOrder - b.sortOrder)
        return {...current, categories}
      }
      return current
    })
  })

  useSocketEvent('service:request', request => {
    setRequests(current => ({...current, [request.type]: 'open'}))
  })
  useSocketEvent('service:ack', request => {
    setRequests(current => ({...current, [request.type]: 'acknowledged'}))
  })

  useEffect(() => {
    if (closed || status === 'table-closed') {
      pending.current = null
      dispatch({type: 'clear'})
    }
  }, [closed, status])

  function addToCart(line) {
    dispatch({type: 'add', line})
    setSelected(null)
    flash(`Added ${line.quantity} × ${line.name} to your cart`)
  }

  async function placeOrder() {
    if (placing || !cart.length || status !== 'connected') return
    if (priceChanged) {
      dispatch({type: 'hydrate', lines: cart})
      setOrderError('')
      return
    }
    setPlacing(true)
    setOrderError('')
    try {
      const items = toOrderPayload(cart)
      const contents = JSON.stringify(items)
      if (pending.current?.contents !== contents) {
        const id = crypto.getRandomValues(new Uint32Array(4)).join('-')
        pending.current = {id, contents}
      }
      try {
        sessionStorage.setItem(storageKey, JSON.stringify({visit, lines: cart, pending: pending.current}))
      }
      catch {}
      const result = await api('/api/diner/orders', {
        method: 'POST',
        body: {token, visit, requestId: pending.current.id, items}
      })
      pending.current = null
      setOrders(current => upsertById(current, result.order))
      dispatch({type: 'clear'})
      setTab('orders')
      flash('Order sent to the kitchen')
    }
    catch (failure) {
      setOrderError(failure.message)
      if (failure.status === 409) await refresh()
    }
    finally {
      setPlacing(false)
    }
  }

  async function sendRequest(type) {
    setRequestError('')
    setRequests(current => ({...current, [type]: 'sending'}))
    try {
      const {request} = await api('/api/diner/requests', {method: 'POST', body: {token, visit, type}})
      setRequests(current => current[type] === 'acknowledged'
        ? current
        : {...current, [type]: request.status})
    }
    catch (failure) {
      setRequests(current => ({...current, [type]: 'idle'}))
      setRequestError(failure.message)
    }
  }

  if (closed || status === 'table-closed') {
    return (
      <main className={styles.message}>
        <h1>Thank you for dining with us</h1>
        <p>This table has been closed. Scan the QR code again if you would like to order more.</p>
      </main>
    )
  }

  const {restaurant, table} = menu
  const currency = restaurant.currency
  const count = cartCount(cart)
  const activeOrders = orders.filter(order => order.status !== 'served').length

  return (
    <div className={styles.app}>
      <header className={styles.header}>
        <div>
          <h1>{restaurant.name}</h1>
          <p>Table {table.tableNumber}</p>
        </div>
      </header>

      <ConnectionStatus />

      {notice && <p className={styles.notice} role="status">{notice}</p>}

      <main className={styles.content}>
        {tab === 'menu' && (
          <MenuBrowser
            categories={menu.categories}
            items={menu.items}
            currency={currency}
            onSelect={setSelected}
          />
        )}
        {tab === 'cart' && (
          <CartView
            lines={cart}
            items={menu.items}
            currency={currency}
            placing={placing}
            offline={status !== 'connected'}
            priceChanged={priceChanged}
            error={orderError}
            onQuantity={(key, quantity) => dispatch({type: 'quantity', key, quantity})}
            onRemove={key => dispatch({type: 'remove', key})}
            onSubmit={placeOrder}
            onBrowse={() => setTab('menu')}
          />
        )}
        {tab === 'orders' && (
          <OrdersView
            orders={newestFirst(orders)}
            currency={currency}
            requests={requests}
            requestError={requestError}
            onRequest={sendRequest}
            onBrowse={() => setTab('menu')}
          />
        )}
      </main>

      {tab === 'menu' && count > 0 && (
        <button type="button" className={styles.cartBar} onClick={() => setTab('cart')}>
          <span>View cart ({count})</span>
          <span>{formatMoney(cartTotal(cart), currency)}</span>
        </button>
      )}

      <nav className={styles.tabs} aria-label="Sections">
        <button type="button" aria-current={tab === 'menu' ? 'page' : undefined}
          onClick={() => setTab('menu')}>Menu</button>
        <button type="button" aria-current={tab === 'cart' ? 'page' : undefined}
          onClick={() => setTab('cart')}>
          Cart{count > 0 && <span className={styles.badge}>{count}</span>}
        </button>
        <button type="button" aria-current={tab === 'orders' ? 'page' : undefined}
          onClick={() => setTab('orders')}>
          Orders{activeOrders > 0 && <span className={styles.badge}>{activeOrders}</span>}
        </button>
      </nav>

      {selected && (
        <ItemModal
          item={menu.items.find(item => item._id === selected._id) || selected}
          currency={currency}
          onClose={() => setSelected(null)}
          onAdd={addToCart}
        />
      )}
    </div>
  )
}
