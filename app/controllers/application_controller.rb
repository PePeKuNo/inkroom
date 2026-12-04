class ApplicationController < ActionController::Base
  include Identity

  allow_browser versions: :modern

  stale_when_importmap_changes
end
