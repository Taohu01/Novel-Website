import { useRef, useState } from 'react'
import { useToast } from '../context/ToastContext'
import { api } from './api'

// Opens the file picker, uploads one image and hands its URL to `onUploaded`.
// Spread `inputProps` onto a hidden <input>, then call `open()` from any button.
export function useUpload(onUploaded) {
  const ref = useRef(null)
  const [busy, setBusy] = useState(false)
  const toast = useToast()

  async function onChange(event) {
    const file = event.target.files[0]
    event.target.value = ''
    if (!file) return
    setBusy(true)
    try {
      const { url } = await api.upload(file)
      onUploaded(url)
    } catch (err) {
      toast(err.message, { tone: 'error' })
    } finally {
      setBusy(false)
    }
  }

  return {
    busy,
    open: () => ref.current?.click(),
    inputProps: {
      ref,
      type: 'file',
      accept: 'image/png,image/jpeg,image/webp,image/gif',
      onChange,
      className: 'hidden',
    },
  }
}
