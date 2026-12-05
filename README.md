# Inkroom

A shared whiteboard for small teams. Open a board, send the link, and everyone draws on it at the same time. There are no accounts: you type a name and start.

Itransition Task #6 (Ruby).

**Live:** https://inkroom-eu.onrender.com

## Features

- Pick a nickname, see every board, create one or open someone else's.
- Real-time drawing over WebSockets. Other people's strokes appear while they are still drawing, and their named cursors move around the board.
- Everything is stored in Postgres, so a board opened a week later shows all of it.
- An endless canvas that fills the window: scroll to pan, Ctrl + scroll or pinch to zoom, fit to content, 10% to 600%.
- Tools: pen, highlighter, eraser, line, arrow, rectangle, ellipse (outline or filled), text and sticky notes. Eight colors plus a color picker, three line widths, six note colors.
- Select, move and recolor things; drag a box to select several. Undo and redo.
- Several pages per board, with live previews in a side panel. Add and delete pages.
- Access levels: view, edit, edit and manage pages, owner. The owner sets what the link gives newcomers and can change anyone's access; changes apply immediately for people already on the board.
- Board list with preview images, search, and "Created by you" / "Joined" filters. The list updates itself when someone else creates or draws on a board.
- Export the current page, or every page, as JPEG.
- Who's here: avatars of everyone on the board, and which page each person is on.
- Works with touch: draw with a finger or stylus, pinch to zoom.
- Keyboard shortcuts for every tool (press `?` on a board).

## How it works

Rails 8.1, Postgres, Hotwire, and a canvas engine written for this app in plain JavaScript (no drawing library).

- Identity is a random token in a permanent signed cookie plus the nickname. Each person who opens a board gets a `Membership` with a role. The token never leaves the server; other people see only a short hash of it.
- Data: `Board` has `Page`s, a page has `Element`s. An element is a kind (`stroke`, `rect`, `sticky`…) and a JSON `data` column with its geometry. The client gives every element its id (`uid`), so creating one twice does nothing and undo can restore a deleted element under the same id.
- `BoardChannel` (Action Cable) takes drawing operations, checks the sender's role, saves them, and broadcasts them to the board. Cursors, strokes in progress and presence go through the same channel without being saved. Presence needs no server state: a newcomer says "join", everyone already there answers "here".
- Solid Cable keeps the broadcasts in Postgres, so the app needs no Redis and works with several processes.
- Thumbnails: the client that changed a page renders a small WebP of it and uploads it. The board list and the page panel load it as a cached image.
- The board list refreshes through a Turbo Stream broadcast with morphing.

Code worth reading first: `app/channels/board_channel.rb`, `app/models/`, `app/javascript/controllers/board_controller.js` and `app/javascript/board/scene.js`.

## Run locally

Ruby 4.0, Postgres.

```bash
bundle install
bin/rails db:prepare
bin/rails server           # http://localhost:3000
```

Open the board in two browser windows (or a normal and a private one) to see the collaboration.

## Tests

```bash
bin/rails test             # models, controllers, permissions, the channel
bundle exec rubocop
bin/brakeman
```

## Deploy (Render + Neon)

`render.yaml` is a Render Blueprint for a Docker web service. The database lives on [Neon](https://neon.tech) (free Postgres).

1. In Neon, create a project and copy the connection string with connection pooling turned off (the host without `-pooler`).
2. In Render: New → Blueprint → choose the repository, paste the Neon string into `DATABASE_URL`, Apply.

On boot `bin/docker-entrypoint` runs `db:prepare`, which creates the tables. Render generates `SECRET_KEY_BASE`; nothing else needs setting.
