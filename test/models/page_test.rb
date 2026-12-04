require "test_helper"

class PageTest < ActiveSupport::TestCase
  test "accepts image data urls only" do
    page = create_board.pages.first
    assert page.update(thumbnail: TINY_PNG)
    assert_not page.update(thumbnail: "data:text/html;base64,PHNjcmlwdD4=")
  end

  test "decodes the thumbnail" do
    page = create_board.pages.first
    page.update!(thumbnail: TINY_PNG)
    image, mime = page.thumbnail_image
    assert_equal "image/png", mime
    assert image.start_with?("\x89PNG".b)
  end

  test "listed payload reports whether a thumbnail exists" do
    board = create_board
    board.pages.first.update!(thumbnail: TINY_PNG)
    board.add_page
    assert_equal [ true, false ], board.pages.listed.map { |p| p.as_payload[:thumbnail] }
  end
end
