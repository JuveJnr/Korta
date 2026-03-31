import { useState, useEffect } from 'react'
import { extractTermsFromText, addTermsToGlossary } from './glossary'

function getSummaryKey(projectId, pmid) {
  return `summary_${projectId}_${pmid}`
}

export default function ArticleSummary({ projectId, pmid, title, abstract }) {
  const [summary, setSummary] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  // Load cached summary when article/project changes
  useEffect(() => {
    setError(null)
    setLoading(false)
    const key = getSummaryKey(projectId, pmid)
    const cached = localStorage.getItem(key)
    if (cached) {
      try {
        setSummary(JSON.parse(cached))
      } catch {
        setSummary(null)
      }
    } else {
      setSummary(null)
    }
  }, [projectId, pmid])

  async function handleSummarize() {
    const apiKey = localStorage.getItem('pharma_api_key')
    if (!apiKey) {
      setError('Add your API key in Settings')
      return
    }

    setLoading(true)
    setError(null)

    const prompt = `You are a pharmacology research assistant. Analyze the following article and provide a structured summary.

Title: ${title}

Abstract: ${abstract}

Provide your analysis in exactly these 4 sections. Use the exact headers shown. Be specific and concise.

## Key Mechanisms
Describe the primary biological and pharmacological mechanisms discussed.

## Pharmacological Relevance
Explain the significance for drug development, therapeutics, or pharmacology.

## Clinical Context
Describe the clinical implications, patient populations, or therapeutic applications.

## Important Terms
List key pharmacological, biochemical, or clinical terms from this article with brief definitions.`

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

      // Parse into sections
      const sections = parseSections(text)
      setSummary(sections)

      const key = getSummaryKey(projectId, pmid)
      localStorage.setItem(key, JSON.stringify(sections))

      // Extract terms for glossary
      if (projectId) {
        const terms = extractTermsFromText(text)
        addTermsToGlossary(projectId, terms).catch(() => {})
      }
    } catch (err) {
      setError(err.message || 'Failed to generate summary')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <h3 className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider">
          AI Summary
        </h3>
      </div>

      {!summary && !loading && (
        <div>
          <button
            onClick={handleSummarize}
            className="text-[13px] text-primary hover:text-primary/75 transition-colors cursor-pointer"
          >
            Summarize Article
          </button>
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
          <span className="text-[12px] text-gray-400">Generating summary...</span>
        </div>
      )}

      {summary && (
        <div className="space-y-3">
          {summary.map(section => (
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
            onClick={handleSummarize}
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
  const sectionNames = ['Key Mechanisms', 'Pharmacological Relevance', 'Clinical Context', 'Important Terms']
  const sections = []

  for (let i = 0; i < sectionNames.length; i++) {
    const name = sectionNames[i]
    const pattern = new RegExp(`##\\s*${name}`, 'i')
    const match = text.match(pattern)
    if (!match) continue

    const start = match.index + match[0].length
    // Find the start of the next section
    let end = text.length
    for (let j = i + 1; j < sectionNames.length; j++) {
      const nextPattern = new RegExp(`##\\s*${sectionNames[j]}`, 'i')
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

  // Fallback: if parsing found nothing, return the whole text as one section
  if (sections.length === 0) {
    sections.push({ heading: 'Summary', content: text.trim() })
  }

  return sections
}
