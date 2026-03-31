import { useState, useEffect } from 'react'
import { extractTermsFromText, addTermsToGlossary } from './glossary'
import { exportProjectToDocx } from './exportDoc'

function getSynthesisKey(projectId) {
  return `synthesis_${projectId}`
}

function getGapsKey(projectId) {
  return `gaps_${projectId}`
}

function getNotesForArticle(projectId, pmid) {
  return localStorage.getItem(`notes_${projectId}_${pmid}`) || ''
}

const SECTION_NAMES = [
  'Plain English Overview',
  'Shared Mechanisms',
  'Conflicting Findings',
  'Key Pharmacological Players',
  'What The Research Collectively Suggests',
]

function getConceptsKey(projectId) {
  return `concepts_${projectId}`
}

export default function ProjectSynthesis({ projectId, articles, onSearchGap, project, onConceptClick }) {
  const [synthesis, setSynthesis] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  const [gaps, setGaps] = useState(null)
  const [gapsLoading, setGapsLoading] = useState(false)
  const [gapsError, setGapsError] = useState(null)

  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState(null)

  const [concepts, setConcepts] = useState(null)
  const [conceptsLoading, setConceptsLoading] = useState(false)

  useEffect(() => {
    setError(null)
    setLoading(false)
    setGapsError(null)
    setGapsLoading(false)

    const synthKey = getSynthesisKey(projectId)
    const cached = localStorage.getItem(synthKey)
    if (cached) {
      try { setSynthesis(JSON.parse(cached)) } catch { setSynthesis(null) }
    } else {
      setSynthesis(null)
    }

    const gapsKey = getGapsKey(projectId)
    const cachedGaps = localStorage.getItem(gapsKey)
    if (cachedGaps) {
      try { setGaps(JSON.parse(cachedGaps)) } catch { setGaps(null) }
    } else {
      setGaps(null)
    }

    const conceptsKey = getConceptsKey(projectId)
    const cachedConcepts = localStorage.getItem(conceptsKey)
    if (cachedConcepts) {
      try { setConcepts(JSON.parse(cachedConcepts)) } catch { setConcepts(null) }
    } else {
      setConcepts(null)
    }
  }, [projectId])

  async function handleSynthesize() {
    const apiKey = localStorage.getItem('pharma_api_key')
    if (!apiKey) {
      setError('Add your API key in Settings')
      return
    }

    if (articles.length === 0) {
      setError('Add articles to this project first')
      return
    }

    setLoading(true)
    setError(null)

    const articlesText = articles.map((a, i) => {
      const userNotes = getNotesForArticle(projectId, a.pmid)
      let entry = `Article ${i + 1}: "${a.title}"\nAbstract: ${a.abstract}`
      if (userNotes) entry += `\nResearcher's Notes: ${userNotes}`
      return entry
    }).join('\n\n---\n\n')

    const prompt = `You are a pharmacology research assistant. Synthesize the following collection of ${articles.length} research articles into a cohesive analysis.

${articlesText}

Provide your synthesis in exactly these 5 sections. Use the exact markdown headers shown. Be specific — name actual pathways, receptors, drugs, mechanisms, and findings. Incorporate the researcher's notes where provided.

## Plain English Overview
A clear, jargon-minimal summary of what this collection of research is about and what it tells us. A non-specialist should be able to understand this paragraph.

## Shared Mechanisms
Identify the biological pathways, receptors, enzymes, molecular targets, and pharmacological mechanisms that appear across multiple articles. Be specific about which articles share which mechanisms.

## Conflicting Findings
Identify contradictions, opposing conclusions, or areas of disagreement between articles. If none exist, state that clearly and explain why the findings are consistent.

## Key Pharmacological Players
List the most important drugs, compounds, receptors, enzymes, and molecular targets across all articles. For each, briefly state its role and which articles reference it.

## What The Research Collectively Suggests
What conclusions, hypotheses, or directions emerge when viewing all these articles together? What larger picture is forming? What should the researcher investigate next?`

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

      const sections = parseSynthesisSections(text)
      setSynthesis(sections)

      const key = getSynthesisKey(projectId)
      localStorage.setItem(key, JSON.stringify(sections))

      // Extract terms for glossary
      const terms = extractTermsFromText(text)
      addTermsToGlossary(projectId, terms).catch(() => {})

      // Extract linked concepts
      extractConcepts(text, apiKey)
    } catch (err) {
      setError(err.message || 'Failed to generate synthesis')
    } finally {
      setLoading(false)
    }
  }

  async function extractConcepts(synthesisText, apiKey) {
    setConceptsLoading(true)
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
          max_tokens: 1000,
          messages: [{ role: 'user', content: `Extract all key pharmacological and biological concepts from this research synthesis. Include receptors, enzymes, pathways, hormones, drugs, mechanisms, and biological processes. Return ONLY a JSON array of strings, no explanation.

Examples of concepts: "D2 receptor downregulation", "oxidative stress", "HPG axis", "5-alpha reductase", "CYP3A4 inhibition", "mTOR signaling"

Text:
${synthesisText}` }],
        }),
      })
      if (!res.ok) return
      const data = await res.json()
      const text = data.content?.[0]?.text || ''
      const match = text.match(/\[[\s\S]*\]/)
      if (match) {
        const parsed = JSON.parse(match[0])
        if (Array.isArray(parsed)) {
          const cleaned = parsed.filter(c => typeof c === 'string' && c.trim()).map(c => c.trim())
          setConcepts(cleaned)
          localStorage.setItem(getConceptsKey(projectId), JSON.stringify(cleaned))
        }
      }
    } catch {
      // non-critical, silently fail
    } finally {
      setConceptsLoading(false)
    }
  }

  async function handleFindGaps() {
    const apiKey = localStorage.getItem('pharma_api_key')
    if (!apiKey) {
      setGapsError('Add your API key in Settings')
      return
    }

    setGapsLoading(true)
    setGapsError(null)

    const articlesText = articles.map((a, i) =>
      `Article ${i + 1}: "${a.title}"\nAbstract: ${a.abstract}`
    ).join('\n\n---\n\n')

    const prompt = `You are a pharmacology research assistant. A researcher has collected the following ${articles.length} articles in a project:

${articlesText}

Based on these articles, identify what important mechanisms, angles, or variables the researcher has NOT yet covered. Return exactly 5 specific PubMed search terms the researcher should look up next.

You must respond in exactly this JSON format and nothing else:
[
  {
    "term": "the exact PubMed search term",
    "reason": "2-3 sentences explaining why this is important and how it connects to the existing research"
  }
]

Make the search terms specific and likely to yield relevant PubMed results. Focus on gaps in mechanisms, pathways, drug interactions, clinical variables, or related pharmacological areas that would strengthen or challenge the existing research.`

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
          max_tokens: 1000,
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

      const parsed = parseGaps(text)
      setGaps(parsed)

      const key = getGapsKey(projectId)
      localStorage.setItem(key, JSON.stringify(parsed))
    } catch (err) {
      setGapsError(err.message || 'Failed to find gaps')
    } finally {
      setGapsLoading(false)
    }
  }

  async function handleExport() {
    setExporting(true)
    setExportError(null)
    try {
      await exportProjectToDocx(project)
    } catch (err) {
      setExportError(err.message || 'Failed to export document')
    } finally {
      setExporting(false)
    }
  }

  // Empty state
  if (!synthesis && !loading) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center px-8">
        <p className="text-xs text-gray-400 text-center leading-relaxed mb-4">
          {articles.length === 0
            ? 'Add articles to this project to generate a synthesis.'
            : `Synthesize ${articles.length} article${articles.length !== 1 ? 's' : ''} into a cohesive analysis.`}
        </p>
        <button
          onClick={handleSynthesize}
          disabled={articles.length === 0}
          className="text-[13px] text-primary hover:text-primary/75 transition-colors cursor-pointer disabled:text-gray-300 disabled:cursor-default"
        >
          Synthesize Project
        </button>
        {error && (
          <p className="text-[12px] text-red-500/80 mt-3">{error}</p>
        )}
      </div>
    )
  }

  // Loading state
  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <div className="flex items-center gap-2">
          <svg className="w-4 h-4 animate-spin text-primary/50" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
          <span className="text-[12px] text-gray-400">Synthesizing {articles.length} articles...</span>
        </div>
      </div>
    )
  }

  // Synthesis result
  return (
    <div className="flex-1 overflow-y-auto">
      <div className="px-5 pt-4 pb-2 flex items-center justify-between">
        <span className="text-[11px] text-gray-400">
          Based on {articles.length} article{articles.length !== 1 ? 's' : ''}
        </span>
        <div className="flex items-center gap-3">
          <button
            onClick={handleExport}
            disabled={exporting}
            className="text-[11px] text-gray-400 hover:text-primary transition-colors cursor-pointer disabled:opacity-50 flex items-center gap-1"
          >
            {exporting ? (
              <>
                <svg className="w-3 h-3 animate-spin" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
                Exporting...
              </>
            ) : (
              <>
                <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                </svg>
                Export .docx
              </>
            )}
          </button>
          <button
            onClick={handleSynthesize}
            className="text-[11px] text-gray-400 hover:text-primary transition-colors cursor-pointer"
          >
            Regenerate
          </button>
        </div>
      </div>
      {exportError && (
        <div className="px-5 pb-2">
          <p className="text-[12px] text-red-500/80">{exportError}</p>
        </div>
      )}
      <div className="px-5 pb-6 space-y-4">
        {synthesis.map(section => (
          <div key={section.heading}>
            <h3 className="text-[12px] font-semibold text-gray-700 mb-1.5">
              {section.heading}
            </h3>
            <p className="text-[13px] text-gray-600 leading-relaxed whitespace-pre-line">
              {section.content}
            </p>
          </div>
        ))}
        {error && (
          <p className="text-[12px] text-red-500/80">{error}</p>
        )}

        {/* Linked Concepts */}
        {(concepts || conceptsLoading) && (
          <div className="pt-3 border-t border-gray-100">
            <h3 className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider mb-2">
              Linked Concepts
            </h3>
            {conceptsLoading ? (
              <div className="flex items-center gap-2 py-1">
                <svg className="w-3.5 h-3.5 animate-spin text-primary/50" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
                <span className="text-[11px] text-gray-400">Extracting concepts...</span>
              </div>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {concepts.map(concept => (
                  <button
                    key={concept}
                    onClick={() => onConceptClick?.(concept)}
                    className="px-2.5 py-1 rounded-full text-[11px] bg-primary/8 text-primary/80 hover:bg-primary/15 hover:text-primary transition-colors cursor-pointer"
                  >
                    {concept}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Gaps section */}
        <div className="pt-3 border-t border-gray-100">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider">
              Research Gaps
            </h3>
            {gaps && (
              <button
                onClick={handleFindGaps}
                className="text-[11px] text-gray-400 hover:text-primary transition-colors cursor-pointer"
              >
                Regenerate
              </button>
            )}
          </div>

          {!gaps && !gapsLoading && (
            <div>
              <button
                onClick={handleFindGaps}
                className="text-[13px] text-primary hover:text-primary/75 transition-colors cursor-pointer"
              >
                Find Gaps
              </button>
              {gapsError && (
                <p className="text-[12px] text-red-500/80 mt-1.5">{gapsError}</p>
              )}
            </div>
          )}

          {gapsLoading && (
            <div className="flex items-center gap-2 py-2">
              <svg className="w-3.5 h-3.5 animate-spin text-primary/50" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
              <span className="text-[12px] text-gray-400">Identifying research gaps...</span>
            </div>
          )}

          {gaps && !gapsLoading && (
            <div className="space-y-2">
              {gaps.map((gap, i) => (
                <button
                  key={i}
                  onClick={() => onSearchGap(gap.term)}
                  className="w-full text-left px-3 py-2.5 rounded-md border border-gray-150 hover:border-primary/30 hover:bg-primary/3 transition-colors cursor-pointer group"
                >
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-[12px] font-medium text-gray-800 group-hover:text-primary transition-colors">
                      {gap.term}
                    </span>
                    <svg className="w-3 h-3 text-gray-300 group-hover:text-primary/50 transition-colors shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                    </svg>
                  </div>
                  <p className="text-[11px] text-gray-500 leading-relaxed">
                    {gap.reason}
                  </p>
                </button>
              ))}
              {gapsError && (
                <p className="text-[12px] text-red-500/80">{gapsError}</p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function parseSynthesisSections(text) {
  const sections = []

  for (let i = 0; i < SECTION_NAMES.length; i++) {
    const name = SECTION_NAMES[i]
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const pattern = new RegExp(`##\\s*${escaped}`, 'i')
    const match = text.match(pattern)
    if (!match) continue

    const start = match.index + match[0].length
    let end = text.length
    for (let j = i + 1; j < SECTION_NAMES.length; j++) {
      const nextEscaped = SECTION_NAMES[j].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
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
    sections.push({ heading: 'Synthesis', content: text.trim() })
  }

  return sections
}

function parseGaps(text) {
  // Try to extract JSON from the response
  const jsonMatch = text.match(/\[[\s\S]*\]/)
  if (jsonMatch) {
    try {
      const parsed = JSON.parse(jsonMatch[0])
      if (Array.isArray(parsed) && parsed.length > 0 && parsed[0].term) {
        return parsed.slice(0, 5)
      }
    } catch {
      // fall through
    }
  }

  // Fallback: return the raw text as a single gap
  return [{ term: 'See suggestions below', reason: text.trim() }]
}
