import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  HeadingLevel,
  PageBreak,
  AlignmentType,
} from 'docx'
import { saveAs } from 'file-saver'
import { getProjectColor, getProjectCategories, COLORS } from './theme'
import { loadGlossary } from './glossary'

function getColorName(hex) {
  const found = COLORS.find(c => c.value === hex)
  return found ? found.name : 'Custom'
}

export async function exportProjectToDocx(project) {
  const projectId = project.id
  const articles = project.articles || []
  const pColor = getProjectColor(project)
  const pCategories = getProjectCategories(project)
  const colorName = getColorName(pColor)

  const sections = []

  // --- 1) Title page ---
  const titleChildren = [
    new Paragraph({
      children: [new TextRun({ text: project.name, bold: true, size: 48 })],
      heading: HeadingLevel.TITLE,
      spacing: { after: 200 },
    }),
    new Paragraph({
      children: [
        new TextRun({ text: pCategories.join(', '), size: 24, color: pColor.replace('#', '') }),
        new TextRun({ text: `  •  ${colorName}`, size: 24, color: '999999' }),
      ],
      spacing: { after: 400 },
    }),
    new Paragraph({
      children: [
        new TextRun({
          text: `Exported ${new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}`,
          size: 20,
          color: '999999',
        }),
      ],
      spacing: { after: 200 },
    }),
    new Paragraph({
      children: [
        new TextRun({
          text: `${articles.length} article${articles.length !== 1 ? 's' : ''}`,
          size: 20,
          color: '999999',
        }),
      ],
    }),
  ]

  sections.push({ children: titleChildren })

  // --- 2) Article List ---
  if (articles.length > 0) {
    const articleChildren = [
      new Paragraph({
        children: [new TextRun({ text: 'Article List', bold: true, size: 32 })],
        heading: HeadingLevel.HEADING_1,
        pageBreakBefore: true,
        spacing: { after: 300 },
      }),
    ]

    for (const a of articles) {
      articleChildren.push(
        new Paragraph({
          children: [new TextRun({ text: a.title, bold: true, size: 24 })],
          heading: HeadingLevel.HEADING_2,
          spacing: { before: 200, after: 100 },
        }),
        new Paragraph({
          children: [
            new TextRun({ text: a.authors?.join(', ') || '', size: 20, color: '666666' }),
          ],
          spacing: { after: 60 },
        }),
        new Paragraph({
          children: [
            new TextRun({ text: a.journal || '', italics: true, size: 20, color: '666666' }),
            new TextRun({ text: a.year ? `  •  ${a.year}` : '', size: 20, color: '666666' }),
            new TextRun({ text: a.pmid ? `  •  PMID: ${a.pmid}` : '', size: 20, color: '999999' }),
          ],
          spacing: { after: 100 },
        }),
        new Paragraph({
          children: [new TextRun({ text: a.abstract || 'No abstract available.', size: 20 })],
          spacing: { after: 200 },
        }),
      )
    }

    sections.push({ children: articleChildren })
  }

  // --- 3) User Notes ---
  const notesEntries = []
  for (const a of articles) {
    const notes = localStorage.getItem(`notes_${projectId}_${a.pmid}`) || ''
    if (notes.trim()) {
      notesEntries.push({ title: a.title, notes })
    }
  }

  if (notesEntries.length > 0) {
    const notesChildren = [
      new Paragraph({
        children: [new TextRun({ text: 'User Notes', bold: true, size: 32 })],
        heading: HeadingLevel.HEADING_1,
        pageBreakBefore: true,
        spacing: { after: 300 },
      }),
    ]

    for (const entry of notesEntries) {
      notesChildren.push(
        new Paragraph({
          children: [new TextRun({ text: entry.title, bold: true, size: 24 })],
          heading: HeadingLevel.HEADING_2,
          spacing: { before: 200, after: 100 },
        }),
        new Paragraph({
          children: [new TextRun({ text: entry.notes, size: 20 })],
          spacing: { after: 200 },
        }),
      )
    }

    sections.push({ children: notesChildren })
  }

  // --- 4) AI Summaries ---
  const summaryEntries = []
  for (const a of articles) {
    const raw = localStorage.getItem(`summary_${projectId}_${a.pmid}`)
    if (raw) {
      try {
        const parsed = JSON.parse(raw)
        if (Array.isArray(parsed) && parsed.length > 0) {
          summaryEntries.push({ title: a.title, sections: parsed })
        }
      } catch { /* skip */ }
    }
  }

  if (summaryEntries.length > 0) {
    const summaryChildren = [
      new Paragraph({
        children: [new TextRun({ text: 'AI Summaries', bold: true, size: 32 })],
        heading: HeadingLevel.HEADING_1,
        pageBreakBefore: true,
        spacing: { after: 300 },
      }),
    ]

    for (const entry of summaryEntries) {
      summaryChildren.push(
        new Paragraph({
          children: [new TextRun({ text: entry.title, bold: true, size: 24 })],
          heading: HeadingLevel.HEADING_2,
          spacing: { before: 200, after: 100 },
        }),
      )
      for (const s of entry.sections) {
        summaryChildren.push(
          new Paragraph({
            children: [new TextRun({ text: s.heading, bold: true, size: 22 })],
            spacing: { before: 120, after: 60 },
          }),
          new Paragraph({
            children: [new TextRun({ text: s.content, size: 20 })],
            spacing: { after: 100 },
          }),
        )
      }
    }

    sections.push({ children: summaryChildren })
  }

  // --- 5) Project Synthesis ---
  const synthRaw = localStorage.getItem(`synthesis_${projectId}`)
  if (synthRaw) {
    try {
      const synthSections = JSON.parse(synthRaw)
      if (Array.isArray(synthSections) && synthSections.length > 0) {
        const synthChildren = [
          new Paragraph({
            children: [new TextRun({ text: 'Project Synthesis', bold: true, size: 32 })],
            heading: HeadingLevel.HEADING_1,
            pageBreakBefore: true,
            spacing: { after: 300 },
          }),
        ]

        for (const s of synthSections) {
          synthChildren.push(
            new Paragraph({
              children: [new TextRun({ text: s.heading, bold: true, size: 24 })],
              heading: HeadingLevel.HEADING_2,
              spacing: { before: 200, after: 100 },
            }),
            new Paragraph({
              children: [new TextRun({ text: s.content, size: 20 })],
              spacing: { after: 200 },
            }),
          )
        }

        sections.push({ children: synthChildren })
      }
    } catch { /* skip */ }
  }

  // --- 6) Research Gaps ---
  const gapsRaw = localStorage.getItem(`gaps_${projectId}`)
  if (gapsRaw) {
    try {
      const gapsList = JSON.parse(gapsRaw)
      if (Array.isArray(gapsList) && gapsList.length > 0) {
        const gapsChildren = [
          new Paragraph({
            children: [new TextRun({ text: 'Research Gaps', bold: true, size: 32 })],
            heading: HeadingLevel.HEADING_1,
            pageBreakBefore: true,
            spacing: { after: 300 },
          }),
        ]

        for (let i = 0; i < gapsList.length; i++) {
          const gap = gapsList[i]
          gapsChildren.push(
            new Paragraph({
              children: [new TextRun({ text: `${i + 1}. ${gap.term}`, bold: true, size: 22 })],
              spacing: { before: 150, after: 60 },
            }),
            new Paragraph({
              children: [new TextRun({ text: gap.reason, size: 20, color: '555555' })],
              spacing: { after: 150 },
            }),
          )
        }

        sections.push({ children: gapsChildren })
      }
    } catch { /* skip */ }
  }

  // --- 7) Glossary ---
  const glossary = loadGlossary(projectId)
  if (glossary.length > 0) {
    const glossaryChildren = [
      new Paragraph({
        children: [new TextRun({ text: 'Glossary', bold: true, size: 32 })],
        heading: HeadingLevel.HEADING_1,
        pageBreakBefore: true,
        spacing: { after: 300 },
      }),
    ]

    for (const entry of glossary) {
      glossaryChildren.push(
        new Paragraph({
          children: [
            new TextRun({ text: entry.term, bold: true, size: 20 }),
            new TextRun({ text: ` — ${entry.definition}`, size: 20, color: '555555' }),
          ],
          spacing: { after: 100 },
        }),
      )
    }

    sections.push({ children: glossaryChildren })
  }

  // Build document
  const doc = new Document({
    sections: sections.map(s => ({
      properties: {},
      children: s.children,
    })),
  })

  const blob = await Packer.toBlob(doc)
  const date = new Date().toISOString().slice(0, 10)
  const filename = `${project.name.replace(/\s+/g, '_')}_${date}.docx`
  saveAs(blob, filename)
}
