require "test_helper"

class BoardsFlowTest < ActionDispatch::IntegrationTest
  test "create a board, open it and find it in the list" do
    sign_in_as "Maya"
    post boards_path, params: { board: { name: "Sprint plan", link_role: "viewer" } }
    board = Board.last
    assert_redirected_to board_path(board)
    assert_equal "viewer", board.link_role
    assert_equal "Maya", board.owner_name

    get board_path(board)
    assert_response :success
    assert_select "[data-controller=board]"

    get root_path(filter: "mine")
    assert_select ".board-card__name", "Sprint plan"
    get root_path(q: "nothing like it")
    assert_select ".board-card", 0
  end

  test "visitors join with the link role and can only do what it allows" do
    board = create_board(link_role: "viewer")
    sign_in_as "Leo"
    get board_path(board)
    assert_equal "viewer", board.memberships.find_by(name: "Leo").role

    get board_page_elements_path(board, board.pages.first), as: :json
    assert_response :success
    post board_pages_path(board), as: :json
    assert_response :forbidden
    patch board_page_thumbnail_path(board, board.pages.first), params: { thumbnail: TINY_PNG }, as: :json
    assert_response :forbidden
    patch board_path(board), params: { board: { name: "Mine now" } }, as: :json
    assert_response :forbidden
    delete board_path(board)
    assert_response :forbidden
  end

  test "managers add and remove pages" do
    board = create_board(link_role: "manager")
    sign_in_as "Leo"
    get board_path(board)
    post board_pages_path(board), as: :json
    assert_response :created
    page = board.pages.last
    delete board_page_path(board, page), as: :json
    assert_response :no_content
    delete board_page_path(board, board.pages.first), as: :json
    assert_response :unprocessable_content
  end

  test "editors upload thumbnails that anyone can fetch" do
    board = create_board
    page = board.pages.first
    sign_in_as "Leo"
    get board_path(board)
    patch board_page_thumbnail_path(board, page), params: { thumbnail: TINY_PNG }, as: :json
    assert_response :no_content
    get board_page_thumbnail_path(board, page, v: 1)
    assert_response :success
    assert_equal "image/png", response.media_type
  end

  test "the owner manages access and deletes the board" do
    sign_in_as "Maya"
    post boards_path, params: { board: { name: "Mine" } }
    board = Board.last
    guest = board.join("guest", "Leo")

    patch board_membership_path(board, guest), params: { membership: { role: "viewer" } }, as: :json
    assert_response :no_content
    assert_equal "viewer", guest.reload.role

    owner = board.memberships.find_by(role: "owner")
    patch board_membership_path(board, owner), params: { membership: { role: "viewer" } }, as: :json
    assert_response :unprocessable_content

    patch board_path(board), params: { board: { name: "Renamed", link_role: "manager" } }, as: :json
    assert_response :no_content
    assert_equal [ "Renamed", "manager" ], board.reload.values_at(:name, :link_role)

    delete board_path(board)
    assert_redirected_to root_path
    assert_not Board.exists?(board.id)
  end
end
