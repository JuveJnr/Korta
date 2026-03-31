function getGlossaryKey(projectId) {
  return `glossary_${projectId}`
}

export function loadGlossary(projectId) {
  try {
    return JSON.parse(localStorage.getItem(getGlossaryKey(projectId))) || []
  } catch {
    return []
  }
}

export function saveGlossary(projectId, glossary) {
  localStorage.setItem(getGlossaryKey(projectId), JSON.stringify(glossary))
}

export function extractTermsFromText(text) {
  // Match bold terms like **term** or terms after bullet markers like "- Term:" or "- **Term**:"
  const terms = new Set()

  // **bold terms**
  const boldMatches = text.matchAll(/\*\*([^*]{2,60})\*\*/g)
  for (const m of boldMatches) {
    const candidate = m[1].trim().replace(/:$/, '')
    if (isPharmTerm(candidate)) terms.add(normalizeCase(candidate))
  }

  // "- Term:" or "- Term —" style list items
  const listMatches = text.matchAll(/^[-•]\s+([A-Z][A-Za-z0-9\s/()-]{2,55})(?:[:\-—])/gm)
  for (const m of listMatches) {
    const candidate = m[1].trim()
    if (isPharmTerm(candidate)) terms.add(normalizeCase(candidate))
  }

  return [...terms]
}

function normalizeCase(term) {
  // Keep abbreviations uppercase, title-case the rest
  if (term === term.toUpperCase() && term.length <= 10) return term
  return term.charAt(0).toUpperCase() + term.slice(1)
}

function isPharmTerm(term) {
  if (term.length < 3 || term.length > 60) return false
  // Skip common non-terms
  const skip = /^(the|this|these|that|with|from|into|also|such|both|each|more|less|very|most|some|many|were|been|have|will|what|when|where|which|their|about|could|would|should|between|through|article|articles|study|studies|research|results|findings|evidence|however|conclusion|importantly|specifically|additionally|furthermore|notably|interestingly|overall|summary|key mechanisms|pharmacological relevance|clinical context|important terms|shared mechanisms|contradictions|emerging patterns|conflicting findings|plain english overview|key pharmacological players|what the research)$/i
  if (skip.test(term)) return false
  // Must contain at least one letter
  if (!/[a-zA-Z]/.test(term)) return false
  // Skip very generic phrases
  if (/^\d+/.test(term)) return false
  return true
}

export async function fetchDefinition(term) {
  const apiKey = localStorage.getItem('pharma_api_key')
  if (!apiKey) throw new Error('Add your API key in Settings')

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
      max_tokens: 100,
      messages: [{
        role: 'user',
        content: `Define the pharmacological/biological term "${term}" in exactly one plain English sentence suitable for a medical student. Return only the definition sentence, nothing else.`,
      }],
    }),
  })

  if (!res.ok) {
    const body = await res.json().catch(() => null)
    throw new Error(body?.error?.message || `API error (${res.status})`)
  }

  const data = await res.json()
  return (data.content?.[0]?.text || '').trim()
}

export async function addTermsToGlossary(projectId, terms) {
  if (!projectId || terms.length === 0) return

  const glossary = loadGlossary(projectId)
  const existingTerms = new Set(glossary.map(g => g.term.toLowerCase()))
  const newTerms = terms.filter(t => !existingTerms.has(t.toLowerCase()))

  if (newTerms.length === 0) return

  // Fetch definitions in parallel, batching to avoid rate limits
  const batchSize = 3
  for (let i = 0; i < newTerms.length; i += batchSize) {
    const batch = newTerms.slice(i, i + batchSize)
    const results = await Promise.allSettled(
      batch.map(async term => {
        const definition = await fetchDefinition(term)
        return { term, definition }
      })
    )

    for (const r of results) {
      if (r.status === 'fulfilled' && r.value.definition) {
        glossary.push(r.value)
      }
    }
  }

  glossary.sort((a, b) => a.term.localeCompare(b.term))
  saveGlossary(projectId, glossary)
}
