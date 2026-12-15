'use client'

import {useEffect, useRef, useState} from 'react'
import {MAX_NOTE_LENGTH, MAX_QUANTITY, formatMoney, imageSrc, tagLabel} from '../../lib/diner'
import styles from './diner.module.css'

export default function ItemModal({item, currency, onClose, onAdd}) {
  const dialog = useRef(null)
  const [choices, setChoices] = useState({})
  const [notes, setNotes] = useState('')
  const [quantity, setQuantity] = useState(1)

  useEffect(() => {
    const element = dialog.current
    if (element && !element.open) element.showModal()
  }, [])

  const available = item.isAvailable

  function submit(event) {
    event.preventDefault()
    if (!available) return
    const modifiers = (item.modifiers || [])
      .filter(group => choices[group.name])
      .map(group => ({name: group.name, option: choices[group.name]}))
    onAdd({
      menuItemId: item._id,
      name: item.name,
      unitPriceCents: item.price,
      quantity,
      modifiers,
      notes: notes.trim()
    })
  }

  return (
    <dialog ref={dialog} className={styles.modal} aria-labelledby="item-title"
      onClose={onClose}
      onClick={event => { if (event.target === dialog.current) onClose() }}>
      <form onSubmit={submit}>
        {item.imageUrls?.detail && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={imageSrc(item.imageUrls.detail)} alt="" className={styles.hero} />
        )}
        <div className={styles.modalBody}>
          <div className={styles.modalHead}>
            <h2 id="item-title">{item.name}</h2>
            <button type="button" className={styles.close} onClick={onClose}
              aria-label="Close">&times;</button>
          </div>
          <p className={styles.price}>{formatMoney(item.price, currency)}</p>
          {item.description && <p>{item.description}</p>}
          {(item.dietaryTags || []).length > 0 && (
            <p className={styles.tagRow}>
              {item.dietaryTags.map(tag => <span key={tag} className={styles.tag}>{tagLabel(tag)}</span>)}
            </p>
          )}

          {!available && <p className={styles.error} role="alert">This item just sold out.</p>}

          {(item.modifiers || []).map(group => (
            <fieldset key={group.name} className={styles.group}>
              <legend>{group.name}</legend>
              <label className={styles.option}>
                <input type="radio" name={group.name} checked={!choices[group.name]}
                  onChange={() => setChoices(current => ({...current, [group.name]: ''}))} />
                No preference
              </label>
              {group.options.map(option => (
                <label key={option} className={styles.option}>
                  <input type="radio" name={group.name} checked={choices[group.name] === option}
                    onChange={() => setChoices(current => ({...current, [group.name]: option}))} />
                  {option}
                </label>
              ))}
            </fieldset>
          ))}

          <label className={styles.notes}>
            <span>Special requests</span>
            <textarea value={notes} maxLength={MAX_NOTE_LENGTH} rows={3}
              placeholder="Allergies, no onions, sauce on the side…"
              onChange={event => setNotes(event.target.value)} />
            <small>{notes.length}/{MAX_NOTE_LENGTH}</small>
          </label>

          <div className={styles.modalFoot}>
            <div className={styles.stepper}>
              <button type="button" aria-label="Decrease quantity" disabled={quantity <= 1}
                onClick={() => setQuantity(value => value - 1)}>−</button>
              <output aria-live="polite">{quantity}</output>
              <button type="button" aria-label="Increase quantity" disabled={quantity >= MAX_QUANTITY}
                onClick={() => setQuantity(value => value + 1)}>+</button>
            </div>
            <button type="submit" className={styles.primary} disabled={!available}>
              Add to cart · {formatMoney(item.price * quantity, currency)}
            </button>
          </div>
        </div>
      </form>
    </dialog>
  )
}
