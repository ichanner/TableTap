'use client'

import {ORDER_STEPS, STATUS_LABELS, formatMoney} from '../../lib/diner'
import styles from './diner.module.css'

function StatusPill({status}) {
  // `key` re-mounts the pill on a change so the highlight animation replays.
  return <span key={status} className={`${styles.pill} ${styles[`status_${status}`] || ''}`}>
    {STATUS_LABELS[status] || status}
  </span>
}

function Progress({status}) {
  const reached = ORDER_STEPS.indexOf(status)
  return (
    <ol className={styles.progress} aria-label={`Order status: ${STATUS_LABELS[status] || status}`}>
      {ORDER_STEPS.map((step, index) => (
        <li key={step} data-done={index <= reached} data-current={index === reached}>
          {STATUS_LABELS[step]}
        </li>
      ))}
    </ol>
  )
}

const requestText = {
  call_server: {
    idle: 'Call a server',
    sending: 'Calling…',
    open: 'Server called — they’re coming',
    acknowledged: 'Server is on the way'
  },
  request_bill: {
    idle: 'Request the bill',
    sending: 'Requesting…',
    open: 'Bill requested',
    acknowledged: 'Bill is on its way'
  }
}

export default function OrdersView({orders, currency, requests, requestError, onRequest, onBrowse}) {
  return (
    <div>
      <section className={styles.help} aria-label="Help">
        <h2 className={styles.sectionTitle}>Need something?</h2>
        <div className={styles.helpButtons}>
          {['call_server', 'request_bill'].map(type => {
            const state = requests[type]
            const locked = state === 'sending' || (type === 'request_bill' && state !== 'idle') ||
              (type === 'call_server' && state === 'open')
            return (
              <button key={type} type="button" className={styles.secondary}
                disabled={locked} data-state={state} onClick={() => onRequest(type)}>
                {requestText[type][state]}
              </button>
            )
          })}
        </div>
        <p className={styles.srOnly} role="status">
          {requests.call_server === 'acknowledged' && 'A server is on the way.'}
          {requests.request_bill === 'acknowledged' && 'Your bill is on its way.'}
        </p>
        {requestError && <p className={styles.error} role="alert">{requestError}</p>}
      </section>

      <h2 className={styles.sectionTitle}>Your orders</h2>
      {orders.length === 0 ? (
        <div className={styles.empty}>
          <p>You haven&rsquo;t ordered anything yet.</p>
          <button type="button" className={styles.primary} onClick={onBrowse}>Browse the menu</button>
        </div>
      ) : (
        <ul className={styles.orders}>
          {orders.map(order => (
            <li key={order._id} className={styles.order}>
              <div className={styles.orderHead}>
                <span>{new Date(order.createdAt).toLocaleTimeString([], {hour: 'numeric', minute: '2-digit'})}</span>
                <StatusPill status={order.status} />
              </div>
              <Progress status={order.status} />
              <ul className={styles.orderItems}>
                {order.items.map(item => (
                  <li key={item._id}>
                    <div>
                      <strong>{item.quantity} × {item.name}</strong>
                      {item.modifiers.length > 0 && (
                        <span className={styles.meta}>
                          {item.modifiers.map(mod => typeof mod === 'string' ? mod : `${mod.name}: ${mod.option}`).join(' · ')}
                        </span>
                      )}
                      {item.notes && <span className={styles.meta}>“{item.notes}”</span>}
                    </div>
                    <StatusPill status={item.status} />
                  </li>
                ))}
              </ul>
              <p className={styles.orderTotal}>
                Total <strong>{formatMoney(order.totalCents, currency)}</strong>
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
