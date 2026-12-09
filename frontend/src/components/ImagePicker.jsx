import { ImagePlus, LoaderCircle, X } from 'lucide-react'
import { useUpload } from '../lib/useUpload'

// Uploads one image and reports its URL. `children` renders the current picture.
export default function ImagePicker({ value, onChange, label = 'image', children }) {
  const upload = useUpload(onChange)

  return (
    <div className="flex flex-col items-start gap-2">
      {children}
      <div className="flex flex-wrap gap-1">
        <button type="button" onClick={upload.open} disabled={upload.busy} className="btn btn-secondary">
          {upload.busy ? <LoaderCircle size={16} className="animate-spin" /> : <ImagePlus size={16} />}
          {value ? `Change ${label}` : `Add ${label}`}
        </button>
        {value && (
          <button type="button" onClick={() => onChange('')} className="btn btn-ghost">
            <X size={16} /> Remove
          </button>
        )}
      </div>
      <input {...upload.inputProps} />
    </div>
  )
}
