class Page < ApplicationRecord
  THUMBNAIL_FORMAT = %r{\Adata:image/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+\z}
  MAX_THUMBNAIL_SIZE = 400.kilobytes

  belongs_to :board, counter_cache: true
  has_many :elements, -> { order(:id) }, dependent: :delete_all

  validate :board_has_room, on: :create
  validates :thumbnail, format: { with: THUMBNAIL_FORMAT }, length: { maximum: MAX_THUMBNAIL_SIZE }, allow_nil: true

  before_create -> { self.position ||= (board.pages.maximum(:position) || 0) + 1 }

  # Page list without the (large) thumbnail column itself.
  scope :listed, -> { select(:id, :board_id, :position, :updated_at, "thumbnail IS NOT NULL AS has_thumbnail") }

  def thumbnail_image
    return unless thumbnail

    mime, data = thumbnail.delete_prefix("data:").split(";base64,", 2)
    [ Base64.decode64(data), mime ]
  end

  def as_payload
    has_thumbnail = has_attribute?(:has_thumbnail) ? self[:has_thumbnail] : thumbnail.present?
    { id: id, position: position, version: updated_at.to_i, thumbnail: has_thumbnail }
  end

  private

  def board_has_room
    errors.add(:base, "A board can have at most #{Board::MAX_PAGES} pages") if board.pages_count >= Board::MAX_PAGES
  end
end
