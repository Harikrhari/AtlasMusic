// Ondine sample catalog. Every artist, album and track here is fictional sample data.
// In production this comes from the catalog API (GET /api/tracks), backed by Cosmos DB.
window.ONDINE_DATA = (() => {
  const artists = [
    { id: "a1", name: "Marlow Vane", genre: "Indie" },
    { id: "a2", name: "The Lantern Coast", genre: "Folk" },
    { id: "a3", name: "Juniper Static", genre: "Electronic" },
    { id: "a4", name: "Odessa Rae", genre: "Soul" },
    { id: "a5", name: "Paper Harbor", genre: "Ambient" },
    { id: "a6", name: "Kiyo and the Tidelines", genre: "Jazz" },
    { id: "a7", name: "Velvet Meridian", genre: "Electronic" },
    { id: "a8", name: "Nori Fields", genre: "Lo-fi" }
  ];
  const albums = [
    { id: "al1", title: "Northbound Hours", artist: "a1", year: 2026, hue: 14 },
    { id: "al2", title: "Salt and Cedar", artist: "a2", year: 2025, hue: 38 },
    { id: "al3", title: "Signal Garden", artist: "a3", year: 2026, hue: 172 },
    { id: "al4", title: "Low Light Letters", artist: "a4", year: 2024, hue: 340 },
    { id: "al5", title: "Tides Without Wind", artist: "a5", year: 2026, hue: 200 },
    { id: "al6", title: "Blue Room Sessions", artist: "a6", year: 2025, hue: 222 },
    { id: "al7", title: "Prism Avenue", artist: "a7", year: 2026, hue: 280 },
    { id: "al8", title: "Rainy Desk", artist: "a8", year: 2025, hue: 96 }
  ];
  const titles = {
    al1: ["Paper Planes at Dusk", "Northbound", "Glass Hallway", "Last Ferry Home"],
    al2: ["Cedar Smoke", "Lantern Song", "Harbor Bells", "Wild Thyme"],
    al3: ["Pulse Bloom", "Static Orchard", "Night Circuit", "Copper Rain"],
    al4: ["Slow Burn Letter", "Velvet Porch", "Golden Hour Call", "Stay a While"],
    al5: ["Shoreline Drift", "Fog Choir", "Tidepool", "Distant Lights"],
    al6: ["Blue Room", "Midnight Brush", "Walking Bass Weather", "Cobalt Steps"],
    al7: ["Neon Tram", "Prism Avenue", "Afterglow Exit", "Mirror Floor"],
    al8: ["Rainy Desk", "Tea Steam", "Notebook Margins", "Window Seat"]
  };
  const moods = {
    Indie: ["bright", "driving"], Folk: ["warm", "calm"], Electronic: ["energetic", "driving"],
    Soul: ["warm", "romantic"], Ambient: ["calm", "dreamy"], Jazz: ["mellow", "romantic"],
    "Lo-fi": ["calm", "focus"]
  };
  const tracks = [];
  let n = 0;
  for (const al of albums) {
    const ar = artists.find(a => a.id === al.artist);
    titles[al.id].forEach((t, i) => {
      n++;
      tracks.push({
        id: "t" + n,
        title: t,
        artistId: ar.id,
        albumId: al.id,
        genre: ar.genre,
        moods: moods[ar.genre],
        duration: 70 + ((n * 37) % 50), // seconds of generated audio
        bpm: { Indie: 118, Folk: 92, Electronic: 126, Soul: 84, Ambient: 64, Jazz: 100, "Lo-fi": 78 }[ar.genre] + (i * 3),
        seed: n * 7919,
        plays: 12000 + ((n * 48271) % 880000)
      });
    });
  }
  const playlists = [
    { id: "p1", name: "Morning focus", tracks: ["t29", "t30", "t17", "t31", "t18"], mine: true },
    { id: "p2", name: "Late drive", tracks: ["t25", "t9", "t2", "t26", "t11"], mine: true }
  ];
  return { artists, albums, tracks, playlists };
})();
