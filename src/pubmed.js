const ESEARCH = 'https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi'
const EFETCH = 'https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi'

export async function searchPubMed(term) {
  const searchUrl = `${ESEARCH}?db=pubmed&retmax=20&retmode=json&term=${encodeURIComponent(term)}`
  const searchRes = await fetch(searchUrl)
  const searchData = await searchRes.json()
  const ids = searchData.esearchresult?.idlist || []

  if (ids.length === 0) return []

  const fetchUrl = `${EFETCH}?db=pubmed&retmode=xml&id=${ids.join(',')}`
  const fetchRes = await fetch(fetchUrl)
  const xmlText = await fetchRes.text()

  const parser = new DOMParser()
  const doc = parser.parseFromString(xmlText, 'text/xml')
  const articleNodes = doc.querySelectorAll('PubmedArticle')

  const articles = []
  for (const node of articleNodes) {
    const pmid = node.querySelector('PMID')?.textContent || ''
    const title = node.querySelector('ArticleTitle')?.textContent || 'Untitled'

    const authorNodes = node.querySelectorAll('Author')
    const authors = []
    for (const a of authorNodes) {
      const last = a.querySelector('LastName')?.textContent || ''
      const initials = a.querySelector('Initials')?.textContent || ''
      if (last) authors.push(`${last} ${initials}`.trim())
    }

    const journal = node.querySelector('Journal Title')?.textContent
      || node.querySelector('ISOAbbreviation')?.textContent
      || node.querySelector('Title')?.textContent
      || ''

    const year = node.querySelector('PubDate Year')?.textContent
      || node.querySelector('PubDate MedlineDate')?.textContent?.slice(0, 4)
      || ''

    const abstractParts = node.querySelectorAll('AbstractText')
    let abstract = ''
    for (const part of abstractParts) {
      const label = part.getAttribute('Label')
      if (label) abstract += `${label}: `
      abstract += part.textContent + '\n\n'
    }
    abstract = abstract.trim() || 'No abstract available.'

    articles.push({ pmid, title, authors, journal, year, abstract })
  }

  return articles
}

export async function fetchByPmid(pmid) {
  const fetchUrl = `${EFETCH}?db=pubmed&retmode=xml&id=${encodeURIComponent(pmid)}`
  const fetchRes = await fetch(fetchUrl)
  const xmlText = await fetchRes.text()

  const parser = new DOMParser()
  const doc = parser.parseFromString(xmlText, 'text/xml')
  const node = doc.querySelector('PubmedArticle')
  if (!node) return null

  const id = node.querySelector('PMID')?.textContent || pmid
  const title = node.querySelector('ArticleTitle')?.textContent || 'Untitled'

  const authorNodes = node.querySelectorAll('Author')
  const authors = []
  for (const a of authorNodes) {
    const last = a.querySelector('LastName')?.textContent || ''
    const initials = a.querySelector('Initials')?.textContent || ''
    if (last) authors.push(`${last} ${initials}`.trim())
  }

  const journal = node.querySelector('Journal Title')?.textContent
    || node.querySelector('ISOAbbreviation')?.textContent
    || node.querySelector('Title')?.textContent
    || ''

  const year = node.querySelector('PubDate Year')?.textContent
    || node.querySelector('PubDate MedlineDate')?.textContent?.slice(0, 4)
    || ''

  const abstractParts = node.querySelectorAll('AbstractText')
  let abstract = ''
  for (const part of abstractParts) {
    const label = part.getAttribute('Label')
    if (label) abstract += `${label}: `
    abstract += part.textContent + '\n\n'
  }
  abstract = abstract.trim() || 'No abstract available.'

  return { pmid: id, title, authors, journal, year, abstract }
}
