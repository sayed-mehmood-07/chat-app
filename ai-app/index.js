import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

// Always read the .env that sits next to index.js, wherever the command is run from
dotenv.config({ path: path.join(path.dirname(fileURLToPath(import.meta.url)), ".env") });
import express from "express";
import mongoose from "mongoose";
import { generateText } from "ai";
import { google } from "@ai-sdk/google";

const app = express();

// configs
app.set("view engine", "ejs");
app.use(express.static("public"));
app.use(express.urlencoded({
    extended: true
}));

/* ------------------------------------------------------------------ */
/* FEATURE 1: System prompt                                            */
/* Gives the chatbot a role + rules. Sent with every request.          */
/* Change this text to turn the bot into a coding tutor, recipe        */
/* assistant, etc.                                                     */
/* ------------------------------------------------------------------ */
const SYSTEM_PROMPT = `You are "Study Buddy", a friendly and patient study companion.
Rules:
- Explain things step by step in simple language, using small examples.
- Keep answers short and clear (a few short paragraphs at most).
- After explaining a concept, ask one quick question to check understanding.
- Encourage the student, and never just give away homework answers without explaining why.
- If a question is unrelated to studying or learning, politely steer the conversation back to learning.`;

/* ------------------------------------------------------------------ */
/* FEATURE 3: Model selector                                           */
/* Whitelist of models the dropdown may choose from. The server only   */
/* accepts ids found here, so a user can't send an arbitrary model.    */
/* ------------------------------------------------------------------ */
const MODELS = [
    { id: "gemini-3.5-flash-lite", label: "Gemini 3.5 Flash Lite" },
    { id: "gemini-2.5-flash", label: "Gemini 2.5 Flash" },
    { id: "gemini-2.5-flash-lite", label: "Gemini 2.5 Flash Lite" },
    { id: "gemini-2.5-pro", label: "Gemini 2.5 Pro" },
];
const DEFAULT_MODEL = MODELS[0].id;

// How many previous chats (question + answer pairs) are sent as memory.
// Keeps the request small and cheap on very long conversations.
const MEMORY_LIMIT = 20;

// chatSchema
const chatSchema = new mongoose.Schema({
    user_prompt: {
        type: String,
        required: true,
        trim: true
    },
    ai_response: {
        type: String,
        trim: true
    },
    // which model produced this answer (shown under the reply)
    model: {
        type: String,
        trim: true
    }
}, {timestamps: true});

const Chat = mongoose.model("chat", chatSchema);

/* ------------------------------------------------------------------ */
/* FEATURE 2: Conversation memory                                      */
/* Turn the saved chats into the `messages` array the AI SDK expects:  */
/*   [{role:"user"}, {role:"assistant"}, {role:"user"}, ...]           */
/* ------------------------------------------------------------------ */
function chatsToMessages(chats) {
    const messages = [];
    for (const c of chats) {
        if (!c.ai_response) continue; // skip chats that never got an answer
        messages.push({ role: "user", content: c.user_prompt });
        messages.push({ role: "assistant", content: c.ai_response });
    }
    return messages;
}

// api endpoints
app.get("/", async (req, res)=>{
    const chats = await Chat.find().sort({ createdAt: 1 });

    // preselect the dropdown with the model used last time
    const lastModel = chats.at(-1)?.model;
    const selectedModel = MODELS.some(m => m.id === lastModel) ? lastModel : DEFAULT_MODEL;

    res.render("home", {
        chats,
        models: MODELS,
        selectedModel,
        error: req.query.error ? "Sorry, the AI could not answer. Please try again." : null
    });
});

app.post("/new", async (req, res) => {
  const prompt = (req.body.prompt || "").trim();
  if (!prompt) return res.redirect("/");

  // FEATURE 3: use the model picked in the dropdown (validated against whitelist)
  const model = MODELS.some(m => m.id === req.body.model) ? req.body.model : DEFAULT_MODEL;

  try {
    // FEATURE 2: load the previous chats from the database (oldest -> newest)
    const previous = await Chat.find().sort({ createdAt: -1 }).limit(MEMORY_LIMIT);
    previous.reverse();

    // old conversation + the new prompt as the last user message
    const messages = [
      ...chatsToMessages(previous),
      { role: "user", content: prompt }
    ];

    const { text } = await generateText({
      model: google(model),          // FEATURE 3: selected model
      instructions: SYSTEM_PROMPT,   // FEATURE 1: system prompt
      messages: messages,            // FEATURE 2: memory (replaces `prompt`)
    });

    await Chat.create({ user_prompt: prompt, ai_response: text, model });
    res.redirect("/");
  } catch (e) {
    console.error(`Error while generating the response.\nError: ${e}`);
    res.redirect("/?error=1");
  }
})

function runApp() {
    app.listen(3000, ()=>console.log("Server is running at: http://localhost:3000"));
}


const uri = process.env.MONGO_URI;

if (!uri) {
    console.error("MONGO_URI is missing. Create a .env file next to index.js with: MONGO_URI=mongodb+srv://USER:PASSWORD@cluster.mongodb.net/chatapp");
    process.exit(1);
}
if (/<|>|YOUR_DB_PASSWORD/.test(uri)) {
    console.error("MONGO_URI still has a placeholder (<db_password> / YOUR_DB_PASSWORD).\nReplace it with the real password of your Atlas database user (without < >), then save .env and restart.");
    process.exit(1);
}

mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 }).then(()=>{
    console.log("connected to the database.");
    runApp();
}).catch((e)=>{
    console.error(`Error while connection to the database.\nError: ${e}`);
    if (/bad auth|authentication failed/i.test(String(e))) {
        console.error("-> Wrong username or password. In Atlas > Database Access, reset the user's password and update MONGO_URI (use letters and numbers only).");
    } else if (/ENOTFOUND|ETIMEDOUT|timed out|Server selection/i.test(String(e))) {
        console.error("-> Cannot reach Atlas. In Atlas > Network Access, add your IP address (or 0.0.0.0/0 for testing), and check your internet connection.");
    }
});
