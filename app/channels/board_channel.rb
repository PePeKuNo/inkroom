# Realtime room for one board. Drawing operations are persisted and fanned out;
# cursors, drafts (strokes in progress) and presence are only fanned out.
class BoardChannel < ApplicationCable::Channel
  MAX_BATCH = 500

  def subscribed
    @board = Board.find_by(id: params[:board_id])
    @membership = @board&.memberships&.find_by(user_token: user_token)
    return reject unless @membership

    stream_for @board
    relay("join", member: @membership.as_payload)
  end

  def unsubscribed
    relay("leave") if @membership
  end

  # Presence is peer-to-peer: newcomers announce themselves with "join",
  # everyone already here answers with "here".
  def here(_data) = relay("here", member: @membership.as_payload)

  def cursor(data)
    relay("cursor", page_id: data["page_id"], x: data["x"].to_f.round(1), y: data["y"].to_f.round(1))
  end

  def draft(data)
    return unless allowed?(:draw, refresh: false)

    relay("draft", page_id: data["page_id"], element: data["element"])
  end

  def create_element(data)
    return unless allowed?(:draw)

    page = @board.pages.find_by(id: data["page_id"])
    return unless page

    element = page.elements.find_or_create_by!(uid: data["uid"]) do |e|
      e.kind = data["kind"]
      e.data = data["data"]
      e.author_token = user_token
    end
    @board.touch_activity
    relay("created", element: element.as_payload)
  rescue ActiveRecord::RecordInvalid => e
    transmit({ type: "error", message: e.record.errors.full_messages.to_sentence })
  end

  def update_elements(data)
    return unless allowed?(:draw)

    updates = Array(data["elements"]).first(MAX_BATCH).index_by { |e| e["uid"] }
    changed = board_elements.where(uid: updates.keys).filter_map do |element|
      element.update(data: updates.dig(element.uid, "data")) && element.as_payload
    end
    relay("updated", elements: changed) if changed.any?
  end

  def delete_elements(data)
    return unless allowed?(:draw)

    uids = Array(data["uids"]).first(MAX_BATCH).map(&:to_s)
    deleted = board_elements.where(uid: uids).delete_all
    relay("deleted", uids: uids) if deleted.positive?
  end

  private

  def board_elements
    Element.joins(:page).where(pages: { board_id: @board.id })
  end

  # Roles can change while someone is connected, so persisted actions re-read them.
  def allowed?(ability, refresh: true)
    @membership.reload if refresh
    @membership.can?(ability).tap { |ok| transmit({ type: "forbidden" }) unless ok }
  rescue ActiveRecord::RecordNotFound
    false
  end

  def relay(type, payload = {})
    BoardChannel.broadcast_to(@board, payload.merge(type: type, sid: params[:sid], from: @membership.token_hint))
  end
end
