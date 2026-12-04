# This file is auto-generated from the current state of the database. Instead
# of editing this file, please use the migrations feature of Active Record to
# incrementally modify your database, and then regenerate this schema definition.
#
# This file is the source Rails uses to define your schema when running `bin/rails
# db:schema:load`. When creating a new database, `bin/rails db:schema:load` tends to
# be faster and is potentially less error prone than running all of your
# migrations from scratch. Old migrations may fail to apply correctly if those
# migrations use external dependencies or application code.
#
# It's strongly recommended that you check this file into your version control system.

ActiveRecord::Schema[8.1].define(version: 2026_12_04_221339) do
  # These are extensions that must be enabled in order to support this database
  enable_extension "pg_catalog.plpgsql"

  create_table "boards", force: :cascade do |t|
    t.string "name", null: false
    t.string "owner_token", null: false
    t.string "owner_name", null: false
    t.string "link_role", default: "editor", null: false
    t.integer "pages_count", default: 0, null: false
    t.integer "memberships_count", default: 0, null: false
    t.datetime "last_activity_at", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["last_activity_at"], name: "index_boards_on_last_activity_at"
    t.index ["owner_token"], name: "index_boards_on_owner_token"
  end

  create_table "elements", force: :cascade do |t|
    t.bigint "page_id", null: false
    t.string "uid", null: false
    t.string "kind", null: false
    t.jsonb "data", default: {}, null: false
    t.string "author_token", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["page_id"], name: "index_elements_on_page_id"
    t.index ["uid"], name: "index_elements_on_uid", unique: true
  end

  create_table "memberships", force: :cascade do |t|
    t.bigint "board_id", null: false
    t.string "user_token", null: false
    t.string "name", null: false
    t.string "role", null: false
    t.datetime "last_seen_at"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["board_id", "user_token"], name: "index_memberships_on_board_id_and_user_token", unique: true
    t.index ["board_id"], name: "index_memberships_on_board_id"
  end

  create_table "pages", force: :cascade do |t|
    t.bigint "board_id", null: false
    t.integer "position", null: false
    t.text "thumbnail"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["board_id", "position"], name: "index_pages_on_board_id_and_position"
    t.index ["board_id"], name: "index_pages_on_board_id"
  end

  create_table "solid_cable_messages", force: :cascade do |t|
    t.binary "channel", null: false
    t.binary "payload", null: false
    t.datetime "created_at", null: false
    t.bigint "channel_hash", null: false
    t.index ["channel_hash"], name: "index_solid_cable_messages_on_channel_hash"
    t.index ["created_at"], name: "index_solid_cable_messages_on_created_at"
  end

  add_foreign_key "elements", "pages", on_delete: :cascade
  add_foreign_key "memberships", "boards", on_delete: :cascade
  add_foreign_key "pages", "boards", on_delete: :cascade
end
