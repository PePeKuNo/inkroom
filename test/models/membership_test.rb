require "test_helper"

class MembershipTest < ActiveSupport::TestCase
  test "abilities follow the role ladder" do
    board = create_board
    viewer = board.join("v", "Viewer").tap { |m| m.update!(role: "viewer") }
    editor = board.join("e", "Editor").tap { |m| m.update!(role: "editor") }
    manager = board.join("m", "Manager").tap { |m| m.update!(role: "manager") }
    owner = board.join("owner-token", "Owner")

    assert viewer.can?(:view)
    assert_not viewer.can?(:draw)
    assert editor.can?(:draw)
    assert_not editor.can?(:manage_pages)
    assert manager.can?(:manage_pages)
    assert_not manager.can?(:administer)
    assert owner.can?(:administer)
  end

  test "payload never exposes the token" do
    payload = create_board.join("secret-token", "Leo").as_payload
    assert_not_includes payload.values, "secret-token"
    assert_equal 12, payload[:token_hint].length
  end
end
