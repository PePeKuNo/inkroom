class CreateMemberships < ActiveRecord::Migration[8.1]
  def change
    create_table :memberships do |t|
      t.references :board, null: false, foreign_key: { on_delete: :cascade }
      t.string :user_token, null: false
      t.string :name, null: false
      t.string :role, null: false
      t.datetime :last_seen_at
      t.timestamps
    end
    add_index :memberships, [ :board_id, :user_token ], unique: true
  end
end
