import { cable } from "@hotwired/turbo-rails"

// Thin wrapper over the board's Action Cable subscription.
export default class Sync {
  constructor({ boardId, sid, onMessage, onStatus }) {
    this.onMessage = onMessage
    this.onStatus = onStatus
    this.ready = cable.subscribeTo({ channel: "BoardChannel", board_id: boardId, sid }, {
      connected: () => onStatus("connected"),
      disconnected: () => onStatus("disconnected"),
      rejected: () => onStatus("rejected"),
      received: (data) => onMessage(data)
    }).then((subscription) => (this.subscription = subscription))
  }

  send(action, payload = {}) {
    this.subscription?.perform(action, payload)
  }

  disconnect() {
    this.ready.then(() => this.subscription?.unsubscribe())
  }
}

export function throttle(fn, wait) {
  let last = 0, timer = null, lastArgs
  return (...args) => {
    lastArgs = args
    const now = performance.now()
    const remaining = wait - (now - last)
    if (remaining <= 0) {
      clearTimeout(timer)
      timer = null
      last = now
      fn(...lastArgs)
    } else if (!timer) {
      timer = setTimeout(() => {
        last = performance.now()
        timer = null
        fn(...lastArgs)
      }, remaining)
    }
  }
}

export function csrfToken() {
  return document.querySelector('meta[name="csrf-token"]')?.content
}

export async function request(url, { method = "GET", body } = {}) {
  const response = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json", Accept: "application/json", "X-CSRF-Token": csrfToken() },
    body: body && JSON.stringify(body),
    credentials: "same-origin"
  })
  if (!response.ok) {
    let message = "Something went wrong. Try again."
    try { message = (await response.json()).error || message } catch {}
    throw new Error(response.status === 403 ? "You don't have permission to do that." : message)
  }
  return response.status === 204 ? null : response.json()
}
