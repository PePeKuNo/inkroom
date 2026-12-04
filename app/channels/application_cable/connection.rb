module ApplicationCable
  class Connection < ActionCable::Connection::Base
    identified_by :user_token

    def connect
      # Anonymous visitors may still listen to the public board list (Turbo streams);
      # BoardChannel rejects them.
      self.user_token = cookies.signed[:inkroom_token]
    end
  end
end
