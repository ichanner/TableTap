'use client'

import {MAX_CART_LINES, MAX_QUANTITY, cartTotal, formatMoney} from '../../lib/diner'
import styles from './diner.module.css'

export default function CartView({
  lines, items, currency, placing, offline, priceChanged, error, onQuantity, onRemove, onSubmit, onBrowse
}) {
  if (lines.length === 0) {
    return (
      <div className={styles.empty}>
        <h2>Your cart is empty</h2>
        <p>Add something from the menu and it will show up here.</p>
        <button type="button" className={styles.primary} onClick={onBrowse}>Browse the menu</button>
      </div>
    )
  }

  const status = new Map(items.map(item => [item._id, item]))
  const unavailable = lines.filter(line => {
    const current = status.get(line.menuItemId)
    return !current || !current.isAvailable
  })
  const tooMany = lines.length > MAX_CART_LINES

  return (
    <div>
      <h2 className={styles.sectionTitle}>Your cart</h2>
      <ul className={styles.lines}>
        {lines.map(line => {
          const current = status.get(line.menuItemId)
          const gone = !current || !current.isAvailable
          return (
            <li key={line.key} className={styles.line}>
              <div className={styles.lineInfo}>
                <strong>{line.name}</strong>
                {line.modifiers.length > 0 && (
                  <span className={styles.meta}>
                    {line.modifiers.map(mod => `${mod.name}: ${mod.option}`).join(' · ')}
                  </span>
                )}
                {line.notes && <span className={styles.meta}>“{line.notes}”</span>}
                {gone && <span className={styles.error}>Sold out — please remove it</span>}
              </div>
              <div className={styles.lineSide}>
                <span className={styles.price}>{formatMoney(line.unitPriceCents * line.quantity, currency)}</span>
                <div className={styles.stepper}>
                  <button type="button" aria-label={`Decrease ${line.name}`}
                    disabled={line.quantity <= 1}
                    onClick={() => onQuantity(line.key, line.quantity - 1)}>−</button>
                  <output>{line.quantity}</output>
                  <button type="button" aria-label={`Increase ${line.name}`}
                    disabled={line.quantity >= MAX_QUANTITY}
                    onClick={() => onQuantity(line.key, line.quantity + 1)}>+</button>
                </div>
                <button type="button" className={styles.link} onClick={() => onRemove(line.key)}>
                  Remove<span className={styles.srOnly}> {line.name}</span>
                </button>
              </div>
            </li>
          )
        })}
      </ul>

      <div className={styles.total}>
        <span>Total</span>
        <strong>{formatMoney(cartTotal(lines), currency)}</strong>
      </div>

      {priceChanged && <p className={styles.error} role="alert">
        A menu price changed. Check the updated total before ordering.
      </p>}
      {!priceChanged && error && <p className={styles.error} role="alert">{error}</p>}
      {tooMany && <p className={styles.error} role="alert">
        An order can have at most {MAX_CART_LINES} different items.</p>}

      <button type="button" className={`${styles.primary} ${styles.wide}`}
        disabled={offline || placing || unavailable.length > 0 || tooMany} onClick={onSubmit}>
        {placing ? 'Sending…' : priceChanged ? 'Accept updated prices' : 'Send order to the kitchen'}
      </button>
    </div>
  )
}
