import { useState, useEffect } from 'react'

const STORAGE_KEY = 'crossproject_connections'

export default function CrossProjectConnections({ projects, onClose }) {
  const [result, setResult] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    const cached = localStorage.getItem(STORAGE_KEY)
    if (cached) {
      try { setResult(JSON.parse(cached)) } catch { setResult(null) }
    }
  }, [])

  const projectsWithArticles = projects.filter(p => p.articles.length > 0)
  const hasEnough = projectsWithArticles.length >= 2

  async function handleAnalyze() {
    const apiKey = localStorage.getItem('pharma_api_key')
    if (!apiKey) {
      setError('Add your API key in Settings')
      return
    }

    setLoading(true)
    setError(null)

    const projectsText = projectsWithArticles.map(p => {
      const articlesText = p.articles.map((a, i) =>
        `  Article ${i + 1}: "${a.title}"\n  Abstract: ${a.abstract}`
      ).join('\n\n')
      return `Project: "${p.name}"\n${articlesText}`
    }).join('\n\n===\n\n')

    const totalArticles = projectsWithArticles.reduce((n, p) => n + p.articles.length, 0)

    const prompt = `You are a pharmacology research assistant. A researcher has organized ${totalArticles} articles across ${projectsWithArticles.length} separate research projects. Analyze the connections that span across these projects.

${projectsText}

Identify all overlapping mechanisms, shared pharmacological targets, and unexpected connections across these research projects.

You must respond in exactly this JSON format and nothing else:
[
  {
    "mechanism": "Name of the mechanism, pathway, or biological target",
    "priority": "high" or "normal",
    "description": "2-3 sentences explaining this connection",
    "projects": ["Project Name 1", "Project Name 2"],
    "articles": ["Short article title 1", "Short article title 2"]
  }
]

Rules:
- Group findings by mechanism or biological pathway
- Mark any mechanism that appears in 3 or more projects as "high" priority
- Be specific — name actual receptors, enzymes, pathways, drugs
- Include unexpected or non-obvious connections that the researcher might not have noticed
- Return between 5 and 12 mechanisms`

    try {
      const res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
          'anthropic-dangerous-direct-browser-access': 'true',
        },
        body: JSON.stringify({
          model: 'claude-sonnet-4-20250514',
          max_tokens: 2000,
          messages: [{ role: 'user', content: prompt }],
        }),
      })

      if (!res.ok) {
        const body = await res.json().catch(() => null)
        const msg = body?.error?.message || `API error (${res.status})`
        throw new Error(msg)
      }

      const data = await res.json()
      const text = data.content?.[0]?.text || ''

      const parsed = parseMechanisms(text)
      const payload = { mechanisms: parsed, timestamp: Date.now() }
      setResult(payload)
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload))
    } catch (err) {
      setError(err.message || 'Failed to find cross-project connections')
    } finally {
      setLoading(false)
    }
  }

  const highPriority = result?.mechanisms?.filter(m => m.priority === 'high') || []
  const normalPriority = result?.mechanisms?.filter(m => m.priority !== 'high') || []

  return (
    <div className="flex-1 flex flex-col min-w-0">
      {/* Header */}
      <div className="px-6 pt-5 pb-4 border-b border-gray-200 flex items-center justify-between">
        <div>
          <h2 className="text-base font-semibold text-gray-900">Cross-Project Connections</h2>
          <p className="text-[11px] text-gray-400 mt-0.5">
            {projectsWithArticles.length} projects, {projectsWithArticles.reduce((n, p) => n + p.articles.length, 0)} articles
          </p>
        </div>
        <button
          onClick={onClose}
          className="p-1.5 text-gray-400 hover:text-gray-600 transition-colors cursor-pointer"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto px-6 py-5">
        {!hasEnough ? (
          <div className="flex items-center justify-center h-full">
            <p className="text-xs text-gray-400 text-center leading-relaxed">
              Add articles to at least 2 projects to find connections.
            </p>
          </div>
        ) : !result && !loading ? (
          <div className="flex flex-col items-center justify-center h-64">
            <p className="text-xs text-gray-400 text-center leading-relaxed mb-4">
              Analyze connections across {projectsWithArticles.length} projects.
            </p>
            <button
              onClick={handleAnalyze}
              className="text-[13px] text-primary hover:text-primary/75 transition-colors cursor-pointer"
            >
              Find Connections
            </button>
            {error && (
              <p className="text-[12px] text-red-500/80 mt-3">{error}</p>
            )}
          </div>
        ) : loading ? (
          <div className="flex items-center justify-center h-64">
            <div className="flex items-center gap-2">
              <svg className="w-4 h-4 animate-spin text-primary/50" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
              <span className="text-[12px] text-gray-400">Analyzing cross-project connections...</span>
            </div>
          </div>
        ) : (
          <div>
            <div className="flex items-center justify-between mb-4">
              <span className="text-[11px] text-gray-400">
                {result.mechanisms.length} connections found
                {result.timestamp && (
                  <> &middot; {new Date(result.timestamp).toLocaleDateString()}</>
                )}
              </span>
              <button
                onClick={handleAnalyze}
                className="text-[11px] text-gray-400 hover:text-primary transition-colors cursor-pointer"
              >
                Regenerate
              </button>
            </div>

            {error && (
              <p className="text-[12px] text-red-500/80 mb-4">{error}</p>
            )}

            {/* High priority */}
            {highPriority.length > 0 && (
              <div className="mb-6">
                <h3 className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider mb-3">
                  High Priority — Shared Across 3+ Projects
                </h3>
                <div className="space-y-3">
                  {highPriority.map((m, i) => (
                    <MechanismCard key={i} mechanism={m} />
                  ))}
                </div>
              </div>
            )}

            {/* Normal priority */}
            {normalPriority.length > 0 && (
              <div>
                <h3 className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider mb-3">
                  Connections
                </h3>
                <div className="space-y-3">
                  {normalPriority.map((m, i) => (
                    <MechanismCard key={i} mechanism={m} />
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

function MechanismCard({ mechanism }) {
  return (
    <div className={`px-4 py-3 rounded-md border ${
      mechanism.priority === 'high'
        ? 'border-primary/20 bg-primary/3'
        : 'border-gray-150 bg-stone-50/50'
    }`}>
      <div className="flex items-start justify-between gap-2 mb-1.5">
        <h4 className="text-[13px] font-medium text-gray-800">
          {mechanism.mechanism}
        </h4>
        {mechanism.priority === 'high' && (
          <span className="text-[10px] text-primary/70 bg-primary/8 px-1.5 py-0.5 rounded shrink-0">
            high priority
          </span>
        )}
      </div>
      <p className="text-[12px] text-gray-600 leading-relaxed mb-2">
        {mechanism.description}
      </p>
      <div className="flex flex-wrap gap-1.5">
        {mechanism.projects.map((p, i) => (
          <span key={i} className="text-[10px] text-gray-500 bg-white border border-gray-200 px-1.5 py-0.5 rounded">
            {p}
          </span>
        ))}
      </div>
      {mechanism.articles?.length > 0 && (
        <div className="mt-2 pt-2 border-t border-gray-100">
          <ul className="space-y-0.5">
            {mechanism.articles.map((a, i) => (
              <li key={i} className="text-[11px] text-gray-400 leading-relaxed">
                {a}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

function parseMechanisms(text) {
  const jsonMatch = text.match(/\[[\s\S]*\]/)
  if (jsonMatch) {
    try {
      const parsed = JSON.parse(jsonMatch[0])
      if (Array.isArray(parsed) && parsed.length > 0 && parsed[0].mechanism) {
        return parsed
      }
    } catch {
      // fall through
    }
  }

  // Fallback
  return [{
    mechanism: 'Analysis',
    priority: 'normal',
    description: text.trim(),
    projects: [],
    articles: [],
  }]
}
