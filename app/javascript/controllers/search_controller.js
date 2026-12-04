import { Controller } from "@hotwired/stimulus"

// Submits the search form as the person types.
export default class extends Controller {
  submit() {
    clearTimeout(this.timer)
    this.timer = setTimeout(() => this.element.requestSubmit(), 250)
  }
}
