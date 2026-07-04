// Serverless storage proxy for Catshi.
// The browser talks to this (same-origin, no CORS). This talks to jsonblob
// server-to-server, where CORS does not apply. jsonblob dropped its CORS
// headers, which is why the page could not reach it directly.
//
// Routes:
//   POST /api/store           -> create a blob, returns { id }
//   GET  /api/store?id=<id>   -> read the blob JSON
//   PUT  /api/store?id=<id>   -> overwrite the blob JSON
//
// To swap the storage backend later, change JSONBLOB below. The upstream key
// (if any) stays server-side and never reaches the client.

const JSONBLOB = "https://jsonblob.com/api/jsonBlob";

module.exports = async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,PUT,POST,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") { res.status(204).end(); return; }

  const id = req.query && req.query.id;

  // req.body is auto-parsed by Vercel for application/json requests
  const bodyStr = req.body == null
    ? "{}"
    : (typeof req.body === "string" ? req.body : JSON.stringify(req.body));

  try {
    if (req.method === "POST") {
      const r = await fetch(JSONBLOB, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: bodyStr,
      });
      if (!r.ok) { res.status(502).json({ error: "create failed" }); return; }
      const loc = r.headers.get("Location") || "";
      const newId = loc.split("/").pop();
      if (!newId) { res.status(502).json({ error: "no id from upstream" }); return; }
      res.status(201).json({ id: newId });
      return;
    }

    if (req.method === "GET") {
      if (!id) { res.status(400).json({ error: "missing id" }); return; }
      const r = await fetch(JSONBLOB + "/" + encodeURIComponent(id));
      const text = await r.text();
      res.setHeader("Content-Type", "application/json");
      res.status(r.status).send(text);
      return;
    }

    if (req.method === "PUT") {
      if (!id) { res.status(400).json({ error: "missing id" }); return; }
      const r = await fetch(JSONBLOB + "/" + encodeURIComponent(id), {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: bodyStr,
      });
      const text = await r.text();
      res.setHeader("Content-Type", "application/json");
      res.status(r.status).send(text);
      return;
    }

    res.status(405).json({ error: "method not allowed" });
  } catch (e) {
    res.status(502).json({ error: "upstream unreachable" });
  }
};
