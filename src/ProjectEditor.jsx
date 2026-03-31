import { useState, useEffect, useRef } from 'react'
import { CATEGORIES, COLORS, DEFAULT_COLOR, DEFAULT_CATEGORIES, getProjectCategories } from './theme'

export default function ProjectEditor({ project, onSave, onCancel }) {
  const isEditing = !!project
  const [step, setStep] = useState(isEditing ? 2 : 1)
  const [name, setName] = useState(project?.name || '')
  const [categories, setCategories] = useState(
    isEditing ? getProjectCategories(project) : [...DEFAULT_CATEGORIES]
  )
  const [color, setColor] = useState(project?.color || DEFAULT_COLOR)
  const nameRef = useRef(null)

  useEffect(() => {
    if (step === 1) nameRef.current?.focus()
  }, [step])

  function handleNameSubmit() {
    if (!name.trim()) {
      onCancel()
      return
    }
    setStep(2)
  }

  function toggleCategory(cat) {
    setCategories(prev => {
      if (prev.includes(cat)) {
        // Don't allow deselecting the last one
        if (prev.length <= 1) return prev
        return prev.filter(c => c !== cat)
      }
      return [...prev, cat]
    })
  }

  function handleConfirm() {
    if (!name.trim()) return
    onSave({ name: name.trim(), categories, color })
  }

  if (step === 1) {
    return (
      <form onSubmit={e => { e.preventDefault(); handleNameSubmit() }}>
        <input
          ref={nameRef}
          type="text"
          placeholder="Project name..."
          value={name}
          onChange={e => setName(e.target.value)}
          onKeyDown={e => { if (e.key === 'Escape') onCancel() }}
          className="w-full px-3 py-2 text-[13px] bg-white border border-primary/40 rounded-md focus:outline-none focus:ring-1 focus:ring-primary/30 placeholder-gray-400"
        />
      </form>
    )
  }

  return (
    <div className="bg-white border border-gray-200 rounded-md p-3 space-y-3">
      {/* Name (editable) */}
      <input
        type="text"
        value={name}
        onChange={e => setName(e.target.value)}
        className="w-full px-2.5 py-1.5 text-[13px] bg-stone-50 border border-gray-200 rounded focus:outline-none focus:ring-1 focus:ring-primary/30 font-medium"
      />

      {/* Categories (multi-select) */}
      <div>
        <span className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider">
          Categories
        </span>
        <div className="flex flex-wrap gap-1 mt-1.5">
          {CATEGORIES.map(cat => (
            <button
              key={cat}
              type="button"
              onClick={() => toggleCategory(cat)}
              className={`px-2 py-1 text-[11px] rounded transition-colors cursor-pointer ${
                categories.includes(cat)
                  ? 'bg-gray-800 text-white'
                  : 'bg-stone-100 text-gray-500 hover:bg-stone-200'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Color */}
      <div>
        <span className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider">
          Color
        </span>
        <div className="flex gap-2 mt-1.5">
          {COLORS.map(c => (
            <button
              key={c.value}
              type="button"
              onClick={() => setColor(c.value)}
              title={c.name}
              className="relative w-5 h-5 rounded-full cursor-pointer transition-transform hover:scale-110 shrink-0"
              style={{ backgroundColor: c.value }}
            >
              {color === c.value && (
                <svg className="absolute inset-0 m-auto w-3 h-3 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                </svg>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Actions */}
      <div className="flex gap-2 pt-1">
        <button
          type="button"
          onClick={handleConfirm}
          className="px-3 py-1.5 bg-primary text-white text-[12px] font-medium rounded-md hover:bg-primary/85 transition-colors cursor-pointer"
        >
          {isEditing ? 'Save' : 'Create'}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="px-3 py-1.5 text-[12px] text-gray-400 hover:text-gray-600 transition-colors cursor-pointer"
        >
          Cancel
        </button>
      </div>
    </div>
  )
}
