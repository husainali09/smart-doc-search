import { useEffect, useRef, useState } from 'react'
import { clearAllData } from '../api'

function GearIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
      <path
        d="M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1.03 1.56V21a2 2 0 1 1-4 0v-.09a1.7 1.7 0 0 0-1.11-1.56 1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-1.56-1.03H3a2 2 0 1 1 0-4h.09A1.7 1.7 0 0 0 4.6 8.9a1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.7 1.7 0 0 0 1.87.34H9a1.7 1.7 0 0 0 1-1.56V3a2 2 0 1 1 4 0v.09a1.7 1.7 0 0 0 1 1.56 1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.7 1.7 0 0 0-.34 1.87V9a1.7 1.7 0 0 0 1.56 1H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.56 1Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

// Password dialog for the admin "Clear session" action
function ClearDialog({ onClose, onCleared }) {
  const [password, setPassword] = useState('')
  const [working, setWorking] = useState(false)
  const [error, setError] = useState('')
  const input = useRef(null)

  useEffect(() => {
    input.current?.focus()
    function onKey(event) {
      if (event.key === 'Escape' && !working) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, working])

  async function submit(event) {
    event.preventDefault()
    if (!password || working) return
    setWorking(true)
    setError('')
    try {
      const result = await clearAllData(password)
      onCleared(result)
    } catch (err) {
      setError(err.message || 'Could not clear the data')
      setPassword('')
      setWorking(false)
      input.current?.focus()
    }
  }

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !working) onClose()
      }}
    >
      <form
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="clear-title"
        onSubmit={submit}
      >
        <h2 id="clear-title">Clear session</h2>
        <p>
          This deletes <strong>every uploaded document and all its passages</strong> from the
          database, for everyone using the app. It cannot be undone.
        </p>
        <label htmlFor="admin-password">Admin password</label>
        <input
          ref={input}
          id="admin-password"
          type="password"
          autoComplete="off"
          value={password}
          disabled={working}
          onChange={(event) => setPassword(event.target.value)}
        />
        {error ? (
          <p className="error" role="alert">
            {error}
          </p>
        ) : null}
        <div className="modal-actions">
          <button type="button" className="button" disabled={working} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="button danger" disabled={!password || working}>
            {working ? 'Clearing…' : 'Clear all data'}
          </button>
        </div>
      </form>
    </div>
  )
}

export default function SettingsMenu({ disabled, onCleared }) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [dialogOpen, setDialogOpen] = useState(false)
  const menu = useRef(null)

  // Close the menu when clicking anywhere else
  useEffect(() => {
    if (!menuOpen) return undefined
    function onDown(event) {
      if (!menu.current?.contains(event.target)) setMenuOpen(false)
    }
    window.addEventListener('mousedown', onDown)
    return () => window.removeEventListener('mousedown', onDown)
  }, [menuOpen])

  return (
    <div className="settings" ref={menu}>
      <button
        type="button"
        className="icon-button"
        aria-label="Settings"
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        title="Settings"
        disabled={disabled}
        onClick={() => setMenuOpen((open) => !open)}
      >
        <GearIcon />
      </button>
      {menuOpen ? (
        <div className="settings-menu" role="menu">
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setMenuOpen(false)
              setDialogOpen(true)
            }}
          >
            Clear session
            <span>Admin only · deletes all documents</span>
          </button>
        </div>
      ) : null}
      {dialogOpen ? (
        <ClearDialog
          onClose={() => setDialogOpen(false)}
          onCleared={(result) => {
            setDialogOpen(false)
            onCleared(result)
          }}
        />
      ) : null}
    </div>
  )
}
