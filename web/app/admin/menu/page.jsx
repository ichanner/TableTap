'use client'

import {useCallback, useEffect, useState} from 'react'
import AdminShell from '../../../components/admin/AdminShell'
import styles from '../../../components/admin/admin.module.css'
import {useSocket, useSocketEvent, useSocketRefresh} from '../../../hooks/useSocket'
import {api} from '../../../lib/api'

const formatMoney = (cents) => `$${((cents || 0) / 100).toFixed(2)}`

function MenuManagerContent() {
  const {user} = useSocket()
  const [categories, setCategories] = useState([])
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const [catName, setCatName] = useState('')
  const [catOrder, setCatOrder] = useState('1')
  const [editingCategory, setEditingCategory] = useState(null)

  const [itemName, setItemName] = useState('')
  const [itemCategoryId, setItemCategoryId] = useState('')
  const [itemPrice, setItemPrice] = useState('12.00')
  const [itemDesc, setItemDesc] = useState('')
  const [itemTags, setItemTags] = useState('')
  const [editingItem, setEditingItem] = useState(null)

  const loadMenu = useCallback(async () => {
    if (!user) return
    try {
      setError('')
      const data = await api('/api/menu-items')
      setCategories(data.categories || [])
      setItems(data.items || [])
      if (!itemCategoryId && data.categories?.length) {
        setItemCategoryId(data.categories[0]._id)
      }
    } catch (err) {
      setError(err.message || 'Could not load menu')
    } finally {
      setLoading(false)
    }
  }, [user, itemCategoryId])

  useEffect(() => {
    loadMenu()
  }, [loadMenu])

  useSocketRefresh(loadMenu)
  useSocketEvent('menu:updated', loadMenu)
  useSocketEvent('menu:soldout', loadMenu)

  const handleAddCategory = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await api(editingCategory ? `/api/categories/${editingCategory}` : '/api/categories', {
        method: editingCategory ? 'PATCH' : 'POST',
        body: {name: catName, sortOrder: Number(catOrder) || 0}
      })
      setCatName('')
      setEditingCategory(null)
      await loadMenu()
    } catch (err) {
      setError(err.message || 'Could not create category')
    } finally {
      setBusy(false)
    }
  }

  const handleDeleteCategory = async (cat) => {
    if (!window.confirm(`Delete category "${cat.name}"?`)) return
    setBusy(true)
    setError('')
    try {
      await api(`/api/categories/${cat._id}`, {method: 'DELETE'})
      await loadMenu()
    } catch (err) {
      setError(err.message || 'Could not delete category')
    } finally {
      setBusy(false)
    }
  }

  const handleAddItem = async (e) => {
    e.preventDefault()
    const cents = Math.round(Number(itemPrice) * 100)
    if (!Number.isInteger(cents) || cents <= 0) {
      setError('Price must be greater than $0.00')
      return
    }
    setBusy(true)
    setError('')
    try {
      const dietaryTags = itemTags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
      await api(editingItem ? `/api/menu-items/${editingItem}` : '/api/menu-items', {
        method: editingItem ? 'PATCH' : 'POST',
        body: {
          categoryId: itemCategoryId,
          name: itemName,
          description: itemDesc,
          price: cents,
          dietaryTags
        }
      })
      setItemName('')
      setItemDesc('')
      setItemTags('')
      setEditingItem(null)
      await loadMenu()
    } catch (err) {
      setError(err.message || 'Could not create menu item')
    } finally {
      setBusy(false)
    }
  }

  const handleToggleAvailable = async (item) => {
    setBusy(true)
    setError('')
    try {
      await api(`/api/menu-items/${item._id}`, {
        method: 'PATCH',
        body: {isAvailable: !item.isAvailable}
      })
      await loadMenu()
    } catch (err) {
      setError(err.message || 'Could not update availability')
    } finally {
      setBusy(false)
    }
  }

  const handleDeleteItem = async (item) => {
    if (!window.confirm(`Delete menu item "${item.name}"?`)) return
    setBusy(true)
    setError('')
    try {
      await api(`/api/menu-items/${item._id}`, {method: 'DELETE'})
      await loadMenu()
    } catch (err) {
      setError(err.message || 'Could not delete menu item')
    } finally {
      setBusy(false)
    }
  }

  const handleUploadImage = async (itemId, file) => {
    if (!file) return
    setBusy(true)
    setError('')
    try {
      const form = new FormData()
      form.append('image', file)
      await api(`/api/menu-items/${itemId}/image`, {method: 'POST', body: form})
      await loadMenu()
    } catch (err) {
      setError(err.message || 'Could not upload photo')
    } finally {
      setBusy(false)
    }
  }

  const categoryMap = new Map(categories.map((c) => [c._id, c.name]))

  return (
    <>
      {error && <div className={styles.errorBox} role="alert">{error}</div>}

      <section className={styles.panel}>
        <h2 className={styles.panelTitle}>Categories ({categories.length})</h2>
        <form onSubmit={handleAddCategory} className={styles.formRow}>
          <div className={styles.field}>
            <label htmlFor="cat-name">Category Name</label>
            <input
              id="cat-name"
              className={styles.input}
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
              placeholder="e.g. Specials"
              required
            />
          </div>
          <div className={styles.field} style={{maxWidth: 120}}>
            <label htmlFor="cat-order">Sort Order</label>
            <input
              id="cat-order"
              type="number"
              className={styles.input}
              value={catOrder}
              onChange={(e) => setCatOrder(e.target.value)}
            />
          </div>
          <button type="submit" className={`${styles.btn} ${styles.btnPrimary}`} disabled={busy}>
            {editingCategory ? 'Save Category' : 'Add Category'}
          </button>
          {editingCategory && <button type="button" className={styles.btn} disabled={busy}
            onClick={() => { setEditingCategory(null); setCatName('') }}>Cancel</button>}
        </form>

        {categories.length > 0 && (
          <div className={styles.actions} style={{marginTop: 12}}>
            {categories.map((cat) => (
              <span key={cat._id} className={styles.btn}>
                {cat.name} (#{cat.sortOrder})
                <button type="button" className={styles.btn} disabled={busy} onClick={() => {
                  setEditingCategory(cat._id)
                  setCatName(cat.name)
                  setCatOrder(String(cat.sortOrder))
                }}>Edit</button>
                <button
                  type="button"
                  onClick={() => handleDeleteCategory(cat)}
                  aria-label={`Delete ${cat.name}`}
                  style={{border: 'none', background: 'none', cursor: 'pointer', color: '#8b1e1a'}}
                >
                  &times;
                </button>
              </span>
            ))}
          </div>
        )}
      </section>

      <section className={styles.panel}>
        <h2 className={styles.panelTitle}>{editingItem ? 'Edit Menu Item' : 'Add Menu Item'}</h2>
        <form onSubmit={handleAddItem} className={styles.formRow}>
          <div className={styles.field}>
            <label htmlFor="item-name">Item Name</label>
            <input
              id="item-name"
              className={styles.input}
              value={itemName}
              onChange={(e) => setItemName(e.target.value)}
              required
            />
          </div>
          <div className={styles.field}>
            <label htmlFor="item-cat">Category</label>
            <select
              id="item-cat"
              className={styles.input}
              value={itemCategoryId}
              onChange={(e) => setItemCategoryId(e.target.value)}
              required
            >
              {categories.map((c) => (
                <option key={c._id} value={c._id}>{c.name}</option>
              ))}
            </select>
          </div>
          <div className={styles.field} style={{maxWidth: 120}}>
            <label htmlFor="item-price">Price ($)</label>
            <input
              id="item-price"
              type="number"
              step="0.01"
              min="0.01"
              className={styles.input}
              value={itemPrice}
              onChange={(e) => setItemPrice(e.target.value)}
              required
            />
          </div>
          <div className={styles.field}>
            <label htmlFor="item-tags">Dietary Tags (comma-separated)</label>
            <input
              id="item-tags"
              className={styles.input}
              value={itemTags}
              onChange={(e) => setItemTags(e.target.value)}
              placeholder="vegan, gluten-free"
            />
          </div>
          <div className={styles.field}>
            <label htmlFor="item-desc">Description</label>
            <input
              id="item-desc"
              className={styles.input}
              value={itemDesc}
              onChange={(e) => setItemDesc(e.target.value)}
            />
          </div>
          <button type="submit" className={`${styles.btn} ${styles.btnPrimary}`} disabled={busy || !categories.length}>
            {editingItem ? 'Save Item' : 'Add Item'}
          </button>
          {editingItem && <button type="button" className={styles.btn} disabled={busy} onClick={() => {
            setEditingItem(null)
            setItemName('')
            setItemDesc('')
            setItemTags('')
          }}>Cancel</button>}
        </form>
      </section>

      <section className={styles.panel}>
        <h2 className={styles.panelTitle}>Menu Items ({items.length})</h2>
        {loading ? (
          <p className={styles.empty}>Loading menu...</p>
        ) : items.length === 0 ? (
          <p className={styles.empty}>No menu items yet.</p>
        ) : (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Photo</th>
                  <th>Name</th>
                  <th>Category</th>
                  <th>Price</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item._id}>
                    <td>
                      {item.imageUrls?.thumb ? (
                        <img src={item.imageUrls.thumb} alt={item.name} className={styles.thumb} />
                      ) : (
                        <span className={styles.meta}>No photo</span>
                      )}
                    </td>
                    <td>
                      <strong>{item.name}</strong>
                      {item.dietaryTags?.length > 0 && (
                        <div className={styles.meta}>{item.dietaryTags.join(', ')}</div>
                      )}
                    </td>
                    <td>{categoryMap.get(item.categoryId) || '—'}</td>
                    <td>{formatMoney(item.price)}</td>
                    <td>{item.isAvailable ? 'Available' : 'Sold out'}</td>
                    <td>
                      <div className={styles.actions}>
                        <button type="button" className={styles.btn} disabled={busy} onClick={() => {
                          setEditingItem(item._id)
                          setItemName(item.name)
                          setItemCategoryId(item.categoryId)
                          setItemPrice((item.price / 100).toFixed(2))
                          setItemDesc(item.description || '')
                          setItemTags((item.dietaryTags || []).join(', '))
                          document.getElementById('item-name')?.focus()
                        }}>Edit</button>
                        <button
                          type="button"
                          className={styles.btn}
                          disabled={busy}
                          onClick={() => handleToggleAvailable(item)}
                        >
                          {item.isAvailable ? 'Mark Sold Out' : 'Restock'}
                        </button>
                        <label className={styles.btn}>
                          Upload Photo
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            hidden
                            onChange={(e) => handleUploadImage(item._id, e.target.files?.[0])}
                          />
                        </label>
                        <button
                          type="button"
                          className={`${styles.btn} ${styles.btnDanger}`}
                          disabled={busy}
                          onClick={() => handleDeleteItem(item)}
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  )
}

export default function AdminMenuPage() {
  return (
    <AdminShell title="Menu Management">
      <MenuManagerContent />
    </AdminShell>
  )
}
