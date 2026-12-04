import { Controller } from "@hotwired/stimulus"

export default class extends Controller {
  connect() {
    this.timer = setTimeout(() => this.element.classList.add("is-leaving"), 3500)
    this.removal = setTimeout(() => this.element.remove(), 4000)
  }

  disconnect() {
    clearTimeout(this.timer)
    clearTimeout(this.removal)
  }
}
