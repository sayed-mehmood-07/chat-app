
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";
import express from "express";
import ejs from "ejs";
import mongoose from "mongoose";
import { generateText } from "ai";
import { google } from "@ai-sdk/google";

// ======================================================
// 1. PATH CONFIGURATION
// ======================================================

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load environment variables from project root
dotenv.config({
    path: path.join(__dirname, ".env")
});

const app = express();

// ======================================================
// 2. EXPRESS CONFIGURATION
// ======================================================

app.engine("ejs", ejs.__express); // explicit import so Vercel bundles ejs
app.set("view engine", "ejs");

// Correct absolute views directory
app.set("views", path.join(__dirname, "views"));

// Correct absolute public directory
app.use(express.static(path.join(__dirname, "public")));

app.use(express.urlencoded({
    extended: true
}));

app.use(express.json());

// Connect to MongoDB on demand (needed for Vercel serverless)
let connecting = null;

app.use(async (req, res, next) => {
    if (!process.env.MONGO_URI) {
        return res.status(500).send("MONGO_URI environment variable is missing.");
    }
    try {
        if (mongoose.connection.readyState !== 1) {
            connecting ??= mongoose.connect(process.env.MONGO_URI, {
                serverSelectionTimeoutMS: 10000
            });
            await connecting;
        }
        connecting = null;
        next();
    } catch (error) {
        connecting = null;
        console.error("Database connection error:", error);
        res.status(500).send("Database connection failed.");
    }
});

// ======================================================
// 3. SYSTEM PROMPT
// ======================================================

const SYSTEM_PROMPT = `You are "Study Buddy", a friendly and patient study companion.

Rules:
- Explain things step by step in simple language, using small examples.
- Keep answers short and clear (a few short paragraphs at most).
- After explaining a concept, ask one quick question to check understanding.
- Encourage the student, and never just give away homework answers without explaining why.
- If a question is unrelated to studying or learning, politely steer the conversation back to learning.`;

// ======================================================
// 4. MODEL SELECTOR
// ======================================================

const MODELS = [
    { id: "gemini-3.5-flash-lite", label: "Gemini 3.5 Flash Lite" },
    { id: "gemini-2.5-flash", label: "Gemini 2.5 Flash" },
    { id: "gemini-2.5-flash-lite", label: "Gemini 2.5 Flash Lite" },
    { id: "gemini-2.5-pro", label: "Gemini 2.5 Pro" },
];

const DEFAULT_MODEL = MODELS[0].id;

const MEMORY_LIMIT = 20;

// ======================================================
// 5. MONGODB SCHEMA
// ======================================================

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

    model: {
        type: String,
        trim: true
    }

}, {
    timestamps: true
});

const Chat = mongoose.models.chat ||
    mongoose.model("chat", chatSchema);

// ======================================================
// 6. CONVERSATION MEMORY
// ======================================================

function chatsToMessages(chats) {
    const messages = [];

    for (const c of chats) {
        if (!c.ai_response) continue;

        messages.push({
            role: "user",
            content: c.user_prompt
        });

        messages.push({
            role: "assistant",
            content: c.ai_response
        });
    }

    return messages;
}

// ======================================================
// 7. HOME ROUTE
// ======================================================

app.get("/", async (req, res) => {
    try {
        const chats = await Chat.find().sort({
            createdAt: 1
        });

        const lastModel = chats.at(-1)?.model;

        const selectedModel = MODELS.some(
            m => m.id === lastModel
        ) ? lastModel : DEFAULT_MODEL;

        res.render("home", {
            chats,
            models: MODELS,
            selectedModel,
            error: req.query.error
                ? "Sorry, the AI could not answer. Please try again."
                : null
        });

    } catch (error) {
        console.error("Home route error:", error);
        res.status(500).send("Unable to load chat application.");
    }
});

// ======================================================
// 8. NEW CHAT ROUTE
// ======================================================

app.post("/new", async (req, res) => {

    const prompt = (req.body.prompt || "").trim();

    if (!prompt) {
        return res.redirect("/");
    }

    const model = MODELS.some(
        m => m.id === req.body.model
    ) ? req.body.model : DEFAULT_MODEL;

    try {

        const previous = await Chat.find()
            .sort({ createdAt: -1 })
            .limit(MEMORY_LIMIT);

        previous.reverse();

        const messages = [
            ...chatsToMessages(previous),
            {
                role: "user",
                content: prompt
            }
        ];

        const { text } = await generateText({
            model: google(model),
            instructions: SYSTEM_PROMPT,
            messages: messages
        });

        await Chat.create({
            user_prompt: prompt,
            ai_response: text,
            model: model
        });

        res.redirect("/");

    } catch (error) {

        console.error(
            "Error while generating response:",
            error
        );

        res.redirect("/?error=1");
    }
});

// ======================================================
// 9. HEALTH CHECK
// ======================================================

app.get("/health", (req, res) => {
    res.json({
        status: "OK",
        database: mongoose.connection.readyState === 1
            ? "Connected"
            : "Disconnected"
    });
});

// ======================================================
// 10. MONGODB CONNECTION
// ======================================================

const uri = process.env.MONGO_URI;

if (!uri) {
    console.error("MONGO_URI is missing.");
}

// ======================================================
// 11. LOCAL DEVELOPMENT SERVER
// ======================================================

if (process.env.NODE_ENV !== "production") {

    if (!uri) {
        console.error("Cannot start: MONGO_URI is missing.");
    } else {
        mongoose.connect(uri, {
            serverSelectionTimeoutMS: 10000
        })
        .then(() => {
            console.log("Connected to the database.");

            app.listen(process.env.PORT || 3000, () => {
                console.log(
                    `Server running on port ${process.env.PORT || 3000}`
                );
            });
        })
        .catch((error) => {
            console.error("Database connection error:", error);
        });
    }
}

// ======================================================
// 12. VERCEL SERVERLESS EXPORT
// ======================================================

export default app;
