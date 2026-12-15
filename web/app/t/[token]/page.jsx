import DinerApp from './DinerApp'
import styles from '../../../components/diner/diner.module.css'

export const dynamic = 'force-dynamic'
export const metadata = {title: 'Menu | TableTap'}

const apiBase = (process.env.INTERNAL_API_URL ||
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000').replace(/\/$/, '')

async function loadMenu(token) {
  try {
    const response = await fetch(`${apiBase}/api/diner/menu?token=${encodeURIComponent(token)}`, {
      cache: 'no-store'
    })
    const data = await response.json().catch(() => null)
    if (!response.ok) {
      return {error: data?.error || 'This table code could not be opened.', status: response.status}
    }
    return {data}
  }
  catch {
    return {error: 'The restaurant could not be reached. Please try again in a moment.', status: 503}
  }
}

export default async function TablePage({params}) {
  const token = decodeURIComponent(params.token)
  const {data, error} = await loadMenu(token)

  if (!data) {
    return (
      <main className={styles.message}>
        <h1>We couldn&rsquo;t open this table</h1>
        <p>{error}</p>
        <p>Please scan the QR code on your table again, or ask a member of staff for help.</p>
      </main>
    )
  }

  const menu = {
    restaurant: data.restaurant,
    table: data.table,
    categories: data.categories,
    items: data.items
  }
  return <DinerApp token={token} initialMenu={menu} />
}
