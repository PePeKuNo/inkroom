ENV["RAILS_ENV"] ||= "test"
require_relative "../config/environment"
require "rails/test_help"

module ActiveSupport
  class TestCase
    TINY_PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII="

    parallelize(workers: :number_of_processors)

    def create_board(name: "Roadmap", owner_token: "owner-token", owner_name: "Maya", link_role: "editor")
      Board.create!(name: name, owner_token: owner_token, owner_name: owner_name, link_role: link_role)
    end

    def stroke_data
      { "pts" => [ 0, 0, 10, 10 ], "color" => "#1F2633", "size" => 4 }
    end
  end
end

module SignInHelper
  def sign_in_as(nickname)
    post identity_path, params: { nickname: nickname }
  end
end

class ActionDispatch::IntegrationTest
  include SignInHelper
  TINY_PNG = ActiveSupport::TestCase::TINY_PNG
end
