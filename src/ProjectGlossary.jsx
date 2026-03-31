import { useState, useEffect, useRef } from 'react'
import { loadGlossary, saveGlossary, fetchDefinition } from './glossary'

export default function ProjectGlossary({ projectId }) {
  const [glossary, setGlossary] = useState([])
  const [addingTerm, setAddingTerm] = useState(false)
  const [newTerm, setNewTerm] = useState('')
  const [addLoading, setAddLoading] = useState(false)
  const [error, setError] = useState(null)
  const [editingIndex, setEditingIndex] = useState(null)
  const [editValue, setEditValue] = useState('')
  const inputRef = useRef(null)

  useEffect(() => {
    setGlossary(loadGlossary(projectId))
    setError(null)
    setAddingTerm(false)
    setEditingIndex(null)
  }, [projectId])

  useEffect(() => {
    if (addingTerm) inputRef.current?.focus()
  }, [addingTerm])

  async function handleAddTerm() {
    const term = newTerm.trim()
    if (!term) {
      setAddingTerm(false)
      setNewTerm('')
      return
    }

    // Check duplicate
    if (glossary.some(g => g.term.toLowerCase() === term.toLowerCase())) {
      setError(`"${term}" is already in the glossary`)
      return
    }

    setAddLoading(true)
    setError(null)

    try {
      const definition = await fetchDefinition(term)
      const updated = [...glossary, { term, definition }].sort((a, b) =>
        a.term.localeCompare(b.term)
      )
      setGlossary(updated)
      saveGlossary(projectId, updated)
      setNewTerm('')
      setAddingTerm(false)
    } catch (err) {
      setError(err.message || 'Failed to fetch definition')
    } finally {
      setAddLoading(false)
    }
  }

  function handleDelete(index) {
    const updated = glossary.filter((_, i) => i !== index)
    setGlossary(updated)
    saveGlossary(projectId, updated)
  }

  function handleEditStart(index) {
    setEditingIndex(index)
    setEditValue(glossary[index].definition)
  }

  function handleEditSave() {
    if (editingIndex === null) return
    const updated = glossary.map((g, i) =>
      i === editingIndex ? { ...g, definition: editValue } : g
    )
    setGlossary(updated)
    saveGlossary(projectId, updated)
    setEditingIndex(null)
    setEditValue('')
  }

  return (
    <div className="flex-1 flex flex-col">
      {/* Add term header */}
      <div className="px-4 py-3 border-b border-gray-100">
        {addingTerm ? (
          <form onSubmit={e => { e.preventDefault(); handleAddTerm() }} className="flex gap-1.5">
            <input
              ref={inputRef}
              type="text"
              placeholder="Enter a term..."
              value={newTerm}
              onChange={e => setNewTerm(e.target.value)}
              disabled={addLoading}
              onKeyDown={e => { if (e.key === 'Escape') { setAddingTerm(false); setNewTerm(''); setError(null) } }}
              className="flex-1 px-2.5 py-1.5 text-[13px] bg-white border border-primary/40 rounded-md focus:outline-none focus:ring-1 focus:ring-primary/30 placeholder-gray-400 disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={addLoading}
              className="px-2.5 py-1.5 bg-primary text-white text-[12px] font-medium rounded-md hover:bg-primary/85 transition-colors cursor-pointer disabled:opacity-50"
            >
              {addLoading ? '...' : 'Add'}
            </button>
          </form>
        ) : (
          <button
            onClick={() => { setAddingTerm(true); setError(null) }}
            className="text-[12px] text-primary hover:text-primary/75 transition-colors cursor-pointer"
          >
            + Add Term
          </button>
        )}
        {error && (
          <p className="text-[11px] text-red-500/80 mt-1.5">{error}</p>
        )}
      </div>

      {/* Glossary list */}
      <div className="flex-1 overflow-y-auto">
        {glossary.length === 0 ? (
          <div className="flex items-center justify-center h-full px-6">
            <p className="text-xs text-gray-400 text-center leading-relaxed">
              No terms yet. Terms are added automatically<br />when AI features are used, or add them manually.
            </p>
          </div>
        ) : (
          <div className="px-4 py-2">
            {glossary.map((entry, index) => (
              <div
                key={`${entry.term}-${index}`}
                className="py-2.5 border-b border-gray-100 last:border-0 group"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-[13px] font-medium text-gray-800">
                    {entry.term}
                  </span>
                  <button
                    onClick={() => handleDelete(index)}
                    className="p-0.5 text-gray-300 opacity-0 group-hover:opacity-100 hover:text-red-400 transition-all cursor-pointer shrink-0 mt-0.5"
                    title="Remove term"
                  >
                    <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                </div>
                {editingIndex === index ? (
                  <textarea
                    value={editValue}
                    onChange={e => setEditValue(e.target.value)}
                    onBlur={handleEditSave}
                    onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleEditSave() } if (e.key === 'Escape') { setEditingIndex(null) } }}
                    autoFocus
                    rows={2}
                    className="w-full mt-1 px-2 py-1 text-[12px] text-gray-600 bg-white border border-primary/30 rounded focus:outline-none focus:ring-1 focus:ring-primary/30 resize-none leading-relaxed"
                  />
                ) : (
                  <p
                    onClick={() => handleEditStart(index)}
                    className="text-[12px] text-gray-500 leading-relaxed mt-0.5 cursor-text hover:text-gray-700 transition-colors"
                  >
                    {entry.definition}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
