class ThumbnailsController < ApplicationController
  include BoardScoped

  before_action :set_page
  before_action -> { authorize!(:draw) }, only: :update

  def show
    image, mime = @page.thumbnail_image
    return head :not_found unless image

    expires_in 1.year, public: true if params[:v].present?
    send_data image, type: mime, disposition: :inline if stale?(@page, public: true)
  end

  def update
    if @page.update(thumbnail: params.require(:thumbnail))
      @board.broadcast(type: "thumbnail", page: @page.as_payload)
      Turbo::StreamsChannel.broadcast_refresh_to(:boards) if @page.position == 1
      head :no_content
    else
      head :unprocessable_content
    end
  end

  private

  def set_page
    @page = @board.pages.find(params[:page_id])
  end
end
