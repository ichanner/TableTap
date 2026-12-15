'use client'

import {useCallback, useEffect, useState} from 'react'
import AdminShell from '../../../components/admin/AdminShell'
import styles from '../../../components/admin/admin.module.css'
import {useSocket} from '../../../hooks/useSocket'
import {api} from '../../../lib/api'

function StaffManagerContent() {
  const {user} = useSocket()
  const [staff, setStaff] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState('server')

  const loadStaff = useCallback(async () => {
    if (!user) return
    try {
      setError('')
      const data = await api('/api/staff')
      setStaff(data.staff || [])
    } catch (err) {
      setError(err.message || 'Could not load staff accounts')
    } finally {
      setLoading(false)
    }
  }, [user])

  useEffect(() => {
    loadStaff()
  }, [loadStaff])

  const handleCreate = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await api('/api/staff', {
        method: 'POST',
        body: {name, email, password, role}
      })
      setName('')
      setEmail('')
      setPassword('')
      await loadStaff()
    } catch (err) {
      setError(err.message || 'Could not create staff account')
    } finally {
      setBusy(false)
    }
  }

  const handleRoleChange = async (member, newRole) => {
    setBusy(true)
    setError('')
    try {
      await api(`/api/staff/${member._id}/role`, {
        method: 'PATCH',
        body: {role: newRole}
      })
      await loadStaff()
    } catch (err) {
      setError(err.message || 'Could not update role')
    } finally {
      setBusy(false)
    }
  }

  const handleToggleActive = async (member) => {
    const nextActive = !member.isActive
    if (!nextActive && !window.confirm(`Disable account for ${member.email}?`)) {
      return
    }
    setBusy(true)
    setError('')
    try {
      await api(`/api/staff/${member._id}/status`, {
        method: 'PATCH',
        body: {isActive: nextActive}
      })
      await loadStaff()
    } catch (err) {
      setError(err.message || 'Could not update account status')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      {error && <div className={styles.errorBox} role="alert">{error}</div>}

      <section className={styles.panel}>
        <h2 className={styles.panelTitle}>Create Staff Account</h2>
        <form onSubmit={handleCreate} className={styles.formRow}>
          <div className={styles.field}>
            <label htmlFor="staff-name">Name</label>
            <input
              id="staff-name"
              className={styles.input}
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>
          <div className={styles.field}>
            <label htmlFor="staff-email">Email</label>
            <input
              id="staff-email"
              type="email"
              className={styles.input}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>
          <div className={styles.field}>
            <label htmlFor="staff-pass">Password (min 6 chars)</label>
            <input
              id="staff-pass"
              type="password"
              minLength={6}
              className={styles.input}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>
          <div className={styles.field} style={{maxWidth: 140}}>
            <label htmlFor="staff-role">Role</label>
            <select
              id="staff-role"
              className={styles.input}
              value={role}
              onChange={(e) => setRole(e.target.value)}
            >
              <option value="server">server</option>
              <option value="kitchen">kitchen</option>
              <option value="manager">manager</option>
            </select>
          </div>
          <button type="submit" className={`${styles.btn} ${styles.btnPrimary}`} disabled={busy}>
            Create Account
          </button>
        </form>
      </section>

      <section className={styles.panel}>
        <h2 className={styles.panelTitle}>Staff Accounts ({staff.length})</h2>
        {loading ? (
          <p className={styles.empty}>Loading staff...</p>
        ) : staff.length === 0 ? (
          <p className={styles.empty}>No staff accounts found.</p>
        ) : (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {staff.map((member) => {
                  const isSelf = user?._id === member._id
                  return (
                    <tr key={member._id}>
                      <td><strong>{member.name}</strong></td>
                      <td>{member.email}</td>
                      <td>
                        <select
                          aria-label={`Role for ${member.email}`}
                          className={styles.input}
                          value={member.role}
                          disabled={busy || isSelf}
                          onChange={(e) => handleRoleChange(member, e.target.value)}
                        >
                          <option value="server">server</option>
                          <option value="kitchen">kitchen</option>
                          <option value="manager">manager</option>
                        </select>
                      </td>
                      <td>{member.isActive ? 'Active' : 'Disabled'}</td>
                      <td>
                        <button
                          type="button"
                          className={`${styles.btn} ${member.isActive ? styles.btnDanger : ''}`}
                          disabled={busy || isSelf}
                          onClick={() => handleToggleActive(member)}
                        >
                          {member.isActive ? 'Disable' : 'Enable'}
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  )
}

export default function AdminStaffPage() {
  return (
    <AdminShell title="Staff Management">
      <StaffManagerContent />
    </AdminShell>
  )
}
