# Image Prompt Gallery

Small dependency-free prompt gallery with two routes:

- `http://localhost:3000/user` for browsing, saving, and forwarding prompts.
- `http://localhost:3000/admin` for adding prompts with title, prompt text, topic, and image upload.
- Admin login is configured in `.env` with `ADMIN_USERNAME` and `ADMIN_PASSWORD`.
- User accounts use email and password.
- New user accounts also require a unique username with 4-15 letters, numbers, or underscores.
- Prompt title, topic, prompt text, images, users, and saved prompts are stored in `prompt_gallery.sqlite`.
- Admin can mark each prompt as requiring a user image before forwarding.

Start it with:

```powershell
node server.js
```

Prompt and saved data are stored in the browser with `localStorage`.
