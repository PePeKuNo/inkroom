class MembershipsController < ApplicationController
  include BoardScoped

  before_action -> { authorize!(:administer) }

  def update
    member = @board.memberships.find(params[:id])
    role = params.dig(:membership, :role)

    if member.owner? || !Board::LINK_ROLES.include?(role)
      head :unprocessable_content
    else
      member.update!(role: role)
      @board.broadcast(type: "member", member: member.as_payload)
      head :no_content
    end
  end
end
