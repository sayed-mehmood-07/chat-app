# AI Chatbot 🤖

A simple chat app where you talk to Google Gemini. It remembers your conversation, has a friendly "Study Buddy" personality, and lets you pick which Gemini model answers.

Built with **Node.js, Express, EJS, MongoDB** and the **Vercel AI SDK**.

---

## Features

| Feature | What it does |
|---------|--------------|
| **System prompt** | Gives the bot a role. By default it is a *Study Buddy* that explains things simply. |
| **Conversation memory** | The bot remembers your earlier messages, because old chats are loaded from the database and sent with every new question. |
| **Model selector** | A dropdown at the top lets you choose the Gemini model. The model used is shown under each reply. |

Extras: "AI is typing..." message while waiting, markdown formatting in answers, and a friendly error message if the AI fails.

---

## What you need first

1. **Node.js** (version 20 or newer): https://nodejs.org
2. **A Gemini API key** (free): https://aistudio.google.com/apikey
3. **A MongoDB database**. The easiest is a free **MongoDB Atlas** account: https://cloud.mongodb.com

---

## Folder structure

```
ai-app/
├── index.js            ← the server (system prompt, memory, model list)
├── views/
│   └── home.ejs        ← the chat page (with the model dropdown)
├── public/
│   ├── global.css      ← the design
│   └── markdown.css    ← styling for formatted AI answers
├── package.json        ← list of packages
├── .env                ← your secret keys (you create this)
└── .env.example        ← a template for .env
```

---

## How to set it up

### Step 1: Open the project folder
Open the folder that contains `index.js` and `package.json`.
Tip: click the address bar in File Explorer, type `powershell`, press Enter.

### Step 2: Install the packages (only once)
```bash
npm install
```

### Step 3: Create the `.env` file
Copy the template:

```bash
# Windows
copy .env.example .env

# Mac / Linux
cp .env.example .env
```

Open `.env` and fill in your two values:

```
GOOGLE_GENERATIVE_AI_API_KEY=your_gemini_key_here
MONGO_URI=mongodb+srv://USERNAME:PASSWORD@cluster0.xxxxx.mongodb.net/chatapp
```

Rules for `.env`:
- No spaces around `=`, no quotes, no `< >`.
- The file must be named exactly `.env` (not `.env.txt`) and sit next to `index.js`.
- Never share this file or upload it to GitHub.

### Step 4: Set up MongoDB Atlas (if you use Atlas)
1. **Database Access** → create a database user. Use a simple password with only letters and numbers.
2. **Network Access** → **Add IP Address** → allow your IP (or `0.0.0.0/0` for testing).
3. **Database → Connect → Drivers** → copy the connection string, put your password in it, and add `/chatapp` after `.net`.

### Step 5: Start the app
```bash
npm run dev
```

You should see:

```
connected to the database.
Server is running at: http://localhost:3000
```

### Step 6: Open the chat
Go to **http://localhost:3000** in your browser.

To stop the app, press **Ctrl + C**.

---

## How to use it

1. Pick a model from the **Model** dropdown (top of the page).
2. Type a message and press **Send**.
3. The answer appears with the model name underneath.

### Quick test of the 3 features
1. **System prompt:** ask *"What is photosynthesis?"*. The answer is short, simple, and ends with a quick question.
2. **Memory:** say *"My name is Ali"*, then ask *"What is my name?"*. The bot answers *Ali*.
3. **Model selector:** change the dropdown, send a message, and check the model name under the reply.

---

## How each feature works (simple version)

### 1. System prompt
In `index.js` there is a text called `SYSTEM_PROMPT`. It is sent to the AI with every question, so the AI always knows its role.

```js
await generateText({
  model: google(model),
  instructions: SYSTEM_PROMPT,
  messages: messages,
});
```

### 2. Conversation memory
The AI does not remember anything by itself. So before each question, the app:
1. loads the last 20 chats from MongoDB,
2. turns them into `user` / `assistant` messages,
3. adds your new question at the end,
4. sends everything to the AI using `messages`.

### 3. Model selector
- `home.ejs` shows a `<select>` dropdown built from the list of models.
- When you press Send, the chosen model goes to the server together with your message.
- The server checks it against an allowed list (`MODELS` in `index.js`) and uses it. Unknown names are replaced by the default model.

---

## Customize it

All in `index.js`:

| I want to... | Change this |
|--------------|-------------|
| Give the bot another role (coding tutor, recipe helper...) | The text in `SYSTEM_PROMPT` |
| Add or remove models in the dropdown | The `MODELS` list |
| Change the default model | `DEFAULT_MODEL` |
| Remember more or fewer past chats | `MEMORY_LIMIT` (default 20) |
| Change the colors and look | `public/global.css` |

Example role:

```js
const SYSTEM_PROMPT = `You are a coding tutor.
- Only answer programming questions.
- Keep answers short and show a code example.`;
```

---

