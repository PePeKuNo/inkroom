require "test_helper"

class BoardTest < ActiveSupport::TestCase
  test "a new board starts with one page" do
    board = create_board
    assert_equal [ 1 ], board.pages.pluck(:position)
    assert_equal 1, board.reload.pages_count
  end

  test "name is squished and required" do
    assert_equal "Big plan", create_board(name: "  Big   plan ").name
    assert_not Board.new(name: " ", owner_token: "t", owner_name: "n").valid?
  end

  test "creator joins as owner, others get the link role" do
    board = create_board(link_role: "viewer")
    assert_equal "owner", board.join("owner-token", "Maya").role
    assert_equal "viewer", board.join("guest", "Leo").role
  end

  test "joining again keeps the role and updates the name" do
    board = create_board
    board.join("guest", "Leo").update!(role: "manager")
    membership = board.join("guest", "Leonard")
    assert_equal "manager", membership.role
    assert_equal "Leonard", membership.name
    assert_equal 1, board.memberships.where(user_token: "guest").count
  end

  test "removing a page renumbers the rest and keeps at least one" do
    board = create_board
    second = board.add_page
    board.add_page
    assert board.remove_page(second)
    assert_equal [ 1, 2 ], board.pages.reload.pluck(:position)
    board.remove_page(board.pages.first)
    assert_not board.remove_page(board.pages.reload.first)
    assert_equal 1, board.pages.count
  end

  test "page count is limited" do
    board = create_board
    board.update_column(:pages_count, Board::MAX_PAGES)
    assert_raises(ActiveRecord::RecordInvalid) { board.reload.add_page }
  end

  test "search and joined_by scopes" do
    roadmap = create_board(name: "Roadmap")
    create_board(name: "Retro")
    roadmap.join("guest", "Leo")
    assert_equal [ roadmap ], Board.search("road").to_a
    assert_equal [ roadmap ], Board.joined_by("guest").to_a
  end
end
