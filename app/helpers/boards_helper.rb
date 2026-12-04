module BoardsHelper
  ROLE_NAMES = { "owner" => "Owner", "manager" => "Manager", "editor" => "Editor", "viewer" => "Viewer" }.freeze
  LINK_ROLE_OPTIONS = [
    [ "Can view", "viewer" ],
    [ "Can edit", "editor" ],
    [ "Can edit and manage pages", "manager" ]
  ].freeze

  def role_name(role) = ROLE_NAMES.fetch(role)

  def board_filter_link(label, filter)
    current = @filter == filter
    link_to label, boards_path(filter: filter == "all" ? nil : filter, q: @query.presence),
            class: [ "tab", ("is-current" if current) ], aria: { current: (current ? "page" : nil) }
  end

  def board_byline(board)
    board.owner_token == current_token ? "Your board" : "by #{board.owner_name}"
  end
end
