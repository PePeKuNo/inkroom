class CreatePages < ActiveRecord::Migration[8.1]
  def change
    create_table :pages do |t|
      t.references :board, null: false, foreign_key: { on_delete: :cascade }
      t.integer :position, null: false
      t.text :thumbnail
      t.timestamps
    end
    add_index :pages, [ :board_id, :position ]
  end
end
