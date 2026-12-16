export const ORDER_STEPS = ['received', 'preparing', 'ready', 'served']

export const STATUS_LABELS = {
  received: 'Received',
  preparing: 'Preparing',
  ready: 'Ready',
  served: 'Served'
}

export const MAX_NOTE_LENGTH = 200
export const MAX_QUANTITY = 99
export const MAX_CART_LINES = 50

export function formatMoney(cents, currency = 'USD') {
  const amount = Number.isFinite(cents) ? cents / 100 : 0
  try {
    return new Intl.NumberFormat('en-US', {style: 'currency', currency}).format(amount)
  }
  catch {
    return `$${amount.toFixed(2)}`
  }
}

export function tagLabel(tag) {
  return String(tag).replace(/[-_]/g, ' ').replace(/^./, letter => letter.toUpperCase())
}

export function imageSrc(url) {
  if (!url) return null
  if (/^https?:\/\//.test(url)) return url
  const base = (process.env.NEXT_PUBLIC_API_URL || '').replace(/\/$/, '')
  return `${base}${url}`
}

// ---- cart ------------------------------------------------------------------

export function lineKey({menuItemId, modifiers, notes}) {
  return JSON.stringify([menuItemId, modifiers.map(mod => [mod.name, mod.option]), notes])
}

export function cartReducer(state, action) {
  switch (action.type) {
    case 'hydrate':
      return Array.isArray(action.lines) ? action.lines : []
    case 'add': {
      const key = lineKey(action.line)
      const existing = state.find(line => line.key === key)
      if (existing) {
        return state.map(line => line.key === key
          ? {...line, quantity: Math.min(MAX_QUANTITY, line.quantity + action.line.quantity)}
          : line)
      }
      return [...state, {...action.line, key}]
    }
    case 'quantity':
      return state.map(line => line.key === action.key
        ? {...line, quantity: Math.max(1, Math.min(MAX_QUANTITY, action.quantity))}
        : line)
    case 'remove':
      return state.filter(line => line.key !== action.key)
    case 'clear':
      return []
    default:
      return state
  }
}

export const cartCount = lines => lines.reduce((sum, line) => sum + line.quantity, 0)
export const cartTotal = lines =>
  lines.reduce((sum, line) => sum + line.unitPriceCents * line.quantity, 0)

export function toOrderPayload(lines) {
  return lines.map(line => ({
    menuItemId: line.menuItemId,
    expectedPrice: line.unitPriceCents,
    quantity: line.quantity,
    modifiers: line.modifiers,
    notes: line.notes
  }))
}

// ---- live state helpers ----------------------------------------------------

export function upsertById(list, entry) {
  const found = list.some(existing => existing._id === entry._id)
  return found
    ? list.map(existing => existing._id === entry._id ? {...existing, ...entry} : existing)
    : [...list, entry]
}

export function newestFirst(orders) {
  return [...orders].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
}
