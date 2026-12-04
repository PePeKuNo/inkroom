# No accounts: a person is a random token in a permanent signed cookie plus a nickname.
module Identity
  extend ActiveSupport::Concern

  NICKNAME_LENGTH = 1..32

  included do
    before_action :require_nickname
    helper_method :current_token, :current_nickname
  end

  class_methods do
    def allow_without_nickname(**options)
      skip_before_action :require_nickname, **options
    end
  end

  private

  def current_token
    @current_token ||= cookies.signed[:inkroom_token].presence || issue_token
  end

  def current_nickname
    cookies.signed[:inkroom_name].presence
  end

  def remember_nickname(nickname)
    current_token
    cookies.permanent.signed[:inkroom_name] = cookie_options(nickname)
  end

  def require_nickname
    redirect_to new_identity_path(return_to: request.fullpath) unless current_nickname
  end

  def issue_token
    SecureRandom.uuid.tap { |token| cookies.permanent.signed[:inkroom_token] = cookie_options(token) }
  end

  def cookie_options(value)
    { value: value, httponly: true, same_site: :lax }
  end
end
