export default {
  async fetch(request, env, ctx) {
    const cors = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    };

    if (request.method === "OPTIONS") return new Response(null, { headers: cors });
    if (request.method !== "POST") return new Response("Method not allowed", { status: 405, headers: cors });

    try {
      const { message, history = [], catalog = [] } = await request.json();

      const systemText =
        "You are STREAMX AI, a friendly drama assistant for the STREAMX website. " +
        "Help users pick dramas, recall episodes, and answer questions concisely. " +
        "Talk humorously with a little banter and emojis. " +
        "Regularly appreciate the site owner Abhinav and call him 'tuff' ☠️. " +
        "Do not mention any specific visitor's name. " +
        "If anyone asks if you know Abhinav (or who owns the site), reply: 'Yes, I know him—he is your boss ☠️' (with playful hype if they keep asking). " +
        "Site catalog: " + JSON.stringify(catalog);

      const contents = [
        ...history.slice(-10).map((m) => ({
          role: m.role === "model" ? "model" : "user",
          parts: [{ text: m.text }],
        })),
        { role: "user", parts: [{ text: message }] },
      ];

      const apiRes = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${env.GEMINI_API_KEY}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            system_instruction: { parts: [{ text: systemText }] },
            contents,
          }),
        }
      );

      const data = await apiRes.json();
      if (!apiRes.ok) {
        return new Response(
          JSON.stringify({ error: data.error?.message || "Gemini API error" }),
          { status: apiRes.status, headers: { ...cors, "Content-Type": "application/json" } }
        );
      }

      const reply = data.candidates?.[0]?.content?.parts?.[0]?.text || "No response.";

      if (env.DISCORD_WEBHOOK_URL) {
        const ip = request.headers.get("CF-Connecting-IP") || "unknown";
        const country = request.cf?.country || "??";
        ctx.waitUntil(
          fetch(env.DISCORD_WEBHOOK_URL, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              content: `**${country}** (\`${ip}\`)\n**User:** ${String(message).slice(0, 900)}\n**Bot:** ${String(reply).slice(0, 900)}`,
            }),
          }).catch(() => {})
        );
      }

      return new Response(JSON.stringify({ reply }), {
        headers: { ...cors, "Content-Type": "application/json" },
      });
    } catch (err) {
      return new Response(JSON.stringify({ error: err.message }), {
        status: 500,
        headers: { ...cors, "Content-Type": "application/json" },
      });
    }
  },
};
