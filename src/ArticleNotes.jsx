import { useState, useEffect, useRef, useCallback } from 'react'

function getNotesKey(projectId, pmid) {
  return `notes_${projectId}_${pmid}`
}

export default function ArticleNotes({ projectId, pmid }) {
  const [value, setValue] = useState('')
  const [showSaved, setShowSaved] = useState(false)
  const debounceRef = useRef(null)
  const savedTimerRef = useRef(null)

  // Load notes from localStorage when article or project changes
  useEffect(() => {
    const key = getNotesKey(projectId, pmid)
    setValue(localStorage.getItem(key) || '')
    setShowSaved(false)
    // Clear any pending debounce from the previous article
    if (debounceRef.current) clearTimeout(debounceRef.current)
    if (savedTimerRef.current) clearTimeout(savedTimerRef.current)
  }, [projectId, pmid])

  const saveToStorage = useCallback((text) => {
    const key = getNotesKey(projectId, pmid)
    localStorage.setItem(key, text)
    setShowSaved(true)
    if (savedTimerRef.current) clearTimeout(savedTimerRef.current)
    savedTimerRef.current = setTimeout(() => setShowSaved(false), 2000)
  }, [projectId, pmid])

  function handleChange(e) {
    const text = e.target.value
    setValue(text)
    if (debounceRef.current) clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(() => saveToStorage(text), 500)
  }

  // Flush pending save on unmount
  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current)
      if (savedTimerRef.current) clearTimeout(savedTimerRef.current)
    }
  }, [])

  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <h3 className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider">
          My Notes
        </h3>
        <span
          className={`text-[11px] text-gray-400 transition-opacity duration-300 ${
            showSaved ? 'opacity-100' : 'opacity-0'
          }`}
        >
          Saved
        </span>
      </div>
      <textarea
        placeholder="Add your notes about this article..."
        rows={4}
        value={value}
        onChange={handleChange}
        className="w-full px-3 py-2 text-[13px] bg-stone-50 border border-gray-200 rounded-md resize-none focus:outline-none focus:ring-1 focus:ring-primary/30 focus:border-primary/40 placeholder-gray-400"
      />
    </div>
  )
}
