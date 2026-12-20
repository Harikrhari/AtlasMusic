// Ondine API. Runs on Azure Container Apps behind Azure Front Door.
import express from "express";
import { createCatalog } from "./catalog.js";
import { createEventSink } from "./events.js";
import { createRecommender } from "./recommend.js";
import { startAwsTokenFile } from "./aws-token-file.js";

const env = process.env;
await startAwsTokenFile(env);
const catalog = await createCatalog(env);
const events = await createEventSink(env);
const recommender = await createRecommender(env);
const app = express();
app.use(express.json({ limit: "64kb" }));

const origins = (env.CORS_ORIGINS || "").split(",").map(s => s.trim()).filter(Boolean);
app.use((req, res, next) => {
  const o = req.headers.origin;
  if (o && origins.includes(o)) { res.set("Access-Control-Allow-Origin", o); res.set("Vary", "Origin"); res.set("Access-Control-Allow-Headers", "Content-Type, Authorization"); res.set("Access-Control-Allow-Methods", "GET, POST, PUT, OPTIONS"); }
  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
});

// Demo identity. In production, Front Door passes a validated Entra External ID token
// and this reads the user id from its claims.
const userOf = req => req.get("x-demo-user") || "demo-user";

app.get("/healthz", (_req, res) => res.json({ ok: true, recommender: recommender.mode }));
app.get("/api/tracks", async (req, res) => res.json(await catalog.tracks(req.query.genre)));
app.get("/api/tracks/:id", async (req, res) => { const t = await catalog.track(req.params.id); t ? res.json(t) : res.sendStatus(404); });
app.get("/api/albums", async (_req, res) => res.json(await catalog.albums()));
app.get("/api/artists", async (_req, res) => res.json(await catalog.artists()));
app.get("/api/search", async (req, res) => {
  const q = String(req.query.q || "").trim().slice(0, 80);
  res.json(q ? await catalog.search(q) : []);
});
app.get("/api/playlists", async (req, res) => res.json(await catalog.playlists(userOf(req))));
app.put("/api/playlists/:id", async (req, res) => {
  const { name, tracks } = req.body || {};
  if (typeof name !== "string" || !name.trim() || !Array.isArray(tracks)) return res.status(400).json({ error: "name and tracks are required" });
  res.json(await catalog.savePlaylist({ id: req.params.id, userId: userOf(req), name: name.trim().slice(0, 40), tracks: tracks.map(String).slice(0, 500) }));
});
app.post("/api/events/play", async (req, res) => {
  const { trackId, positionSec = 0, action = "start" } = req.body || {};
  if (!trackId) return res.status(400).json({ error: "trackId is required" });
  await events.send({ userId: userOf(req), trackId: String(trackId), positionSec: Number(positionSec) || 0, action: String(action), at: new Date().toISOString() });
  res.sendStatus(202);
});
app.post("/api/recommendations", async (req, res) => {
  const { moods = [], energy = 50, seedTrackId, liked = [] } = req.body || {};
  const mix = await recommender.mix(await catalog.tracks(), {
    moods: moods.map(String).slice(0, 6), energy: Math.min(100, Math.max(0, Number(energy) || 50)), seedTrackId, liked: liked.map(String).slice(0, 200)
  });
  res.json(mix);
});
// Audio is not served here: clients get HLS manifests from the CDN (Front Door + Blob Storage).
app.get("/api/tracks/:id/stream", async (req, res) => {
  const t = await catalog.track(req.params.id);
  if (!t) return res.sendStatus(404);
  res.json({ hls: `${env.CDN_BASE || "https://cdn.ondine.example.com"}/audio/${t.id}/master.m3u8` });
});

const port = Number(env.PORT || 8080);
const server = app.listen(port, () => console.log(`Ondine API on :${port} (recommender: ${recommender.mode})`));
process.on("SIGTERM", () => server.close(() => events.close().finally(() => process.exit(0))));
