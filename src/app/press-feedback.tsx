'use client'

import { useEffect } from 'react'

const motion = {
  primary: { down: 'translateY(2px) scale(.974)', peak: 'translateY(-.6px) scale(1.006)', duration: 215 },
  chip: { down: 'translateY(.6px) scale(.985)', peak: 'translateY(-.2px) scale(1.002)', duration: 155 },
  theme: { down: 'rotate(-9deg)', peak: 'rotate(2deg)', duration: 165 },
}

const stateControls = [
  '[data-press="state"]', '.nav-toggle', '.library-topic-trigger', '.library-actions a.library-button',
  '.guide-toc-toggle', '.pub-disclosure', '.research-index-tabs [role="tab"]', '.terrain-controls button',
  '.hero-figure-toggle', '.fitness-tools button', '.fitness-replay [data-play]', '.fitness-replay [data-best]',
  '.fitness-guide > summary', '.city-button', '.atlas-card-close', '.earth-marker', '.archive-album-cover',
  '.album-dialog button', '.archive-meeting > summary', '.paper-group > summary', '.paper-summary > summary',
  '.payload-admin :is(.btn--icon-only, .nav-toggler, .close-modal-button, .payload-toast-close-button)',
  '.payload-admin .popup-button-list__button', '.payload-admin .btn--withPopup .popup-button',
].join(',')

function surface(button: HTMLElement) {
  if (button.matches(stateControls)) return { face: null }
  if (button.matches('.rs-filters > button')) return { face: button.querySelector(':scope > .rs-chip'), ...motion.chip }
  if (button.matches('.site-theme button')) return { face: button.querySelector(':scope > svg'), ...motion.theme }
  if (button.matches('[data-press="primary"]')) return { face: button.querySelector(':scope > .press-face'), ...motion.primary }
  if (button.matches('.payload-admin :is(.btn--style-primary, .btn--withPopup.btn--style-primary > .btn)')) {
    return { face: button.querySelector(':scope > .btn__content'), ...motion.primary }
  }
}

function unavailable(button: HTMLElement) {
  return !button.isConnected || button.matches(
    ':disabled, [aria-disabled=true], [aria-busy=true], .btn--disabled, .btn--disabled > .btn, .popup-button--disabled, .popup-button-list__disabled',
  )
}

function hit(button: HTMLElement, event: PointerEvent) {
  return button.contains(document.elementFromPoint(event.clientX, event.clientY))
}

// Touch capture can deliver a click to the original target even after a short drag outside.
function outsideClick(event: MouseEvent, up: PointerEvent) {
  if (event instanceof PointerEvent && event.pointerType) {
    return event.pointerType === 'touch' && event.pointerId === up.pointerId
  }
  const source = (event as MouseEvent & { sourceCapabilities?: { firesTouchEvents: boolean } }).sourceCapabilities
  return source?.firesTouchEvents && Math.abs(event.clientX - up.clientX) <= 1 && Math.abs(event.clientY - up.clientY) <= 1
}

