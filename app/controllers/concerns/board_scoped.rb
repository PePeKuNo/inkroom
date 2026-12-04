module BoardScoped
  extend ActiveSupport::Concern

  included do
    before_action :set_board
    rescue_from ActiveRecord::RecordNotFound, with: :board_not_found
  end

  private

  def set_board
    @board = Board.find(params[:board_id] || params[:id])
  end

  def membership
    @membership ||= @board.memberships.find_by(user_token: current_token)
  end

  def authorize!(ability)
    head :forbidden unless membership&.can?(ability)
  end

  def board_not_found
    respond_to do |format|
      format.html { redirect_to root_path, alert: "That board no longer exists." }
      format.any { head :not_found }
    end
  end
end
