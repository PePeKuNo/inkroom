class Board < ApplicationRecord
  LINK_ROLES = %w[viewer editor manager].freeze
  MAX_PAGES = 50

  has_many :pages, -> { order(:position) }, dependent: :delete_all, inverse_of: :board
  has_many :memberships, dependent: :delete_all

  normalizes :name, with: ->(name) { name.squish }

  validates :name, presence: true, length: { maximum: 80 }
  validates :owner_token, :owner_name, presence: true
  validates :link_role, inclusion: { in: LINK_ROLES }

  before_validation -> { self.last_activity_at ||= Time.current }
  after_create -> { pages.create! }
  after_create -> { memberships.create!(user_token: owner_token, name: owner_name, role: "owner") }
  after_commit -> { Turbo::StreamsChannel.broadcast_refresh_to(:boards) }, on: %i[create update destroy]

  scope :recent, -> { order(last_activity_at: :desc) }
  scope :search, ->(query) { query.present? ? where("boards.name ILIKE ?", "%#{sanitize_sql_like(query.strip)}%") : all }
  scope :joined_by, ->(token) { where(id: Membership.where(user_token: token).select(:board_id)) }

  def owned_by?(token) = owner_token == token

  # Finds or creates the visitor's membership; the creator is always the owner.
  def join(token, name)
    membership = memberships.find_or_initialize_by(user_token: token)
    membership.role ||= owned_by?(token) ? "owner" : link_role
    membership.update!(name: name, last_seen_at: Time.current)
    membership
  rescue ActiveRecord::RecordNotUnique
    retry
  end

  def touch_activity
    update_column(:last_activity_at, Time.current)
  end

  def add_page
    pages.create!
  end

  def remove_page(page)
    return false if pages_count <= 1

    transaction do
      page.destroy!
      pages.reload.each.with_index(1) { |p, index| p.update_column(:position, index) if p.position != index }
    end
    true
  end

  def broadcast(payload)
    BoardChannel.broadcast_to(self, payload)
  end

  def broadcast_pages
    broadcast(type: "pages", pages: pages.listed.map(&:as_payload))
  end
end
