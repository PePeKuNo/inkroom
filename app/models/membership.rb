class Membership < ApplicationRecord
  ROLES = %w[viewer editor manager owner].freeze
  ABILITIES = { view: "viewer", draw: "editor", manage_pages: "manager", administer: "owner" }.freeze
  COLORS = %w[#2F5BFF #E5484D #12A594 #F76B15 #8E4EC6 #D6409F #0090FF #46A758].freeze

  belongs_to :board, counter_cache: true

  validates :name, presence: true, length: { maximum: 32 }
  validates :role, inclusion: { in: ROLES }

  scope :by_rank, -> { order(Arel.sql("array_position(ARRAY['owner','manager','editor','viewer']::varchar[], role)"), :name) }

  def can?(ability)
    ROLES.index(role) >= ROLES.index(ABILITIES.fetch(ability))
  end

  def owner? = role == "owner"

  # Stable per-person color for cursors and avatars.
  def color
    COLORS[Zlib.crc32(user_token) % COLORS.size]
  end

  def as_payload
    { id: id, token_hint: token_hint, name: name, role: role, color: color }
  end

  # Other people never see the full token: it is the person's identity.
  def token_hint
    Digest::SHA256.hexdigest(user_token).first(12)
  end
end
