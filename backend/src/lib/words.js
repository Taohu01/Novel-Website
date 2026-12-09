// Word counting that works for Thai (no spaces between words) as well as
// space-separated languages: Intl.Segmenter splits by dictionary word.
// Keep in sync with frontend/src/lib/words.js.
const segmenter = new Intl.Segmenter(undefined, { granularity: 'word' })

export function htmlToText(html) {
  return String(html || '')
    .replace(/<(br|\/p|\/h[1-6]|\/li|\/blockquote|hr)[^>]*>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
}

export function countWords(text) {
  let count = 0
  for (const segment of segmenter.segment(text)) if (segment.isWordLike) count++
  return count
}

export const countHtmlWords = (html) => countWords(htmlToText(html))

export const excerpt = (html, length = 180) => {
  const text = htmlToText(html)
  return text.length > length ? `${text.slice(0, length).trimEnd()}…` : text
}
