'use client'

import Link from 'next/link'
import {usePathname} from 'next/navigation'
import {useSocket} from '../../hooks/useSocket'
import {logout} from '../../lib/api'
import ConnectionStatus from '../ConnectionStatus'
import SocketProvider from '../SocketProvider'
import styles from './admin.module.css'

const NAV_ITEMS = [
  {href: '/admin/menu', label: 'Menu'},
  {href: '/admin/tables', label: 'Tables & QR'},
  {href: '/admin/staff', label: 'Staff'},
  {href: '/admin/analytics', label: 'Analytics'},
  {href: '/admin/history', label: 'Order History'}
]

function AdminInner({title, children}) {
  const pathname = usePathname()
  const {user, status} = useSocket()

  if (status === 'signed-out') {
    return (
      <main className={styles.page}>
        <h1>Manager sign in required</h1>
        <p className={styles.meta}>Please sign in with a manager account to access the dashboard.</p>
        <p><Link href="/login">Go to staff login</Link></p>
      </main>
    )
  }

  if (user && user.role !== 'manager') {
    return (
      <main className={styles.page}>
        <h1>Access restricted</h1>
        <p className={styles.meta}>Only manager accounts can open the admin dashboard.</p>
        <div className={styles.actions}>
          <Link href="/floor" className={styles.btn}>Floor View</Link>
          <button type="button" className={styles.btn} onClick={logout}>Sign out</button>
        </div>
      </main>
    )
  }

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <div>
          <h1 className={styles.title}>{title}</h1>
          <p className={styles.meta}>
            {user ? `Signed in as ${user.name} (${user.role})` : 'Loading session...'}
          </p>
        </div>
        <div className={styles.actions}>
          <ConnectionStatus />
          <Link href="/floor" className={styles.btn}>Floor View</Link>
          <button type="button" className={styles.btn} onClick={logout}>Sign out</button>
        </div>
      </header>

      <nav className={styles.nav} aria-label="Admin sections">
        {NAV_ITEMS.map((item) => {
          const active = pathname === item.href
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`${styles.navLink} ${active ? styles.navLinkActive : ''}`}
            >
              {item.label}
            </Link>
          )
        })}
      </nav>

      {!user ? <p className={styles.empty}>Checking manager session...</p> : children}
    </main>
  )
}

export default function AdminShell({title, children}) {
  return (
    <SocketProvider type="staff">
      <AdminInner title={title}>{children}</AdminInner>
    </SocketProvider>
  )
}
