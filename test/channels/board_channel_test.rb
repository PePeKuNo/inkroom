require "test_helper"

class BoardChannelTest < ActionCable::Channel::TestCase
  setup do
    @board = create_board
    @page = @board.pages.first
    @editor = @board.join("editor-token", "Leo")
    stub_connection user_token: "editor-token"
  end

  test "rejects people who never opened the board" do
    stub_connection user_token: "stranger"
    subscribe board_id: @board.id, sid: "s1"
    assert subscription.rejected?
  end

  test "announces the newcomer" do
    assert_broadcasts(BoardChannel.broadcasting_for(@board), 1) do
      subscribe board_id: @board.id, sid: "s1"
    end
    assert subscription.confirmed?
    assert_has_stream_for @board
  end

  test "creates, updates and deletes elements" do
    subscribe board_id: @board.id, sid: "s1"
    perform :create_element, uid: "uid-000001", page_id: @page.id, kind: "stroke", data: stroke_data
    element = @page.elements.sole
    assert_equal "editor-token", element.author_token

    moved = stroke_data.merge("pts" => [ 5, 5, 15, 15 ])
    perform :update_elements, elements: [ { "uid" => "uid-000001", "data" => moved } ]
    assert_equal [ 5, 5, 15, 15 ], element.reload.data["pts"]

    perform :delete_elements, uids: [ "uid-000001" ]
    assert_not Element.exists?(element.id)
  end

  test "creating the same element twice is idempotent" do
    subscribe board_id: @board.id, sid: "s1"
    2.times { perform :create_element, uid: "uid-000001", page_id: @page.id, kind: "stroke", data: stroke_data }
    assert_equal 1, @page.elements.count
  end

  test "viewers cannot draw, even if demoted while connected" do
    subscribe board_id: @board.id, sid: "s1"
    @editor.update!(role: "viewer")
    perform :create_element, uid: "uid-000001", page_id: @page.id, kind: "stroke", data: stroke_data
    assert_equal 0, @page.elements.count
    assert_equal "forbidden", transmissions.last["type"]
  end

  test "cannot touch elements of another board" do
    other = create_board(owner_token: "x").pages.first
    foreign = other.elements.create!(uid: "foreign-01", kind: "stroke", data: stroke_data, author_token: "x")
    subscribe board_id: @board.id, sid: "s1"
    perform :delete_elements, uids: [ "foreign-01" ]
    perform :create_element, uid: "foreign-01", page_id: @page.id, kind: "stroke", data: stroke_data
    assert Element.exists?(foreign.id)
    assert_equal other.id, foreign.reload.page_id
  end
end
