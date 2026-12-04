import { Controller } from "@hotwired/stimulus"

// Opens a <dialog> and closes it on backdrop click.
export default class extends Controller {
  static targets = ["dialog", "autofocus"]

  open() {
    this.dialogTarget.showModal()
    if (this.hasAutofocusTarget) this.autofocusTarget.select()
  }

  close() {
    this.dialogTarget.close()
  }

  backdrop(event) {
    if (event.target === this.dialogTarget) this.close()
  }
}
