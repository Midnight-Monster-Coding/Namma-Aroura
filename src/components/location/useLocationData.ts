import { useCallback, useEffect, useState } from 'react'
import { getStateIndex, getStates, getVillages } from '../../features/location/locationService'
import type { StateIndex, StateSummary, Village } from '../../features/location/types'

export interface Loaded<T> { data: T | null; loading: boolean; error: boolean; retry: () => void }

/** Generic "load once, show loading/error, allow retry" hook for the static LGD files. */
function useLoad<T>(load: (() => Promise<T>) | null, key: string): Loaded<T> {
  const [data, setData] = useState<T | null>(null)
  const [loading, setLoading] = useState(!!load)
  const [error, setError] = useState(false)
  const [n, setN] = useState(0)
  useEffect(() => {
    if (!load) { setData(null); setLoading(false); setError(false); return }
    let live = true
    setLoading(true); setError(false)
    load().then((d) => { if (live) { setData(d); setLoading(false) } }, () => { if (live) { setError(true); setLoading(false) } })
    return () => { live = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, n])
  const retry = useCallback(() => setN((x) => x + 1), [])
  return { data, loading, error, retry }
}

export const useStates = () => useLoad<StateSummary[]>(getStates, 'states')
export const useStateIndex = (code: number | null) => useLoad<StateIndex>(code ? () => getStateIndex(code) : null, `s${code}`)
export const useVillages = (s: number | null, d: number | null, b: number | null) =>
  useLoad<Village[]>(s && d && b ? () => getVillages(s, d, b) : null, `v${s}-${d}-${b}`)
