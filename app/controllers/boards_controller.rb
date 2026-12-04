class BoardsController < ApplicationController
  include BoardScoped

  FILTERS = %w[all mine joined].freeze

  skip_before_action :set_board, only: %i[index create]
  before_action -> { authorize!(:administer) }, only: %i[update destroy]

  def index
    @filter = FILTERS.include?(params[:filter]) ? params[:filter] : "all"
    @query = params[:q].to_s.squish
    @boards = filtered_boards.search(@query).recent.limit(120)
    @cover_pages = Page.where(board_id: @boards.map(&:id), position: 1).where.not(thumbnail: nil)
                       .pluck(:board_id, :id, :updated_at).to_h { |board_id, id, at| [ board_id, [ id, at.to_i ] ] }
    @my_roles = Membership.where(user_token: current_token, board_id: @boards.map(&:id)).pluck(:board_id, :role).to_h
  end

  def create
    board = Board.create!(name: params.dig(:board, :name).presence || "Untitled board",
                          link_role: params.dig(:board, :link_role).presence_in(Board::LINK_ROLES) || "editor",
                          owner_token: current_token, owner_name: current_nickname)
    redirect_to board
  rescue ActiveRecord::RecordInvalid => e
    redirect_to root_path, alert: e.record.errors.full_messages.to_sentence
  end

  def show
    @membership = @board.join(current_token, current_nickname)
    @pages = @board.pages.listed.map(&:as_payload)
    @members = @board.memberships.by_rank.map(&:as_payload)
  end

  def update
    if @board.update(params.expect(board: [ :name, :link_role ]))
      @board.broadcast(type: "board", name: @board.name, link_role: @board.link_role)
      head :no_content
    else
      render json: { error: @board.errors.full_messages.to_sentence }, status: :unprocessable_content
    end
  end

  def destroy
    @board.broadcast(type: "board_deleted")
    @board.destroy!
    redirect_to root_path, notice: "“#{@board.name}” was deleted.", status: :see_other
  end

  private

  def filtered_boards
    case @filter
    when "mine" then Board.where(owner_token: current_token)
    when "joined" then Board.joined_by(current_token).where.not(owner_token: current_token)
    else Board.all
    end
  end
end
