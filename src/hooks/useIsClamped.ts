import { useEffect, useRef, useState } from 'react'

/**
 * Reports whether a line-clamped element is actually cutting copy off, so an
 * expand control only appears where there is something to expand.
 *
 * Measures on mount and on every resize of the element itself, which covers
 * both the column getting narrower and the web font landing after first paint
 * (the clamped box is N line-heights tall, so a font swap resizes it).
 *
 * Pass `isClampApplied: false` while the caller has the clamp turned off. An
 * unclamped element never overflows, so measuring it would read false and take
 * away the control that collapses it again; instead the last reading stands
 * until the clamp is back on.
 */
export function useIsClamped<T extends HTMLElement>(isClampApplied: boolean) {
  const ref = useRef<T>(null)
  const [isClamped, setIsClamped] = useState(false)

  useEffect(() => {
    const element = ref.current
    if (!element || !isClampApplied) return

    // The +1 absorbs sub-pixel line-height rounding, which otherwise reads as
    // overflow on copy that fits exactly.
    const measure = () => setIsClamped(element.scrollHeight > element.clientHeight + 1)
    measure()

    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [isClampApplied])

  return { ref, isClamped }
}