export function PressFeedback() {
  useEffect(() => {
    const events = new AbortController()
    const options = { capture: true, signal: events.signal }
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
    const running = new Map<HTMLElement, () => void>()
    let held: { button: HTMLElement; key: number | string; show: (down: boolean) => void; release: () => void } | undefined
    let outside: { button: HTMLElement; up: PointerEvent } | undefined

    function start(event: PointerEvent | KeyboardEvent, key: number | string) {
      outside = undefined
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || !(event.target instanceof Element)) return
      const button = event.target.closest<HTMLElement>('button, a[href], summary')
      if (!button || unavailable(button) || (key === ' ' && button instanceof HTMLAnchorElement)) return
      const visual = surface(button)
      if (!visual) return

      if (held) running.get(held.button)?.()
      running.get(button)?.()
      let animation: Animation | undefined
      const stop = () => {
        if (held?.button === button) held = undefined
        observer.disconnect()
        running.delete(button)
        button.removeAttribute('data-press-down')
        if (animation) {
          animation.onfinish = null
          animation.cancel()
        }
      }

      const observer = new MutationObserver(() => {
        if (unavailable(button)) stop()
      })
      const watch = { attributeFilter: ['disabled', 'aria-disabled', 'aria-busy', 'class'] }
      observer.observe(button, watch)
      const group = button.closest('fieldset, .btn--withPopup')
      if (group) observer.observe(group, watch)

      // Freeze the first frame during the press. Only the visual child moves.
      const show = (down: boolean) => {
        button.toggleAttribute('data-press-down', down)
        animation?.cancel()
        animation = undefined
        if (!down || reduced.matches || !visual.face) return
        animation = visual.face.animate([
          { transform: visual.down, easing: 'cubic-bezier(.18,.68,.29,1)' },
          { transform: visual.peak, offset: .55, easing: 'ease-in-out' },
          { transform: 'none' },
        ], visual.duration)
        animation.pause()
        animation.currentTime = 0
      }

      const release = () => {
        held = undefined
        button.removeAttribute('data-press-down')
        if (!animation || unavailable(button) || reduced.matches) return stop()
        animation.onfinish = stop
        animation.play()
      }

      running.set(button, stop)
      held = { button, key, show, release }
      show(true)
    }

    function reset() {
      outside = undefined
      for (const stop of running.values()) stop()
    }

    document.addEventListener('pointerdown', event => {
      if (event.isPrimary && event.button === 0) start(event, event.pointerId)
    }, options)
    document.addEventListener('pointermove', event => {
      if (held?.key !== event.pointerId) return
      if (!event.buttons) return running.get(held.button)?.()
      const inside = hit(held.button, event)
      if (held.button.hasAttribute('data-press-down') !== inside) held.show(inside)
    }, options)
    document.addEventListener('pointerout', event => {
      if (!event.relatedTarget && held?.key === event.pointerId) held.show(false)
    }, options)
    document.addEventListener('pointerup', event => {
      if (held?.key !== event.pointerId) return
      const { button } = held
      if (hit(button, event)) return held.release()
      running.get(button)?.()
      if (event.pointerType === 'touch' && !button.matches('.earth-marker')) {
        outside = { button, up: event }
        window.setTimeout(() => {
          if (outside?.up === event) outside = undefined
        }, 500)
      }
    }, options)
    function cancelPointer(event: PointerEvent) {
      if (held?.key === event.pointerId) running.get(held.button)?.()
    }
    document.addEventListener('pointercancel', cancelPointer, options)
    document.addEventListener('lostpointercapture', cancelPointer, options)
    document.addEventListener('click', event => {
      const canceled = outside
      outside = undefined
      if (!canceled || !event.isTrusted || !event.detail || event.timeStamp - canceled.up.timeStamp > 500) return
      if (event.target instanceof Node && canceled.button.contains(event.target) && outsideClick(event, canceled.up)) {
        event.preventDefault()
        event.stopPropagation()
      }
    }, options)
    document.addEventListener('keydown', event => {
      if (!event.repeat && (event.key === 'Enter' || event.key === ' ')) start(event, event.key)
    }, options)
    document.addEventListener('keyup', event => {
      if (held?.key !== event.key) return
      if (document.activeElement === held.button) held.release()
      else running.get(held.button)?.()
    }, options)
    document.addEventListener('focusout', event => {
      if (typeof held?.key === 'string' && held.button === event.target) running.get(held.button)?.()
    }, options)
    reduced.addEventListener('change', () => {
      for (const [button, stop] of running) {
        if (held?.button === button) held.show(button.hasAttribute('data-press-down'))
        else stop()
      }
    }, options)
    document.addEventListener('visibilitychange', reset, options)
    window.addEventListener('pagehide', reset, options)
    window.addEventListener('blur', reset, { signal: events.signal })
    document.documentElement.setAttribute('data-press-ready', '')
    return () => {
      events.abort()
      reset()
      document.documentElement.removeAttribute('data-press-ready')
    }
  }, [])

  return null
}
