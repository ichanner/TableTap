'use client'

import {useCallback, useEffect, useState} from 'react'
import AdminShell from '../../../components/admin/AdminShell'
import styles from '../../../components/admin/admin.module.css'
import {useSocket} from '../../../hooks/useSocket'
import {api} from '../../../lib/api'

const formatMoney = (cents) => `$${((cents || 0) / 100).toFixed(2)}`

function AnalyticsContent() {
  const {user} = useSocket()
  const [days, setDays] = useState(14)
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const loadAnalytics = useCallback(async () => {
    if (!user) return
    setLoading(true)
    setError('')
    try {
      const res = await api(`/api/analytics?days=${days}`)
      setData(res)
    } catch (err) {
      setError(err.message || 'Could not load analytics')
    } finally {
      setLoading(false)
    }
  }, [user, days])

  useEffect(() => {
    loadAnalytics()
  }, [loadAnalytics])

  const maxHourOrders = Math.max(1, ...(data?.busiestHours || []).map((h) => h.orderCount))

  return (
    <>
      <div className={styles.actions} style={{marginBottom: 16}}>
        <label htmlFor="days-select">Range:</label>
        <select
          id="days-select"
          className={styles.input}
          value={days}
          onChange={(e) => setDays(Number(e.target.value))}
        >
          <option value={7}>Last 7 days</option>
          <option value={14}>Last 14 days</option>
          <option value={30}>Last 30 days</option>
        </select>
        <button type="button" className={styles.btn} onClick={loadAnalytics} disabled={loading}>
          Refresh
        </button>
      </div>

      {error && <div className={styles.errorBox} role="alert">{error}</div>}

      {loading ? (
        <p className={styles.empty}>Loading analytics...</p>
      ) : !data ? null : (
        <>
          <section className={styles.kpiGrid}>
            <div className={styles.kpiCard}>
              <div className={styles.meta}>Total Orders</div>
              <div className={styles.kpiValue}>{data.summary.totalOrders}</div>
            </div>
            <div className={styles.kpiCard}>
              <div className={styles.meta}>Total Revenue</div>
              <div className={styles.kpiValue}>{formatMoney(data.summary.totalRevenueCents)}</div>
            </div>
            <div className={styles.kpiCard}>
              <div className={styles.meta}>Avg Order Value</div>
              <div className={styles.kpiValue}>{formatMoney(data.summary.averageOrderCents)}</div>
            </div>
            <div className={styles.kpiCard}>
              <div className={styles.meta}>Avg Daily Revenue</div>
              <div className={styles.kpiValue}>{formatMoney(data.summary.averageDailyRevenueCents)}</div>
            </div>
          </section>

          <section className={styles.panel}>
            <h2 className={styles.panelTitle}>Best-Selling Items</h2>
            {data.bestSellers.length === 0 ? (
              <p className={styles.empty}>No orders in this date range.</p>
            ) : (
              <div className={styles.tableWrap}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th>Item</th>
                      <th>Quantity Sold</th>
                      <th>Revenue</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.bestSellers.map((row) => (
                      <tr key={row.menuItemId}>
                        <td><strong>{row.name}</strong></td>
                        <td>{row.quantitySold}</td>
                        <td>{formatMoney(row.revenueCents)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className={styles.panel}>
            <h2 className={styles.panelTitle}>Busiest Hours (UTC)</h2>
            {data.busiestHours.length === 0 ? (
              <p className={styles.empty}>No hourly activity yet.</p>
            ) : (
              <div className={styles.tableWrap}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th>Hour</th>
                      <th>Orders</th>
                      <th>Volume</th>
                      <th>Revenue</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.busiestHours.map((row) => (
                      <tr key={row.hour}>
                        <td>{String(row.hour).padStart(2, '0')}:00</td>
                        <td>{row.orderCount}</td>
                        <td>
                          <div className={styles.barTrack}>
                            <div
                              className={styles.barFill}
                              style={{width: `${Math.round((row.orderCount / maxHourOrders) * 100)}%`}}
                            />
                          </div>
                        </td>
                        <td>{formatMoney(row.revenueCents)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className={styles.panel}>
            <h2 className={styles.panelTitle}>Revenue by Day</h2>
            {data.revenueByDay.length === 0 ? (
              <p className={styles.empty}>No daily revenue recorded.</p>
            ) : (
              <div className={styles.tableWrap}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Orders</th>
                      <th>Revenue</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.revenueByDay.map((row) => (
                      <tr key={row.date}>
                        <td>{row.date}</td>
                        <td>{row.orderCount}</td>
                        <td>{formatMoney(row.revenueCents)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </>
  )
}

export default function AdminAnalyticsPage() {
  return (
    <AdminShell title="Sales Analytics">
      <AnalyticsContent />
    </AdminShell>
  )
}
