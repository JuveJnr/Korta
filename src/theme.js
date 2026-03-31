export const CATEGORIES = [
  'Neurology',
  'Endocrinology',
  'Oncology',
  'Immunology',
  'Pharmacology',
  'Metabolism',
  'Longevity',
]

export const COLORS = [
  { name: 'Sage Green', value: '#4a7c59' },
  { name: 'Slate Blue', value: '#4a6fa5' },
  { name: 'Terracotta', value: '#a0522d' },
  { name: 'Soft Purple', value: '#7c5cbf' },
  { name: 'Muted Gold', value: '#a08c3a' },
  { name: 'Dusty Rose', value: '#a05c7c' },
  { name: 'Steel Gray', value: '#5c6a7c' },
]

export const DEFAULT_COLOR = '#4a7c59'
export const DEFAULT_CATEGORIES = ['Pharmacology']

export function getProjectColor(project) {
  return project?.color || DEFAULT_COLOR
}

export function getProjectCategories(project) {
  // Handle legacy single-string category
  if (Array.isArray(project?.categories)) return project.categories
  if (project?.category) return [project.category]
  return DEFAULT_CATEGORIES
}
