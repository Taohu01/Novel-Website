// Product name shown in the header, page titles and the landing page. Rename freely.
export const APP_NAME = "Kafe-The'rah"

export const CHAPTER_STATUSES = [
  { value: 'planned', label: 'Planned' },
  { value: 'drafting', label: 'Drafting' },
  { value: 'revising', label: 'Revising' },
  { value: 'done', label: 'Done' },
]

export const CHARACTER_ROLES = [
  { value: 'protagonist', label: 'Protagonist' },
  { value: 'antagonist', label: 'Antagonist' },
  { value: 'supporting', label: 'Supporting' },
  { value: 'minor', label: 'Minor' },
]

// Keep in step with GENRES in backend/src/routes/novels.js (the server only accepts these).
export const GENRES = [
  'Fantasy',
  'Romance',
  'Science fiction',
  'Mystery',
  'Thriller',
  'Horror',
  'Drama',
  'Adventure',
  'Action',
  'Historical',
  'Comedy',
  'Slice of life',
  'Young adult',
  "Boys' love",
  "Girls' love",
  'Fan fiction',
  'Poetry',
  'Other',
]
