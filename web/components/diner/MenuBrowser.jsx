'use client'

import {useMemo, useState} from 'react'
import {formatMoney, imageSrc, tagLabel} from '../../lib/diner'
import styles from './diner.module.css'

export default function MenuBrowser({categories, items, currency, onSelect}) {
  const [activeTags, setActiveTags] = useState([])
  const [category, setCategory] = useState('all')

  const tags = useMemo(
    () => [...new Set(items.flatMap(item => item.dietaryTags || []))].sort(),
    [items]
  )

  const visible = items.filter(item =>
    (category === 'all' || item.categoryId === category) &&
    activeTags.every(tag => (item.dietaryTags || []).includes(tag)))

  const sections = categories
    .map(entry => ({entry, entries: visible.filter(item => item.categoryId === entry._id)}))
    .filter(section => section.entries.length > 0)

  function toggleTag(tag) {
    setActiveTags(current =>
      current.includes(tag) ? current.filter(value => value !== tag) : [...current, tag])
  }

  return (
    <div>
      <div className={styles.filterBar}>
        <div className={styles.chips} role="group" aria-label="Category">
          <button type="button" className={styles.chip} aria-pressed={category === 'all'}
            onClick={() => setCategory('all')}>All</button>
          {categories.map(entry => (
            <button key={entry._id} type="button" className={styles.chip}
              aria-pressed={category === entry._id}
              onClick={() => setCategory(entry._id)}>{entry.name}</button>
          ))}
        </div>
        {tags.length > 0 && (
          <div className={styles.chips} role="group" aria-label="Dietary filters">
            {tags.map(tag => (
              <button key={tag} type="button" className={`${styles.chip} ${styles.tagChip}`}
                aria-pressed={activeTags.includes(tag)}
                onClick={() => toggleTag(tag)}>{tagLabel(tag)}</button>
            ))}
          </div>
        )}
      </div>

      {sections.length === 0 ? (
        <div className={styles.empty}>
          <p>{items.length === 0 ? 'The menu is empty right now.' : 'Nothing matches those filters.'}</p>
          {(activeTags.length > 0 || category !== 'all') && (
            <button type="button" className={styles.secondary}
              onClick={() => { setActiveTags([]); setCategory('all') }}>Clear filters</button>
          )}
        </div>
      ) : sections.map(({entry, entries}) => (
        <section key={entry._id} aria-labelledby={`cat-${entry._id}`}>
          <h2 id={`cat-${entry._id}`} className={styles.sectionTitle}>{entry.name}</h2>
          <ul className={styles.grid}>
            {entries.map(item => (
              <li key={item._id}>
                <button type="button"
                  className={`${styles.card} ${item.isAvailable ? '' : styles.soldOut}`}
                  disabled={!item.isAvailable}
                  onClick={() => onSelect(item)}>
                  {item.imageUrls?.thumb && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={imageSrc(item.imageUrls.thumb)} alt="" loading="lazy"
                      className={styles.thumb} />
                  )}
                  <span className={styles.cardBody}>
                    <span className={styles.itemName}>{item.name}</span>
                    {item.description && <span className={styles.itemDesc}>{item.description}</span>}
                    <span className={styles.cardFoot}>
                      <span className={styles.price}>{formatMoney(item.price, currency)}</span>
                      {item.isAvailable
                        ? (item.dietaryTags || []).map(tag => (
                            <span key={tag} className={styles.tag}>{tagLabel(tag)}</span>))
                        : <span className={styles.soldBadge}>Sold out</span>}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}
