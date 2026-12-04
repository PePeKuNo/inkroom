require "test_helper"

class ElementTest < ActiveSupport::TestCase
  setup { @page = create_board.pages.first }

  test "valid element" do
    assert @page.elements.create(uid: "abcdefgh12", kind: "stroke", data: stroke_data, author_token: "t").persisted?
  end

  test "rejects unknown kinds, bad uids and oversized data" do
    assert_not @page.elements.build(uid: "abcdefgh12", kind: "laser", data: stroke_data, author_token: "t").valid?
    assert_not @page.elements.build(uid: "bad uid!", kind: "stroke", data: stroke_data, author_token: "t").valid?
    huge = { "pts" => Array.new(100_000, 123.4) }
    assert_not @page.elements.build(uid: "abcdefgh12", kind: "stroke", data: huge, author_token: "t").valid?
  end
end
