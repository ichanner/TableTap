'use client'

import {useSocket} from '../hooks/useSocket'

const messages = {
  connecting: 'Connecting...',
  reconnecting: 'Connection lost. Reconnecting...',
  disconnected: 'Disconnected. Reconnect to continue.',
  'signed-out': 'Please sign in or reopen your table menu.',
  'table-closed': 'This table has been closed.',
  error: 'Unable to connect.'
}

export default function ConnectionStatus() {
  const {status, error, reconnect} = useSocket()
  if (status === 'connected') return null

  return (
    <div role="status" aria-live="polite">
      <span>{messages[status]}</span>
      {error && <span> {error}</span>}
      {(status === 'error' || status === 'disconnected') && (
        <button type="button" onClick={reconnect}>Reconnect</button>
      )}
    </div>
  )
}
