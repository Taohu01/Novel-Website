// Edit one row of a list without mutating it.
export const setRow = (rows, index, patch) => rows.map((row, i) => (i === index ? { ...row, ...patch } : row))
export const dropRow = (rows, index) => rows.filter((_, i) => i !== index)
