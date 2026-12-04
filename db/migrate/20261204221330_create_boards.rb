class CreateBoards < ActiveRecord::Migration[8.1]
  def change
    create_table :boards do |t|
      t.string :name, null: false
      t.string :owner_token, null: false
      t.string :owner_name, null: false
      t.string :link_role, null: false, default: "editor"
      t.integer :pages_count, null: false, default: 0
      t.integer :memberships_count, null: false, default: 0
      t.datetime :last_activity_at, null: false
      t.timestamps
    end
    add_index :boards, :owner_token
    add_index :boards, :last_activity_at
  end
end
