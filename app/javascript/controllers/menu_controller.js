import { Controller } from "@hotwired/stimulus"

// A <details> dropdown that closes on outside click, Escape, or after picking an item.
export default class extends Controller {
  close() {
    this.element.open = false
  }

  outside(event) {
    if (!this.element.contains(event.target)) this.close()
  }

  confirm(event) {
    if (!window.confirm(event.target.dataset.confirm)) event.preventDefault()
  }
}
