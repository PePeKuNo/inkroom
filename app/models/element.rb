# One drawn object on a page. Geometry lives in `data` and is interpreted by the client;
# the server only checks that it is a reasonably sized hash.
class Element < ApplicationRecord
  KINDS = %w[stroke highlighter line arrow rect ellipse text sticky].freeze
  MAX_DATA_SIZE = 256.kilobytes

  belongs_to :page

  validates :uid, presence: true, uniqueness: true, format: { with: /\A[\w-]{8,64}\z/ }
  validates :kind, inclusion: { in: KINDS }
  validates :author_token, presence: true
  validate :data_must_be_compact_hash

  def as_payload
    { uid: uid, kind: kind, data: data, page_id: page_id }
  end

  private

  def data_must_be_compact_hash
    errors.add(:data, "must be an object") unless data.is_a?(Hash)
    errors.add(:data, "is too large") if data.to_json.bytesize > MAX_DATA_SIZE
  end
end
