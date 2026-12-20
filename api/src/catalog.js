// Catalog repository. Memory mode for local runs and tests; Cosmos DB in Azure.
// Cosmos containers: tracks (pk /genre), albums (pk /artistId), artists (pk /id), playlists (pk /userId)
import { SAMPLE } from "./sample-catalog.js";

export async function createCatalog(env = process.env) {
  if (env.CATALOG_MODE !== "cosmos") return memoryCatalog();
  const { CosmosClient } = await import("@azure/cosmos");
  const { DefaultAzureCredential } = await import("@azure/identity");
  // Managed identity in Azure Container Apps; your az login locally. No keys in config.
  const client = new CosmosClient({ endpoint: env.COSMOS_ENDPOINT, aadCredentials: new DefaultAzureCredential() });
  const db = client.database(env.COSMOS_DATABASE || "ondine");
  const all = async (c, q, parameters = []) => (await db.container(c).items.query({ query: q, parameters }).fetchAll()).resources;
  return {
    tracks: (genre) => genre
      ? all("tracks", "SELECT * FROM t WHERE t.genre = @g", [{ name: "@g", value: genre }])
      : all("tracks", "SELECT * FROM t"),
    track: async (id) => (await all("tracks", "SELECT * FROM t WHERE t.id = @id", [{ name: "@id", value: id }]))[0],
    albums: () => all("albums", "SELECT * FROM a"),
    artists: () => all("artists", "SELECT * FROM a"),
    search: (q) => all("tracks", "SELECT * FROM t WHERE CONTAINS(LOWER(t.title), @q) OR CONTAINS(LOWER(t.artistName), @q) OR CONTAINS(LOWER(t.genre), @q)", [{ name: "@q", value: q.toLowerCase() }]),
    playlists: (userId) => all("playlists", "SELECT * FROM p WHERE p.userId = @u", [{ name: "@u", value: userId }]),
    savePlaylist: async (p) => (await db.container("playlists").items.upsert(p)).resource
  };
}

function memoryCatalog() {
  const D = structuredClone(SAMPLE);
  const artistName = id => D.artists.find(a => a.id === id)?.name ?? "";
  const tracks = D.tracks.map(t => ({ ...t, artistName: artistName(t.artistId) }));
  const playlists = D.playlists.map(p => ({ ...p, userId: "demo-user" }));
  return {
    tracks: async (genre) => genre ? tracks.filter(t => t.genre === genre) : tracks,
    track: async (id) => tracks.find(t => t.id === id),
    albums: async () => D.albums,
    artists: async () => D.artists,
    search: async (q) => {
      const s = q.toLowerCase();
      return tracks.filter(t => [t.title, t.artistName, t.genre, ...t.moods].join(" ").toLowerCase().includes(s));
    },
    playlists: async (userId) => playlists.filter(p => p.userId === userId),
    savePlaylist: async (p) => {
      const i = playlists.findIndex(x => x.id === p.id);
      if (i >= 0) playlists[i] = p; else playlists.push(p);
      return p;
    }
  };
}
