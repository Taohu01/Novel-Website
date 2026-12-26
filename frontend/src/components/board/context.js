import { createContext } from 'react'

// What an element needs from the editor ({ write, grow, endEdit, commit, note }); null in the read-only view on the page.
export const BoardContext = createContext(null)
