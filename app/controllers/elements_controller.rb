class ElementsController < ApplicationController
  include BoardScoped

  before_action -> { authorize!(:view) }

  def index
    page = @board.pages.find(params[:page_id])
    render json: page.elements.map(&:as_payload)
  end
end
