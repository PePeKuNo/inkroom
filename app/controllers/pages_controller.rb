class PagesController < ApplicationController
  include BoardScoped

  before_action -> { authorize!(:manage_pages) }

  def create
    page = @board.add_page
    @board.broadcast_pages
    render json: page.as_payload, status: :created
  rescue ActiveRecord::RecordInvalid => e
    render json: { error: e.record.errors.full_messages.to_sentence }, status: :unprocessable_content
  end

  def destroy
    if @board.remove_page(@board.pages.find(params[:id]))
      @board.broadcast_pages
      Turbo::StreamsChannel.broadcast_refresh_to(:boards)
      head :no_content
    else
      render json: { error: "A board needs at least one page." }, status: :unprocessable_content
    end
  end
end
