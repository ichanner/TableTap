'use client'

import Link from 'next/link'
import {usePathname} from 'next/navigation'
import {useSocket} from '../../hooks/useSocket'
import {logout} from '../../lib/api'
import ConnectionStatus from '../ConnectionStatus'
import StaffSession from '../StaffSession'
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
  const {user} = useSocket()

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
          <Link href="/kitchen" className={styles.btn}>Kitchen</Link>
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
    <StaffSession roles={['manager']}>
      <AdminInner title={title}>{children}</AdminInner>
    </StaffSession>
  )
}
