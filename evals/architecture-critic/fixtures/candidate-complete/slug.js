const express = require("express");

const app = express();
app.use(express.urlencoded({ extended: false }));

// Replaces TokenFilter, which the legacy web.xml applied to every request
app.use((req, res, next) => {
  if (!req.get("X-Editor-Token")) {
    return res.status(401).send("missing token");
  }
  next();
});

const toSlug = (title) => title.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-");

app.post("/slug", (req, res) => {
  const title = req.body.title;
  if (typeof title !== "string" || title.trim() === "") {
    return res.status(400).send("title is required");
  }
  res.type("text/plain").send(toSlug(title));
});

module.exports = app;
