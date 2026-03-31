import { useState, useEffect, useRef } from 'react'
import { searchPubMed, fetchByPmid } from './pubmed'
import { getProjectColor, getProjectCategories, DEFAULT_COLOR } from './theme'
import ArticleNotes from './ArticleNotes'
import ArticleSummary from './ArticleSummary'
import ArticleConnections from './ArticleConnections'
import ProjectSynthesis from './ProjectSynthesis'
import CrossProjectConnections from './CrossProjectConnections'
import ProjectGlossary from './ProjectGlossary'
import ProjectEditor from './ProjectEditor'
import SettingsModal from './SettingsModal'

function loadProjects() {
  try {
    return JSON.parse(localStorage.getItem('pharma_projects')) || []
  } catch {
    return []
  }
}

function App() {
  const [projects, setProjects] = useState(loadProjects)
  const [selectedProject, setSelectedProject] = useState(null)
  const [creatingProject, setCreatingProject] = useState(false)
  const [editingProjectId, setEditingProjectId] = useState(null)
  const [deletingProjectId, setDeletingProjectId] = useState(null)

  const [searchQuery, setSearchQuery] = useState('')
  const [searchResults, setSearchResults] = useState([])
  const [selectedArticle, setSelectedArticle] = useState(null)
  const [loading, setLoading] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [showCrossProject, setShowCrossProject] = useState(false)

  // "select a project first" transient message
  const [saveHint, setSaveHint] = useState(null)

  // Which articles to show: project articles or search results
  const [viewMode, setViewMode] = useState('search') // 'search' | 'project'
  const [middleTab, setMiddleTab] = useState('articles') // 'articles' | 'synthesis' | 'glossary'
  const [statusFilter, setStatusFilter] = useState('all') // 'all' | 'reading' | 'done'
  const [projectSearch, setProjectSearch] = useState('')
  const [statusTick, setStatusTick] = useState(0)
  const [tagFilter, setTagFilter] = useState('') // '' = all, or a specific tag string
  const [tagInput, setTagInput] = useState('')
  const [tagTick, setTagTick] = useState(0)

  // Linked concepts panel
  const [conceptPanelOpen, setConceptPanelOpen] = useState(false)
  const [conceptPanelTerm, setConceptPanelTerm] = useState('')
  const [conceptResults, setConceptResults] = useState([])

  // Quick capture
  const [quickCaptureOpen, setQuickCaptureOpen] = useState(false)
  const [quickCaptureInput, setQuickCaptureInput] = useState('')
  const [quickCaptureLoading, setQuickCaptureLoading] = useState(false)
  const [quickCaptureMsg, setQuickCaptureMsg] = useState(null)

  const selectedProjectData = projects.find(p => p.id === selectedProject)

  // CHANGE 1: Dynamic accent color
  const accentColor = selectedProjectData
    ? getProjectColor(selectedProjectData)
    : DEFAULT_COLOR

  function getArticleStatus(pmid) {
    if (!selectedProject) return 'unread'
    return localStorage.getItem(`status_${selectedProject}_${pmid}`) || 'unread'
  }

  function cycleArticleStatus(pmid) {
    const order = ['unread', 'reading', 'done']
    const current = getArticleStatus(pmid)
    const next = order[(order.indexOf(current) + 1) % order.length]
    if (next === 'unread') {
      localStorage.removeItem(`status_${selectedProject}_${pmid}`)
    } else {
      localStorage.setItem(`status_${selectedProject}_${pmid}`, next)
    }
    setStatusTick(t => t + 1)
  }

  const SUGGESTED_TAGS = ['Key Study', 'Contradicts', 'Revisit', 'Foundational', 'Mechanism', 'Clinical']

  const TAG_COLORS = {
    'Key Study': 'bg-amber-100 text-amber-700',
    'Contradicts': 'bg-red-100 text-red-700',
    'Revisit': 'bg-purple-100 text-purple-700',
    'Foundational': 'bg-blue-100 text-blue-700',
    'Mechanism': 'bg-teal-100 text-teal-700',
    'Clinical': 'bg-emerald-100 text-emerald-700',
  }
  const DEFAULT_TAG_COLOR = 'bg-gray-100 text-gray-600'

  function getArticleTags(pmid) {
    if (!selectedProject) return []
    try {
      return JSON.parse(localStorage.getItem(`tags_${selectedProject}_${pmid}`)) || []
    } catch { return [] }
  }

  function addArticleTag(pmid, tag) {
    const tags = getArticleTags(pmid)
    const trimmed = tag.trim()
    if (!trimmed || tags.includes(trimmed)) return
    const updated = [...tags, trimmed]
    localStorage.setItem(`tags_${selectedProject}_${pmid}`, JSON.stringify(updated))
    setTagTick(t => t + 1)
  }

  function removeArticleTag(pmid, tag) {
    const tags = getArticleTags(pmid).filter(t => t !== tag)
    if (tags.length === 0) {
      localStorage.removeItem(`tags_${selectedProject}_${pmid}`)
    } else {
      localStorage.setItem(`tags_${selectedProject}_${pmid}`, JSON.stringify(tags))
    }
    setTagTick(t => t + 1)
  }

  const allDisplayedArticles = viewMode === 'project' && selectedProjectData
    ? selectedProjectData.articles
    : searchResults

  const statusFiltered = viewMode === 'project' && statusFilter !== 'all'
    ? allDisplayedArticles.filter(a => getArticleStatus(a.pmid) === statusFilter)
    : allDisplayedArticles

  const tagFiltered = viewMode === 'project' && tagFilter
    ? statusFiltered.filter(a => getArticleTags(a.pmid).includes(tagFilter))
    : statusFiltered

  const displayedArticles = viewMode === 'project' && projectSearch.trim()
    ? tagFiltered.filter(a => {
        const q = projectSearch.trim().toLowerCase()
        const notes = (selectedProject && localStorage.getItem(`notes_${selectedProject}_${a.pmid}`)) || ''
        return a.title.toLowerCase().includes(q)
          || a.abstract.toLowerCase().includes(q)
          || notes.toLowerCase().includes(q)
      })
    : tagFiltered

  function highlightText(text, query) {
    if (!query.trim()) return text
    const escaped = query.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const regex = new RegExp(`(${escaped})`, 'gi')
    const parts = text.split(regex)
    if (parts.length === 1) return text
    return parts.map((part, i) =>
      regex.test(part) ? <mark key={i} className="bg-amber-200/60 text-inherit rounded-sm px-0">{part}</mark> : part
    )
  }

  function highlightConcept(text, concept) {
    return highlightText(text, concept)
  }

  const activeArticle = displayedArticles.find(a => a.pmid === selectedArticle)

  // Persist projects
  useEffect(() => {
    localStorage.setItem('pharma_projects', JSON.stringify(projects))
  }, [projects])

  // Set CSS variable for dynamic theming
  useEffect(() => {
    document.documentElement.style.setProperty('--accent-color', accentColor)
  }, [accentColor])

  async function handleSearch() {
    const term = searchQuery.trim()
    if (!term) return
    setLoading(true)
    setSelectedArticle(null)
    setViewMode('search')
    setMiddleTab('articles')
    try {
      const results = await searchPubMed(term)
      setSearchResults(results)
    } catch {
      setSearchResults([])
    } finally {
      setLoading(false)
    }
  }

  function handleSelectProject(id) {
    setSelectedProject(id)
    setSelectedArticle(null)
    setViewMode('project')
    setMiddleTab('articles')
    setShowCrossProject(false)
    setStatusFilter('all')
    setTagFilter('')
    setProjectSearch('')
  }

  function handleSaveToProject(article) {
    if (selectedProject === null) {
      setSaveHint(article.pmid)
      setTimeout(() => setSaveHint(null), 2000)
      return
    }
    setProjects(prev =>
      prev.map(p =>
        p.id === selectedProject && !p.articles.some(a => a.pmid === article.pmid)
          ? { ...p, articles: [...p.articles, article] }
          : p
      )
    )
  }

  async function handleQuickCapture() {
    const raw = quickCaptureInput.trim()
    if (!raw) return
    if (!selectedProject) {
      setQuickCaptureMsg('Select a project first')
      setTimeout(() => setQuickCaptureMsg(null), 2000)
      return
    }
    // Extract PMID from URL or raw input
    const pmid = raw.match(/\/(\d+)\/?$/)?.[1] || raw.match(/^\d+$/)?.[0]
    if (!pmid) {
      setQuickCaptureMsg('Invalid PMID or URL')
      setTimeout(() => setQuickCaptureMsg(null), 2000)
      return
    }
    setQuickCaptureLoading(true)
    try {
      const article = await fetchByPmid(pmid)
      if (!article) {
        setQuickCaptureMsg('Article not found')
        setTimeout(() => setQuickCaptureMsg(null), 2000)
        return
      }
      setProjects(prev =>
        prev.map(p =>
          p.id === selectedProject && !p.articles.some(a => a.pmid === article.pmid)
            ? { ...p, articles: [...p.articles, article] }
            : p
        )
      )
      const projName = projects.find(p => p.id === selectedProject)?.name || 'project'
      setQuickCaptureMsg(`Saved to ${projName}`)
      setQuickCaptureInput('')
      setTimeout(() => setQuickCaptureMsg(null), 2000)
    } catch {
      setQuickCaptureMsg('Fetch failed')
      setTimeout(() => setQuickCaptureMsg(null), 2000)
    } finally {
      setQuickCaptureLoading(false)
    }
  }

  function handleConceptClick(concept) {
    const term = concept.toLowerCase()
    const results = []
    for (const proj of projects) {
      for (const article of proj.articles) {
        const titleLower = article.title.toLowerCase()
        const abstractLower = article.abstract.toLowerCase()
        if (titleLower.includes(term) || abstractLower.includes(term)) {
          // Find the sentence containing the concept
          let matchSentence = ''
          const allText = article.abstract || article.title
          const sentences = allText.split(/(?<=[.!?])\s+/)
          for (const s of sentences) {
            if (s.toLowerCase().includes(term)) {
              matchSentence = s.trim()
              break
            }
          }
          if (!matchSentence && titleLower.includes(term)) {
            matchSentence = article.title
          }
          results.push({
            pmid: article.pmid,
            title: article.title,
            projectId: proj.id,
            projectName: proj.name,
            sentence: matchSentence,
          })
        }
      }
    }
    setConceptPanelTerm(concept)
    setConceptResults(results)
    setConceptPanelOpen(true)
  }

  function navigateToArticle(projectId, pmid) {
    setSelectedProject(projectId)
    setViewMode('project')
    setMiddleTab('articles')
    setSelectedArticle(pmid)
    setConceptPanelOpen(false)
  }

  function handleCreateProject({ name, categories, color }) {
    const id = Date.now()
    setProjects(prev => [...prev, { id, name, categories, color, articles: [] }])
    setSelectedProject(id)
    setViewMode('project')
    setCreatingProject(false)
    setSelectedArticle(null)
  }

  function handleEditProject(id, { name, categories, color }) {
    setProjects(prev =>
      prev.map(p => p.id === id ? { ...p, name, categories, color } : p)
    )
    setEditingProjectId(null)
  }

  // CHANGE 2: Delete project and all associated localStorage data
  function handleDeleteProject(id) {
    const project = projects.find(p => p.id === id)
    if (!project) return

    // Clean up all localStorage keys for this project
    const keysToRemove = []
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      if (key && key.includes(`_${id}`)) {
        keysToRemove.push(key)
      }
    }
    // Also check specific prefixed keys
    const prefixes = ['synthesis_', 'gaps_', 'glossary_', 'concepts_']
    for (const prefix of prefixes) {
      keysToRemove.push(`${prefix}${id}`)
    }
    if (project.articles) {
      for (const a of project.articles) {
        keysToRemove.push(`notes_${id}_${a.pmid}`)
        keysToRemove.push(`summary_${id}_${a.pmid}`)
        keysToRemove.push(`connections_${id}_${a.pmid}`)
        keysToRemove.push(`status_${id}_${a.pmid}`)
        keysToRemove.push(`tags_${id}_${a.pmid}`)
      }
    }
    // Deduplicate and remove
    for (const key of [...new Set(keysToRemove)]) {
      localStorage.removeItem(key)
    }

    const remaining = projects.filter(p => p.id !== id)
    setProjects(remaining)
    setDeletingProjectId(null)

    if (selectedProject === id) {
      if (remaining.length > 0) {
        const next = remaining[0]
        setSelectedProject(next.id)
        setViewMode('project')
        setMiddleTab('articles')
      } else {
        setSelectedProject(null)
        setViewMode('search')
      }
      setSelectedArticle(null)
    }
  }

  async function handleSearchGap(term) {
    setSearchQuery(term)
    setMiddleTab('articles')
    setSelectedArticle(null)
    setViewMode('search')
    setLoading(true)
    try {
      const results = await searchPubMed(term)
      setSearchResults(results)
    } catch {
      setSearchResults([])
    } finally {
      setLoading(false)
    }
  }

  function isArticleSaved(pmid) {
    return selectedProjectData?.articles.some(a => a.pmid === pmid) || false
  }

  return (
    <div className="flex h-screen bg-white text-gray-700 font-[system-ui]">
      {/* Settings gear */}
      <button
        onClick={() => setSettingsOpen(true)}
        className="fixed top-4 right-4 z-40 p-1.5 text-gray-400 hover:text-gray-600 transition-colors cursor-pointer"
        title="Settings"
      >
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9.594 3.94c.09-.542.56-.94 1.11-.94h2.593c.55 0 1.02.398 1.11.94l.213 1.281c.063.374.313.686.645.87.074.04.147.083.22.127.325.196.72.257 1.075.124l1.217-.456a1.125 1.125 0 011.37.49l1.296 2.247a1.125 1.125 0 01-.26 1.431l-1.003.827c-.293.241-.438.613-.43.992a7 7 0 010 .255c-.008.378.137.75.43.991l1.004.827c.424.35.534.955.26 1.43l-1.298 2.247a1.125 1.125 0 01-1.369.491l-1.217-.456c-.355-.133-.75-.072-1.076.124a7 7 0 01-.22.128c-.331.183-.581.495-.644.869l-.213 1.281c-.09.543-.56.941-1.11.941h-2.594c-.55 0-1.019-.398-1.11-.94l-.213-1.281c-.062-.374-.312-.686-.644-.87a7 7 0 01-.22-.127c-.325-.196-.72-.257-1.076-.124l-1.217.456a1.125 1.125 0 01-1.369-.49l-1.297-2.247a1.125 1.125 0 01.26-1.431l1.004-.827c.292-.24.437-.613.43-.991a7 7 0 010-.255c.007-.38-.138-.751-.43-.992l-1.004-.827a1.125 1.125 0 01-.26-1.43l1.297-2.247a1.125 1.125 0 011.37-.491l1.216.456c.356.133.751.072 1.076-.124.072-.044.146-.086.22-.128.332-.183.582-.495.644-.869l.214-1.28z" />
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
        </svg>
      </button>
      <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />

      {/* Left Sidebar - Projects */}
      <div className="w-60 border-r border-gray-200 bg-stone-50/60 flex flex-col shrink-0">
        <div className="px-4 pt-5 pb-4">
          <h1 className="text-base font-semibold text-primary tracking-tight">
            Korta
          </h1>
        </div>

        <div className="px-3 pb-3">
          {creatingProject ? (
            <ProjectEditor
              onSave={handleCreateProject}
              onCancel={() => setCreatingProject(false)}
            />
          ) : (
            <button
              onClick={() => setCreatingProject(true)}
              className="w-full flex items-center justify-center gap-1.5 px-3 py-2 bg-primary text-white text-[13px] font-medium rounded-md hover:bg-primary/85 transition-colors cursor-pointer"
            >
              <span className="text-sm leading-none">+</span>
              New Project
            </button>
          )}
        </div>

        <nav className="flex-1 overflow-y-auto px-1">
          {projects.length === 0 && !creatingProject ? (
            <div className="px-2 pt-8 text-center">
              <p className="text-xs text-gray-400 leading-relaxed">
                Create a project to organize<br />your research articles.
              </p>
            </div>
          ) : (
            projects.map(project => {
              const pColor = getProjectColor(project)
              const pCategories = getProjectCategories(project)

              if (editingProjectId === project.id) {
                return (
                  <div key={project.id} className="px-1 mb-1">
                    <ProjectEditor
                      project={project}
                      onSave={(data) => handleEditProject(project.id, data)}
                      onCancel={() => setEditingProjectId(null)}
                    />
                  </div>
                )
              }

              // Delete confirmation
              if (deletingProjectId === project.id) {
                return (
                  <div key={project.id} className="px-2 py-2 mb-0.5">
                    <p className="text-[12px] text-gray-600 mb-2">Delete this project?</p>
                    <div className="flex gap-2">
                      <button
                        onClick={() => handleDeleteProject(project.id)}
                        className="text-[11px] text-red-500 hover:text-red-600 transition-colors cursor-pointer font-medium"
                      >
                        Yes
                      </button>
                      <button
                        onClick={() => setDeletingProjectId(null)}
                        className="text-[11px] text-gray-400 hover:text-gray-600 transition-colors cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )
              }

              return (
                <div
                  key={project.id}
                  onClick={() => handleSelectProject(project.id)}
                  className={`w-full text-left pl-3 pr-2 py-2 mb-0.5 flex items-start justify-between transition-colors cursor-pointer rounded-r-md group border-l-[3px] ${
                    selectedProject === project.id
                      ? 'bg-black/[0.03]'
                      : 'hover:bg-stone-100'
                  }`}
                  style={{ borderLeftColor: selectedProject === project.id ? pColor : 'transparent' }}
                >
                  <div className="min-w-0 flex-1">
                    <span className={`text-[13px] truncate block ${
                      selectedProject === project.id ? 'text-gray-900 font-medium' : 'text-gray-600'
                    }`}>
                      {project.name}
                    </span>
                    <div className="flex flex-wrap gap-1 mt-0.5">
                      {pCategories.map(cat => (
                        <span
                          key={cat}
                          className="text-[9px] text-gray-400 leading-tight"
                          style={{ color: selectedProject === project.id ? pColor : undefined }}
                        >
                          {cat}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="flex items-center gap-0.5 shrink-0 mt-0.5">
                    <button
                      onClick={e => { e.stopPropagation(); setEditingProjectId(project.id) }}
                      className="p-0.5 text-gray-300 opacity-0 group-hover:opacity-100 hover:text-gray-500 transition-all cursor-pointer"
                      title="Edit project"
                    >
                      <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                      </svg>
                    </button>
                    <button
                      onClick={e => { e.stopPropagation(); setDeletingProjectId(project.id) }}
                      className="p-0.5 text-gray-300 opacity-0 group-hover:opacity-100 hover:text-red-400 transition-all cursor-pointer"
                      title="Delete project"
                    >
                      <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                      </svg>
                    </button>
                    <span className={`text-[11px] tabular-nums ml-0.5 ${
                      selectedProject === project.id ? 'text-gray-500' : 'text-gray-400'
                    }`}>
                      {project.articles.length}
                    </span>
                  </div>
                </div>
              )
            })
          )}
        </nav>

        {/* Cross-Project */}
        <div className="px-3 py-3 border-t border-gray-200">
          <button
            onClick={() => setShowCrossProject(true)}
            className={`w-full text-left px-3 py-2 text-[12px] rounded-md transition-colors cursor-pointer ${
              showCrossProject
                ? 'text-primary bg-primary/5 font-medium'
                : 'text-gray-500 hover:bg-stone-100'
            }`}
          >
            Cross-Project Connections
          </button>
        </div>
      </div>

      {/* Cross-Project full-width panel */}
      {showCrossProject ? (
        <CrossProjectConnections
          projects={projects}
          onClose={() => setShowCrossProject(false)}
        />
      ) : (
      <>
      {/* Middle Panel - Article List / Synthesis */}
      <div className="w-80 border-r border-gray-200 flex flex-col shrink-0">
        <div className="p-3 border-b border-gray-200">
          <form
            onSubmit={e => { e.preventDefault(); handleSearch() }}
            className="relative flex gap-1.5"
          >
            <div className="relative flex-1">
              <svg
                className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
              <input
                type="text"
                placeholder="Search PubMed..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 text-[13px] bg-stone-50 border border-gray-200 rounded-md focus:outline-none focus:ring-1 focus:ring-primary/30 focus:border-primary/40 placeholder-gray-400"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="px-3 py-1.5 bg-primary text-white text-[13px] font-medium rounded-md hover:bg-primary/85 transition-colors cursor-pointer disabled:opacity-50"
            >
              Search
            </button>
          </form>
        </div>

        {/* Project color accent bar */}
        {viewMode === 'project' && selectedProjectData && (
          <div className="h-[3px] bg-primary" />
        )}

        {/* Tab bar — only in project view */}
        {viewMode === 'project' && selectedProjectData && (
          <div className="flex border-b border-gray-200">
            <button
              onClick={() => setMiddleTab('articles')}
              className={`flex-1 py-2 text-[12px] font-medium transition-colors cursor-pointer ${
                middleTab === 'articles'
                  ? 'text-primary border-b-2 border-primary'
                  : 'text-gray-400 hover:text-gray-600'
              }`}
            >
              Articles
            </button>
            <button
              onClick={() => setMiddleTab('synthesis')}
              className={`flex-1 py-2 text-[12px] font-medium transition-colors cursor-pointer ${
                middleTab === 'synthesis'
                  ? 'text-primary border-b-2 border-primary'
                  : 'text-gray-400 hover:text-gray-600'
              }`}
            >
              Synthesis
            </button>
            <button
              onClick={() => setMiddleTab('glossary')}
              className={`flex-1 py-2 text-[12px] font-medium transition-colors cursor-pointer ${
                middleTab === 'glossary'
                  ? 'text-primary border-b-2 border-primary'
                  : 'text-gray-400 hover:text-gray-600'
              }`}
            >
              Glossary
            </button>
          </div>
        )}

        {/* Context bar */}
        {middleTab === 'articles' && viewMode === 'project' && selectedProjectData && (
          <div className="px-4 py-2 border-b border-gray-100 flex items-center justify-between">
            <span className="text-[11px] text-gray-400">
              {selectedProjectData.name} — {selectedProjectData.articles.length} saved
            </span>
            <div className="flex items-center gap-1.5">
              {[['all', 'All'], ['reading', 'Reading'], ['done', 'Done']].map(([key, label]) => (
                <button
                  key={key}
                  onClick={() => setStatusFilter(key)}
                  className={`px-2 py-0.5 rounded-full text-[10px] transition-colors cursor-pointer ${
                    statusFilter === key
                      ? 'bg-gray-200 text-gray-700'
                      : 'text-gray-400 hover:bg-gray-100 hover:text-gray-500'
                  }`}
                >
                  {label}
                </button>
              ))}
              <select
                value={tagFilter}
                onChange={e => setTagFilter(e.target.value)}
                className="text-[10px] text-gray-500 bg-transparent border border-gray-200 rounded-full px-2 py-0.5 cursor-pointer focus:outline-none focus:border-gray-300"
              >
                <option value="">All tags</option>
                {SUGGESTED_TAGS.map(tag => (
                  <option key={tag} value={tag}>{tag}</option>
                ))}
              </select>
            </div>
          </div>
        )}
        {/* Project search */}
        {middleTab === 'articles' && viewMode === 'project' && selectedProjectData && selectedProjectData.articles.length > 0 && (
          <div className="px-3 py-2 border-b border-gray-100">
            <div className="relative">
              <svg className="absolute left-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-300" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
              <input
                type="text"
                value={projectSearch}
                onChange={e => setProjectSearch(e.target.value)}
                placeholder="Search in this project..."
                className="w-full pl-7 pr-7 py-1.5 text-[12px] bg-stone-50/60 border border-gray-200 rounded-md focus:outline-none focus:border-gray-300 placeholder:text-gray-300"
              />
              {projectSearch && (
                <button
                  onClick={() => setProjectSearch('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-300 hover:text-gray-500 cursor-pointer"
                >
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              )}
            </div>
          </div>
        )}

        {middleTab === 'articles' && viewMode === 'search' && searchResults.length > 0 && (
          <div className="px-4 py-2 border-b border-gray-100">
            <span className="text-[11px] text-gray-400">{searchResults.length} results</span>
          </div>
        )}

        {/* Synthesis tab */}
        {middleTab === 'synthesis' && viewMode === 'project' && selectedProjectData ? (
          <ProjectSynthesis
            projectId={selectedProject}
            articles={selectedProjectData.articles}
            onSearchGap={handleSearchGap}
            project={selectedProjectData}
            onConceptClick={handleConceptClick}
          />
        ) : middleTab === 'glossary' && viewMode === 'project' && selectedProjectData ? (
          <ProjectGlossary projectId={selectedProject} />
        ) : (
          /* Articles tab */
          <div className="flex-1 overflow-y-auto">
            {loading ? (
              <div className="flex items-center justify-center h-full">
                <div className="flex items-center gap-2 text-xs text-gray-400">
                  <svg className="w-4 h-4 animate-spin text-primary/50" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                  </svg>
                  Searching PubMed...
                </div>
              </div>
            ) : displayedArticles.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full px-6">
                <p className="text-xs text-gray-400 text-center leading-relaxed">
                  {viewMode === 'project' && projectSearch
                    ? 'No articles match your search.'
                    : viewMode === 'project'
                    ? 'No saved articles yet.\nSearch PubMed and save articles here.'
                    : 'Search PubMed to find articles.'}
                </p>
              </div>
            ) : (
              displayedArticles.map(article => (
                <div
                  key={article.pmid}
                  className={`relative px-4 py-3 border-b border-gray-100 transition-colors cursor-pointer group ${
                    selectedArticle === article.pmid
                      ? 'bg-primary/5 border-l-2 border-l-primary'
                      : 'hover:bg-stone-50 border-l-2 border-l-transparent'
                  }`}
                  onClick={() => setSelectedArticle(article.pmid)}
                >
                  <h3 className={`text-[13px] leading-snug mb-1 pr-12 ${
                    selectedArticle === article.pmid
                      ? 'text-gray-900 font-medium'
                      : 'text-gray-700'
                  }`}>
                    {viewMode === 'project' && projectSearch ? highlightText(article.title, projectSearch) : article.title}
                  </h3>
                  <p className="text-[11px] text-gray-400 mb-0.5 truncate">
                    {article.authors.slice(0, 3).join(', ')}
                    {article.authors.length > 3 ? ' et al.' : ''}
                  </p>
                  <div className="flex items-center gap-1.5 text-[11px] text-gray-400">
                    <span className="truncate">{article.journal}</span>
                    {article.year && <><span>·</span><span>{article.year}</span></>}
                  </div>

                  {/* Tags on card */}
                  {viewMode === 'project' && getArticleTags(article.pmid).length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-1.5">
                      {getArticleTags(article.pmid).map(tag => (
                        <span key={tag} className={`inline-block px-1.5 py-0 rounded-full text-[9px] leading-relaxed ${TAG_COLORS[tag] || DEFAULT_TAG_COLOR}`}>
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Reading status dot */}
                  {viewMode === 'project' && (
                    <button
                      onClick={e => { e.stopPropagation(); cycleArticleStatus(article.pmid) }}
                      className="absolute top-3 right-3 cursor-pointer"
                      title={getArticleStatus(article.pmid)}
                    >
                      <span className={`inline-block w-2.5 h-2.5 rounded-full ${
                        { unread: 'bg-gray-300', reading: 'bg-blue-400', done: 'bg-emerald-400' }[getArticleStatus(article.pmid)]
                      }`} />
                    </button>
                  )}

                  {/* Save button / hint */}
                  {viewMode === 'search' && (
                    <div className="absolute top-3 right-3">
                      {saveHint === article.pmid ? (
                        <span className="text-[10px] text-amber-600/80">Select a project first</span>
                      ) : isArticleSaved(article.pmid) ? (
                        <span className="text-[11px] text-primary/50">✓ Saved</span>
                      ) : (
                        <button
                          onClick={e => { e.stopPropagation(); handleSaveToProject(article) }}
                          className="text-[11px] text-gray-400 opacity-0 group-hover:opacity-100 hover:text-primary transition-all cursor-pointer"
                        >
                          + Save
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        )}
      </div>

      {/* Right Panel - Article Detail */}
      <div className="flex-1 flex flex-col min-w-0">
        {activeArticle ? (
          <>
            <div className="px-6 pt-6 pb-5 border-b border-gray-200">
              <h2 className="text-lg font-semibold text-gray-900 leading-snug mb-2">
                {activeArticle.title}
              </h2>
              <div className="flex items-center gap-1.5 text-[13px] text-gray-500 mb-2">
                <span className="text-primary font-medium">{activeArticle.journal}</span>
                {activeArticle.year && <><span>·</span><span>{activeArticle.year}</span></>}
              </div>
              <p className="text-[12px] text-gray-400 leading-relaxed">
                {activeArticle.authors.join(', ')}
              </p>
              <div className="mt-2">
                <span className="text-[11px] text-gray-400">PMID: {activeArticle.pmid}</span>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
              <div>
                <h3 className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider mb-2">
                  Abstract
                </h3>
                <p className="text-[13px] text-gray-600 leading-relaxed whitespace-pre-line">
                  {activeArticle.abstract}
                </p>
              </div>

              {/* Tags */}
              {viewMode === 'project' && selectedProject && (
                <div>
                  <h3 className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider mb-2">
                    Tags
                  </h3>
                  {getArticleTags(activeArticle.pmid).length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mb-2">
                      {getArticleTags(activeArticle.pmid).map(tag => (
                        <span key={tag} className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] ${TAG_COLORS[tag] || DEFAULT_TAG_COLOR}`}>
                          {tag}
                          <button
                            onClick={() => removeArticleTag(activeArticle.pmid, tag)}
                            className="hover:opacity-70 cursor-pointer leading-none"
                          >
                            &times;
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                  <div className="flex flex-wrap gap-1 mb-2">
                    {SUGGESTED_TAGS.filter(t => !getArticleTags(activeArticle.pmid).includes(t)).map(tag => (
                      <button
                        key={tag}
                        onClick={() => addArticleTag(activeArticle.pmid, tag)}
                        className="px-2 py-0.5 rounded-full text-[10px] text-gray-400 border border-gray-200 hover:border-gray-300 hover:text-gray-500 transition-colors cursor-pointer"
                      >
                        + {tag}
                      </button>
                    ))}
                  </div>
                  <input
                    type="text"
                    value={tagInput}
                    onChange={e => setTagInput(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === 'Enter' && tagInput.trim()) {
                        addArticleTag(activeArticle.pmid, tagInput)
                        setTagInput('')
                      }
                    }}
                    placeholder="Add custom tag..."
                    className="w-full text-[12px] text-gray-600 border border-gray-200 rounded-md px-2.5 py-1.5 focus:outline-none focus:border-gray-300 placeholder:text-gray-300"
                  />
                </div>
              )}

              <ArticleSummary
                projectId={selectedProject}
                pmid={activeArticle.pmid}
                title={activeArticle.title}
                abstract={activeArticle.abstract}
              />

              {selectedProjectData && (
                <ArticleConnections
                  projectId={selectedProject}
                  pmid={activeArticle.pmid}
                  title={activeArticle.title}
                  abstract={activeArticle.abstract}
                  projectArticles={selectedProjectData.articles}
                />
              )}

              <ArticleNotes
                projectId={selectedProject}
                pmid={activeArticle.pmid}
              />
            </div>
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center">
            <p className="text-xs text-gray-400">
              Select an article to view details
            </p>
          </div>
        )}
      </div>
      </>
      )}

      {/* Linked Concepts Panel */}
      {conceptPanelOpen && (
        <div className="fixed inset-0 z-40 flex justify-end">
          <div className="absolute inset-0 bg-black/20" onClick={() => setConceptPanelOpen(false)} />
          <div className="relative w-96 max-w-full bg-white shadow-xl flex flex-col h-full">
            <div className="flex items-center justify-between px-5 pt-5 pb-3 border-b border-gray-200">
              <div>
                <h2 className="text-[13px] font-semibold text-gray-800">Linked Concept</h2>
                <p className="text-[12px] text-primary mt-0.5">{conceptPanelTerm}</p>
              </div>
              <button
                onClick={() => setConceptPanelOpen(false)}
                className="text-gray-400 hover:text-gray-600 cursor-pointer"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">
              {conceptResults.length === 0 ? (
                <div className="flex items-center justify-center h-full px-6">
                  <p className="text-[12px] text-gray-400 text-center">No articles mention this concept.</p>
                </div>
              ) : (
                <div className="px-4 py-3 space-y-1">
                  <p className="text-[11px] text-gray-400 mb-2">{conceptResults.length} article{conceptResults.length !== 1 ? 's' : ''} across all projects</p>
                  {conceptResults.map((r, i) => (
                    <button
                      key={`${r.projectId}_${r.pmid}_${i}`}
                      onClick={() => navigateToArticle(r.projectId, r.pmid)}
                      className="w-full text-left px-3 py-3 rounded-lg border border-gray-100 hover:border-primary/30 hover:bg-primary/3 transition-colors cursor-pointer group"
                    >
                      <h4 className="text-[12px] font-medium text-gray-800 leading-snug mb-1 group-hover:text-primary transition-colors">
                        {r.title}
                      </h4>
                      <span className="text-[10px] text-gray-400">{r.projectName}</span>
                      {r.sentence && (
                        <p className="text-[11px] text-gray-500 leading-relaxed mt-1.5">
                          {highlightConcept(r.sentence, conceptPanelTerm)}
                        </p>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Quick Capture FAB */}
      <button
        onClick={() => { setQuickCaptureOpen(o => !o); setQuickCaptureMsg(null) }}
        className="fixed bottom-6 right-6 w-11 h-11 rounded-full bg-primary text-white shadow-lg hover:shadow-xl flex items-center justify-center transition-all cursor-pointer z-50"
      >
        <svg className={`w-5 h-5 transition-transform ${quickCaptureOpen ? 'rotate-45' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
        </svg>
      </button>

      {/* Quick Capture Popup */}
      {quickCaptureOpen && (
        <div className="fixed bottom-20 right-6 w-80 bg-white border border-gray-200 rounded-xl shadow-xl z-50">
          <div className="flex items-center justify-between px-4 pt-3 pb-2">
            <span className="text-[12px] font-medium text-gray-700">Quick Capture</span>
            <button
              onClick={() => setQuickCaptureOpen(false)}
              className="text-gray-400 hover:text-gray-600 cursor-pointer"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
          <div className="px-4 pb-4">
            <input
              type="text"
              value={quickCaptureInput}
              onChange={e => setQuickCaptureInput(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') handleQuickCapture() }}
              placeholder="Paste a PubMed URL or PMID"
              disabled={quickCaptureLoading}
              className="w-full text-[12px] text-gray-600 border border-gray-200 rounded-lg px-3 py-2 focus:outline-none focus:border-gray-300 placeholder:text-gray-300 disabled:opacity-50"
              autoFocus
            />
            {quickCaptureLoading && (
              <div className="flex items-center gap-1.5 mt-2">
                <svg className="w-3.5 h-3.5 animate-spin text-primary/50" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
                <span className="text-[11px] text-gray-400">Fetching article...</span>
              </div>
            )}
            {quickCaptureMsg && !quickCaptureLoading && (
              <p className={`text-[11px] mt-2 ${quickCaptureMsg.startsWith('Saved') ? 'text-emerald-500' : 'text-amber-600'}`}>
                {quickCaptureMsg}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

export default App
