// События Метрики (если счётчик подключён).
export function reachGoal(name: string): void {
  const id = import.meta.env.VITE_YANDEX_METRICA_ID
  const w = window as unknown as { ym?: (...args: unknown[]) => void }
  if (!id || typeof w.ym !== 'function') return
  w.ym(Number(id), 'reachGoal', name)
}
