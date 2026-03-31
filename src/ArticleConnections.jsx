import { useState, useEffect } from 'react'
import { extractTermsFromText, addTermsToGlossary } from './glossary'

function getConnectionsKey(projectId, pmid) {
  return `connections_${projectId}_${pmid}`
}

export default function ArticleConnections({ projectId, pmid, title, abstract, projectArticles }) {
  const [result, setResult] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [collapsed, setCollapsed] = useState(false)

  // Load cached result when article/project changes
  useEffect(() => {
    setError(null)
    setLoading(false)
    setCollapsed(false)
    const key = getConnectionsKey(projectId, pmid)
    const cached = localStorage.getItem(key)
    if (cached) {
      try {
        setResult(JSON.parse(cached))
      } catch {
        setResult(null)
      }
    } else {
      setResult(null)
    }
  }, [projectId, pmid])

  // Don't render if article isn't in the project or project has < 2 articles
  const isInProject = projectArticles.some(a => a.pmid === pmid)
  if (!isInProject || projectArticles.length < 2) return null

  const otherArticles = projectArticles.filter(a => a.pmid !== pmid)

  async function handleFindConnections() {
    const apiKey = localStorage.getItem('pharma_api_key')
    if (!apiKey) {
      setError('Add your API key in Settings')
      return
    }

    setLoading(true)
    setError(null)

    const otherArticlesText = otherArticles.map((a, i) =>
      `Article ${i + 1}: "${a.title}"\nAbstract: ${a.abstract}`
    ).join('\n\n')

    const prompt = `You are a pharmacology research assistant. Analyze how the current article connects to the other articles in this research project.

Current Article: "${title}"
Abstract: ${abstract}

Other articles in this project:
${otherArticlesText}

Provide your analysis in exactly these 3 sections. Use the exact markdown headers shown. Be specific — name the actual pathways, receptors, mechanisms, and findings.

## Shared Mechanisms
Identify shared pathways, receptors, enzymes, molecular targets, or pharmacological mechanisms between the current article and the others. Be specific about which articles share which mechanisms.

## Contradictions & Conflicts
Identify any contradictions, conflicting findings, opposing conclusions, or tension between the current article and the others. If none exist, state that clearly.

## Emerging Patterns
Identify patterns, themes, or convergent findings that emerge when viewing these articles together. What larger picture is forming?`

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
          max_tokens: 1500,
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

      const sections = parseSections(text)
      setResult(sections)
      setCollapsed(false)

      const key = getConnectionsKey(projectId, pmid)
      localStorage.setItem(key, JSON.stringify(sections))

      // Extract terms for glossary
      const terms = extractTermsFromText(text)
      addTermsToGlossary(projectId, terms).catch(() => {})
    } catch (err) {
      setError(err.message || 'Failed to find connections')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <h3 className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider">
          Project Connections
        </h3>
        {result && (
          <button
            onClick={() => setCollapsed(c => !c)}
            className="text-[11px] text-gray-400 hover:text-gray-600 transition-colors cursor-pointer"
          >
            {collapsed ? 'Expand' : 'Collapse'}
          </button>
        )}
      </div>

      {!result && !loading && (
        <div>
          <button
            onClick={handleFindConnections}
            className="text-[13px] text-primary hover:text-primary/75 transition-colors cursor-pointer"
          >
            Find Connections
          </button>
          <p className="text-[11px] text-gray-400 mt-1">
            Compare with {otherArticles.length} other article{otherArticles.length !== 1 ? 's' : ''} in this project
          </p>
          {error && (
            <p className="text-[12px] text-red-500/80 mt-1.5">{error}</p>
          )}
        </div>
      )}

      {loading && (
        <div className="flex items-center gap-2 py-2">
          <svg className="w-3.5 h-3.5 animate-spin text-primary/50" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
          <span className="text-[12px] text-gray-400">Analyzing connections across {projectArticles.length} articles...</span>
        </div>
      )}

      {result && !collapsed && (
        <div className="space-y-3">
          {result.map(section => (
            <div key={section.heading}>
              <h4 className="text-[12px] font-medium text-gray-700 mb-1">
                {section.heading}
              </h4>
              <p className="text-[13px] text-gray-600 leading-relaxed whitespace-pre-line">
                {section.content}
              </p>
            </div>
          ))}
          <button
            onClick={handleFindConnections}
            className="text-[11px] text-gray-400 hover:text-primary transition-colors cursor-pointer"
          >
            Regenerate
          </button>
          {error && (
            <p className="text-[12px] text-red-500/80 mt-1">{error}</p>
          )}
        </div>
      )}
    </div>
  )
}

function parseSections(text) {
  const sectionNames = ['Shared Mechanisms', 'Contradictions & Conflicts', 'Emerging Patterns']
  const sections = []

  for (let i = 0; i < sectionNames.length; i++) {
    const name = sectionNames[i]
    // Escape the & for regex
    const escaped = name.replace(/[&]/g, '&')
    const pattern = new RegExp(`##\\s*${escaped}`, 'i')
    const match = text.match(pattern)
    if (!match) continue

    const start = match.index + match[0].length
    let end = text.length
    for (let j = i + 1; j < sectionNames.length; j++) {
      const nextEscaped = sectionNames[j].replace(/[&]/g, '&')
      const nextPattern = new RegExp(`##\\s*${nextEscaped}`, 'i')
      const nextMatch = text.slice(start).match(nextPattern)
      if (nextMatch) {
        end = start + nextMatch.index
        break
      }
    }

    sections.push({
      heading: name,
      content: text.slice(start, end).trim(),
    })
  }

  if (sections.length === 0) {
    sections.push({ heading: 'Connections', content: text.trim() })
  }

  return sections
}
