# Image Prompt Gallery

Image Prompt Gallery is a small prompt library app with separate user and admin routes. It is built to manage image prompts, let users save prompts, and forward prompt content to ChatGPT.

## Stack

- Backend: Node.js HTTP server (`server.js`)
- Frontend: plain HTML, CSS, and vanilla JavaScript
- Database: SQLite (`prompt_gallery.sqlite`) through built-in `node:sqlite`
- Browser storage:
  - `IndexedDB` for each user's recent uploaded images
  - `localStorage` for lightweight UI preferences such as theme
- Authentication:
  - Admin username/password from `.env`
  - User email/password accounts stored in SQLite

## Routes

- `http://localhost:3000/user`
  - user signup and login
  - browse prompts
  - save prompts
  - filter/search prompts
  - forward prompts to ChatGPT

- `http://localhost:3000/admin`
  - admin login
  - add new prompts
  - set title, topic, prompt text, and cover image
  - mark whether a prompt requires a user image before forwarding

## Main Features

- Reference-style prompt gallery UI
- Dark and light theme toggle
- Username-based user profile display
- Saved prompts view
- Prompt topics and sorting controls
- Prompt forwarding flow for ChatGPT
- Support for image-required prompts
- Per-user recent image memory for the last 3 uploaded images

## User Accounts

New users create an account with:

- username
- email
- password

Username rules:

- must be unique
- 4 to 15 characters
- letters, numbers, and underscores only

The top-right profile area shows the username, not the email.

## Admin Login

Admin credentials are loaded from `.env`.

Example:

```env
ADMIN_USERNAME=admin
ADMIN_PASSWORD=admin123
```

## Data Storage

Stored in SQLite:

- prompts
- prompt title
- prompt topic
- prompt text
- prompt image
- prompt image-required flag
- users
- saved prompts
- admin account data

Stored in browser:

- recent uploaded images per logged-in user in `IndexedDB`
- theme preference in `localStorage`

## Forwarding Behavior

- Text-only prompts:
  - the app copies the prompt text
  - opens ChatGPT

- Image-required prompts:
  - the user selects an image
  - the app copies the image to the clipboard in PNG format
  - ChatGPT opens with the prompt
  - the user pastes the image with `Ctrl+V`

## Important Limitation

Browsers do not allow a normal website to directly upload a local image file into ChatGPT automatically. Because of that, image prompts use a clipboard-assisted flow instead of true automatic upload.

## Project Files

- `server.js` - backend server and API routes
- `app.js` - frontend app logic
- `styles.css` - UI styling
- `index.html` - app markup
- `.env` - admin credentials
- `prompt_gallery.sqlite` - SQLite database

## Run Locally

Use a modern Node.js version that supports built-in `node:sqlite`.

Start the app:

```powershell
node server.js
```

Then open:

- `http://localhost:3000/user`
- `http://localhost:3000/admin`

## Package Info

`package.json` currently includes a minimal start script:

```json
{
  "name": "image-prompt-gallery",
  "version": "1.0.0",
  "private": true,
  "scripts": {
    "start": "node server.js"
  }
}
```
