class IdentitiesController < ApplicationController
  allow_without_nickname

  def new
    @return_to = safe_return_to
  end

  def create
    nickname = params[:nickname].to_s.squish

    if Identity::NICKNAME_LENGTH.cover?(nickname.length)
      remember_nickname(nickname)
      redirect_to safe_return_to || root_path
    else
      @return_to = safe_return_to
      @error = "Pick a name between 1 and 32 characters."
      render :new, status: :unprocessable_content
    end
  end

  private

  def safe_return_to
    path = params[:return_to].to_s
    path if path.start_with?("/") && !path.start_with?("//")
  end
end
