Rails.application.routes.draw do
  get "up" => "rails/health#show", as: :rails_health_check

  resource :identity, only: %i[new create]

  resources :boards, only: %i[index create show update destroy] do
    resources :pages, only: %i[create destroy] do
      resources :elements, only: :index
      resource :thumbnail, only: %i[show update]
    end
    resources :memberships, only: :update
  end

  root "boards#index"
end
