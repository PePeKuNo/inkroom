class CreateElements < ActiveRecord::Migration[8.1]
  def change
    create_table :elements do |t|
      t.references :page, null: false, foreign_key: { on_delete: :cascade }
      t.string :uid, null: false
      t.string :kind, null: false
      t.jsonb :data, null: false, default: {}
      t.string :author_token, null: false
      t.timestamps
    end
    add_index :elements, :uid, unique: true
  end
end
