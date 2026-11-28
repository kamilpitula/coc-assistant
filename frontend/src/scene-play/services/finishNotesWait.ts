/** How long "Finish Scene" waits for a pending Keeper notes save before finishing anyway (specs/scene-play/ux.md 25.2). */
export const FINISH_NOTES_WAIT_MS = 5000

/**
 * Resolves with the promise's value when it settles within the wait, and with false when it hangs past it or rejects.
 * A notes save never blocks or fails a finish; the waiter only decides whether the finish reports the notes as saved.
 */
export function settleWithin(promise: Promise<boolean>, ms: number): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    const timer = setTimeout(() => resolve(false), ms)
    promise.then(
      (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      () => {
        clearTimeout(timer)
        resolve(false)
      },
    )
  })
}
