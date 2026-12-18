import { useEffect, useState } from 'react'
import type { ErrCb, Unsub } from '../services/repositories'

/** Subscribe to a store query; returns {data, loading, error}. Pass `null` to stay idle. */
export function useSub<T>(subscribe: ((cb: (v: T) => void, onError: ErrCb) => Unsub) | null, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null)
  const [loading, setLoading] = useState(!!subscribe)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    if (!subscribe) { setData(null); setLoading(false); return }
    setLoading(true); setError(null)
    const u = subscribe((v) => { setData(v); setLoading(false) }, (e) => { setError(e.message); setLoading(false) })
    return u
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
  return { data, loading, error }
}
