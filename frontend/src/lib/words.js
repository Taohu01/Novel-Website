// Same rules as backend/src/lib/words.js: Intl.Segmenter splits Thai into words too.
const segmenter = new Intl.Segmenter(undefined, { granularity: 'word' })

export function countWords(text) {
  let count = 0
  for (const segment of segmenter.segment(text || '')) if (segment.isWordLike) count++
  return count
}

export function htmlToText(html) {
  const doc = new DOMParser().parseFromString(String(html || '').replace(/<\/(p|h[1-6]|li|blockquote)>/gi, ' $&'), 'text/html')
  return (doc.body.textContent || '').replace(/\s+/g, ' ').trim()
}
