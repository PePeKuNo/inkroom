require "test_helper"

class IdentityFlowTest < ActionDispatch::IntegrationTest
  test "visitors without a name are asked for one and sent back" do
    get board_path(create_board)
    assert_redirected_to %r{/identity/new\?return_to=}
    post identity_path, params: { nickname: "  Leo ", return_to: "/boards" }
    assert_redirected_to "/boards"
    get root_path
    assert_response :success
    assert_select ".me__name", "Leo"
  end

  test "blank names are rejected" do
    post identity_path, params: { nickname: "   " }
    assert_response :unprocessable_content
    assert_select ".field-error"
  end

  test "return_to cannot point to another site" do
    post identity_path, params: { nickname: "Leo", return_to: "//evil.example" }
    assert_redirected_to root_path
  end
end
