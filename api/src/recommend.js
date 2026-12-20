// AI mix recommendations.
// "local" mode ranks with simple rules (same logic as the web demo).
// "bedrock" mode asks Claude on Amazon Bedrock to pick and explain tracks from a candidate list,
// and falls back to local ranking on any error or refusal so the feature never goes dark.

export function localRank(tracks, { moods = [], energy = 50, seedTrackId, liked = [] }, size = 10) {
  const seed = tracks.find(t => t.id === seedTrackId);
  return tracks
    .filter(t => t.id !== seedTrackId)
    .map(t => {
      const hits = t.moods.filter(m => moods.includes(m));
      const e = Math.min(100, Math.max(0, (t.bpm - 60) * 1.4));
      let score = hits.length * 3 - Math.abs(e - energy) / 18;
      const why = [];
      if (hits.length) why.push(`${hits.join(" and ")} mood`);
      if (Math.abs(e - energy) < 15) why.push("matches your energy");
      if (seed && t.genre === seed.genre) { score += 2; why.push(`same genre as ${seed.title}`); }
      if (liked.includes(t.id)) { score += 0.5; why.push("you liked it"); }
      return { trackId: t.id, score, reason: why.join(", ") || "something new to try" };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, size)
    .map(({ trackId, reason }) => ({ trackId, reason }));
}

export async function createRecommender(env = process.env) {
  if (env.RECOMMENDER !== "bedrock") return { mode: "local", mix: async (tracks, req) => ({ source: "local", picks: localRank(tracks, req) }) };

  const { AnthropicBedrockMantle } = await import("@anthropic-ai/bedrock-sdk");
  const { zodOutputFormat } = await import("@anthropic-ai/sdk/helpers/zod");
  const { z } = await import("zod");
  const Mix = z.object({
    picks: z.array(z.object({ trackId: z.string(), reason: z.string() })).max(12)
  });
  // Credentials come from the AWS default chain (workload identity federation from Azure in production).
  const client = new AnthropicBedrockMantle({ awsRegion: env.AWS_REGION });
  const model = env.BEDROCK_MODEL_ID || "anthropic.claude-opus-5-5";

  return {
    mode: "bedrock",
    async mix(tracks, req) {
      // Pre-filter to a short candidate list so prompts stay small and cheap.
      const candidates = localRank(tracks, req, 40).map(p => {
        const t = tracks.find(x => x.id === p.trackId);
        return { id: t.id, title: t.title, artist: t.artistName, genre: t.genre, moods: t.moods, bpm: t.bpm };
      });
      try {
        const res = await client.messages.parse({
          model,
          max_tokens: 4000,
          output_config: { effort: "low", format: zodOutputFormat(Mix) },
          system: "You build short music mixes from a candidate list. Only use trackIds from the list. Give each pick one short, friendly reason under 12 words.",
          messages: [{
            role: "user",
            content: JSON.stringify({ moods: req.moods, energy: req.energy, seedTrackId: req.seedTrackId ?? null, mixSize: 10, candidates })
          }]
        });
        if (res.stop_reason === "refusal" || !res.parsed_output) throw new Error("no usable answer: " + res.stop_reason);
        const ids = new Set(candidates.map(c => c.id));
        const picks = res.parsed_output.picks.filter(p => ids.has(p.trackId)).slice(0, 10);
        if (picks.length < 3) throw new Error("too few valid picks");
        return { source: "claude", picks };
      } catch (err) {
        console.warn("[recommend] falling back to local ranking:", err.message);
        return { source: "local-fallback", picks: localRank(tracks, req) };
      }
    }
  };
}
