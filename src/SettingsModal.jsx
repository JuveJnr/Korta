import { useState, useEffect, useRef } from 'react'

export default function SettingsModal({ open, onClose }) {
  const [apiKey, setApiKey] = useState('')
  const [saved, setSaved] = useState(false)
  const inputRef = useRef(null)

  useEffect(() => {
    if (open) {
      setApiKey(localStorage.getItem('pharma_api_key') || '')
      setSaved(false)
      setTimeout(() => inputRef.current?.focus(), 50)
    }
  }, [open])

  function handleSave() {
    const trimmed = apiKey.trim()
    if (trimmed) {
      localStorage.setItem('pharma_api_key', trimmed)
    } else {
      localStorage.removeItem('pharma_api_key')
    }
    setSaved(true)
    setTimeout(() => onClose(), 600)
  }

  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center" onClick={onClose}>
      <div className="absolute inset-0 bg-black/20" />
      <div
        className="relative bg-white rounded-lg shadow-lg border border-gray-200 w-full max-w-md mx-4 p-6"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-semibold text-gray-900">Settings</h2>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 transition-colors cursor-pointer"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <label className="block text-[11px] font-semibold text-gray-400 uppercase tracking-wider mb-2">
          Anthropic API Key
        </label>
        <input
          ref={inputRef}
          type="password"
          placeholder="sk-ant-..."
          value={apiKey}
          onChange={e => { setApiKey(e.target.value); setSaved(false) }}
          onKeyDown={e => { if (e.key === 'Enter') handleSave() }}
          className="w-full px-3 py-2 text-[13px] bg-stone-50 border border-gray-200 rounded-md focus:outline-none focus:ring-1 focus:ring-primary/30 focus:border-primary/40 placeholder-gray-400 font-mono"
        />
        <p className="text-[11px] text-gray-400 mt-1.5 leading-relaxed">
          Your key is stored locally in this browser and never sent anywhere except the Anthropic API.
        </p>

        <div className="flex items-center justify-end gap-3 mt-5">
          {saved && (
            <span className="text-[11px] text-primary">Saved</span>
          )}
          <button
            onClick={handleSave}
            className="px-4 py-1.5 bg-primary text-white text-[13px] font-medium rounded-md hover:bg-primary/85 transition-colors cursor-pointer"
          >
            Save
          </button>
        </div>
      </div>
    </div>
  )
}
