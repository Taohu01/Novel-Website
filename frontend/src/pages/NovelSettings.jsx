import { Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useNavigate, useOutletContext } from 'react-router-dom'
import ImagePicker from '../components/ImagePicker'
import { GenreSelect } from '../components/ui'
import { useToast } from '../context/ToastContext'
import { api } from '../lib/api'
import { colorFor } from '../lib/format'

export default function NovelSettings() {
  const { novel, setNovel } = useOutletContext()
  const navigate = useNavigate()
  const toast = useToast()
  const [form, setForm] = useState({
    title: novel.title,
    genre: novel.genre,
    description: novel.description,
    coverUrl: novel.coverUrl,
  })
  const [busy, setBusy] = useState(false)
  const set = (patch) => setForm((f) => ({ ...f, ...patch }))
  const dirty = Object.keys(form).some((k) => form[k] !== novel[k])

  async function save(e) {
    e.preventDefault()
    setBusy(true)
    try {
      setNovel(await api.patch(`/novels/${novel.id}`, form))
      toast('Novel details saved')
    } catch (err) {
      toast(err.message, { tone: 'error' })
    } finally {
      setBusy(false)
    }
  }

  async function remove() {
    try {
      await api.delete(`/novels/${novel.id}`)
      navigate('/novels')
      toast(`“${novel.title}” moved to the Trash`, {
        action: {
          label: 'Undo',
          onClick: () => api.post(`/trash/novel/${novel.id}/restore`).then(() => navigate(`/novels/${novel.id}`)),
        },
      })
    } catch (err) {
      toast(err.message, { tone: 'error' })
    }
  }

  return (
    <div className="max-w-2xl">
      <form onSubmit={save} className="card space-y-4 p-4 sm:p-6">
        <div className="flex flex-col gap-5 sm:flex-row">
          <ImagePicker value={form.coverUrl} onChange={(coverUrl) => set({ coverUrl })} label="cover">
            {form.coverUrl ? (
              <img src={form.coverUrl} alt="Cover" className="h-40 w-28 rounded-md object-cover shadow-sm" />
            ) : (
              <span
                aria-hidden="true"
                style={{ background: colorFor(form.title) }}
                className="flex h-40 w-28 items-end rounded-md p-2 font-serif text-sm font-semibold text-white/90 shadow-sm"
              >
                <span className="line-clamp-5">{form.title}</span>
              </span>
            )}
          </ImagePicker>
          <div className="min-w-0 flex-1 space-y-4">
            <label className="block text-sm font-medium">
              Title
              <input required maxLength={200} value={form.title} onChange={(e) => set({ title: e.target.value })} className="input mt-1" />
            </label>
            <label className="block text-sm font-medium">
              Genre
              <GenreSelect value={form.genre} onChange={(genre) => set({ genre })} />
            </label>
          </div>
        </div>
        <label className="block text-sm font-medium">
          Description
          <textarea
            maxLength={5000}
            rows={5}
            value={form.description}
            onChange={(e) => set({ description: e.target.value })}
            placeholder="What is this story about?"
            className="input mt-1 resize-y"
          />
        </label>
        <div className="flex justify-end">
          <button disabled={busy || !dirty || !form.title.trim()} className="btn btn-primary">
            Save changes
          </button>
        </div>
      </form>

      <section className="mt-8 rounded-xl border border-danger/30 p-4 sm:p-6">
        <h2 className="font-semibold">Delete this novel</h2>
        <p className="mt-1 text-sm text-muted">The novel, its chapters, characters and notes go to the Trash. You can restore them for 30 days.</p>
        <button onClick={remove} className="btn btn-danger mt-3 border border-danger/30">
          <Trash2 size={16} /> Move to the Trash
        </button>
      </section>
    </div>
  )
}
