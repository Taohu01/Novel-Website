import { useEffect, useRef } from 'react'
import { api } from '../lib/api'
import { useApi } from '../lib/useApi'
import { useAutosave } from '../lib/useAutosave'
import AnalysisPanel from './AnalysisPanel'
import BudgetPanel from './BudgetPanel'
import DiaryCalendar from './DiaryCalendar'
import NetWorthPanel from './NetWorthPanel'
import { ErrorMessage, Loading } from './ui'

// The lower half of /notes: the diary calendar, the month's budget, the net worth tables and what they add up to.
export default function DiaryAndMoney() {
  const money = useApi('/money')
  const { setData } = money
  const { status, schedule } = useAutosave((next) => api.put('/money', next))
  const edits = useRef(0)

  // The tables are saved as a whole, so a tab left open would write its old copy over what
  // another tab changed. Coming back to a tab with nothing unsaved fetches the current one.
  useEffect(() => {
    if (status !== 'saved') return
    async function refresh() {
      if (document.visibilityState !== 'visible') return
      const before = edits.current
      const fresh = await api.get('/money').catch(() => null)
      if (fresh && edits.current === before) setData(fresh)
    }
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [status, setData])

  function change(patch) {
    edits.current += 1
    const next = { ...money.data, ...patch }
    money.setData(next)
    schedule(next)
  }

  // The gaps leave room for the clouds that stick out around the calendar card.
  return (
    <div className="grid grid-cols-1 items-start gap-x-14 gap-y-20 pt-8 lg:grid-cols-2">
      <DiaryCalendar />
      {money.data ? (
        <>
          <BudgetPanel budget={money.data.budget} onChange={(budget) => change({ budget })} status={status} />
          <div className="min-w-0 lg:col-span-2">
            <NetWorthPanel assets={money.data.assets} income={money.data.income} onChange={change} status={status} />
          </div>
          <div className="min-w-0 lg:col-span-2">
            <AnalysisPanel money={money.data} onChange={change} />
          </div>
        </>
      ) : money.error ? (
        <ErrorMessage message={money.error} onRetry={money.reload} />
      ) : (
        <Loading />
      )}
    </div>
  )
}
