# Small inline stroke icons (24×24, drawn for this app) so the UI needs no icon font.
module IconsHelper
  ICONS = {
    select: '<path d="M5 3.5l13 6.2-5.6 1.7-2.2 5.6z"/><path d="M12.6 12.6l5 5"/>',
    hand: '<path d="M8 12.5V6a1.5 1.5 0 0 1 3 0v5"/><path d="M11 10.5V4.5a1.5 1.5 0 0 1 3 0v6"/><path d="M14 10.5V6a1.5 1.5 0 0 1 3 0v6.5"/><path d="M17 9a1.5 1.5 0 0 1 3 0v4.5a7 7 0 0 1-7 7h-1a6.5 6.5 0 0 1-5.3-2.8L3.6 14a1.6 1.6 0 0 1 2.5-2l1.9 2"/>',
    stroke: '<path d="M4 20c2.5-.4 3.5-1.6 4.4-2.6L19.2 6.6a2 2 0 0 0-2.8-2.8L5.6 14.6c-1 1-2 2-1.6 5.4z"/><path d="M14.5 5.7l2.8 2.8"/>',
    highlighter: '<path d="M9 15l-4 4h5l2-2"/><path d="M9 15l7.8-10.2a1.9 1.9 0 0 1 2.8-.2l.8.8a1.9 1.9 0 0 1-.2 2.8L10 15.2"/><path d="M8 12l4 4"/>',
    eraser: '<path d="M8.5 20H20"/><path d="M5.2 16.4a2 2 0 0 1 0-2.8l8.4-8.4a2 2 0 0 1 2.8 0l3.4 3.4a2 2 0 0 1 0 2.8L12 19.2a2.8 2.8 0 0 1-4 0z"/><path d="M9.5 9.5l5 5"/>',
    line: '<path d="M5 19L19 5"/>',
    arrow: '<path d="M5 19L19 5"/><path d="M10 5h9v9"/>',
    rect: '<rect x="4" y="5" width="16" height="14" rx="2"/>',
    ellipse: '<ellipse cx="12" cy="12" rx="8.5" ry="7"/>',
    text: '<path d="M5 6.5V5h14v1.5"/><path d="M12 5v14"/><path d="M9.5 19h5"/>',
    sticky: '<path d="M5 4h14a1 1 0 0 1 1 1v9l-6 6H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z"/><path d="M14 20v-5a1 1 0 0 1 1-1h5"/>',
    undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
    redo: '<path d="M15 14l5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    minus: '<path d="M5 12h14"/>',
    fit: '<path d="M4 9V5h4M20 9V5h-4M4 15v4h4M20 15v4h-4"/>',
    share: '<path d="M16 8a3 3 0 1 0 0-.01"/><path d="M8 15a3 3 0 1 0 0-.01"/><path d="M10.7 13.6l2.6-4.2"/><path d="M16 21v-6m-3 3h6"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M3 20a6 6 0 0 1 12 0"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.3A6 6 0 0 1 21 20"/>',
    download: '<path d="M12 4v11M7 10.5l5 5 5-5"/><path d="M5 20h14"/>',
    trash: '<path d="M4 7h16M10 11v6M14 11v6"/><path d="M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12"/><path d="M9 7V4h6v3"/>',
    more: '<circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/>',
    pages: '<rect x="7" y="3" width="13" height="15" rx="2"/><path d="M4 7v12a2 2 0 0 0 2 2h10"/>',
    keyboard: '<rect x="2.5" y="6" width="19" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/>',
    fill: '<path d="M5 12l7-7 7 7-7 7z"/><path d="M5 12h14"/><path d="M20 17.5a1.5 1.5 0 0 1-3 0c0-1 1.5-2.5 1.5-2.5s1.5 1.5 1.5 2.5z"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/>',
    back: '<path d="M15 5l-7 7 7 7"/>',
    sweep: '<path d="M4 20h16"/><path d="M7 16l9.5-9.5a2.1 2.1 0 0 1 3 3L10 19"/><path d="M5 18l2-2"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>'
  }.freeze

  def icon(name, size: 20, **options)
    tag.svg(ICONS.fetch(name.to_sym).html_safe, viewBox: "0 0 24 24", width: size, height: size, fill: "none",
            stroke: "currentColor", "stroke-width": 1.75, "stroke-linecap": "round", "stroke-linejoin": "round",
            "aria-hidden": true, class: [ "icon", options.delete(:class) ], **options)
  end

  def brand_mark(size: 28)
    tag.svg(viewBox: "0 0 32 32", width: size, height: size, "aria-hidden": true, class: "brand-mark") do
      safe_join([
        tag.rect(x: 1, y: 1, width: 30, height: 30, rx: 9, fill: "#1F2633"),
        tag.path(d: "M8 21.5c3-6.5 5.5-10 7.5-10s.5 7 3 7 3-4.5 5.5-6.5", fill: "none", stroke: "#FFD84A", "stroke-width": 3.2, "stroke-linecap": "round", "stroke-linejoin": "round")
      ])
    end
  end
end
