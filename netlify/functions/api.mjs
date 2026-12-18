import { getStore } from "@netlify/blobs";

const ADMIN_CODE = process.env.ADMIN_CODE || "kuka777";
const uid = (p) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

const DEFAULTS = {
  name: "RESTORANT KUKA",
  tagline: "Bar · Restorant · Durrës",
  about: "Mirë se vini te Restorant KUKA. Një vend i qetë me oborr të gjelbëruar, ushqim i shijshëm dhe shërbim i ngrohtë, për drekë, darkë ose një kafe me miqtë.",
  hours: "",
  address: "Rruga Alfonsi Vil i Napolit 1694, Durrës",
  phone: "069 655 5788",
  whatsapp: "355696555788",
  instagram: "",
  hero: "",
  menu: [
    { id: "c1", name: "Sallata", items: [
      { id: "i1", name: "Sallatë Greke", desc: "Domate, kastravec, qepë, ullinj, djathë feta", price: "400 L" },
      { id: "i2", name: "Sallatë Kuka", desc: "Sallatë e freskët me perime sezonale", price: "450 L" } ] },
    { id: "c2", name: "Pjata kryesore", items: [
      { id: "i3", name: "Fërgesë", desc: "Specialitet i shtëpisë", price: "700 L" },
      { id: "i4", name: "Peshk i freskët në skarë", desc: "Me perime në skarë", price: "1500 L" } ] },
    { id: "c3", name: "Pije", items: [
      { id: "i5", name: "Kafe", desc: "", price: "100 L" },
      { id: "i6", name: "Ujë", desc: "", price: "80 L" } ] },
  ],
  gallery: [],
};
const FIELDS = ["name", "tagline", "about", "hours", "address", "phone", "whatsapp", "instagram"];

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });

const s = (v, n) => String(v ?? "").slice(0, n);
const cleanMenu = (m) =>
  (Array.isArray(m) ? m : []).slice(0, 40).map((c) => ({
    id: s(c.id || uid("c"), 30),
    name: s(c.name, 80),
    items: (Array.isArray(c.items) ? c.items : []).slice(0, 200).map((i) => ({
      id: s(i.id || uid("i"), 30),
      name: s(i.name, 120),
      desc: s(i.desc, 300),
      price: s(i.price, 30),
      off: !!i.off,
    })),
  }));

export default async (req) => {
  const url = new URL(req.url);
  let store;
  try { store = getStore("kuka"); }
  catch (e) {
    if (req.method === "GET" && !url.searchParams.get("img")) return json(DEFAULTS);
    return json({ error: "Databaza nuk është e lidhur: " + e.message }, 500);
  }

  if (req.method === "GET" && url.searchParams.get("img")) {
    const id = url.searchParams.get("img").replace(/[^a-zA-Z0-9_-]/g, "");
    try {
      const r = await store.getWithMetadata(id, { type: "arrayBuffer" });
      if (!r) return new Response("Not found", { status: 404 });
      return new Response(r.data, {
        headers: { "content-type": r.metadata?.type || "image/jpeg", "cache-control": "public, max-age=31536000, immutable" },
      });
    } catch { return new Response("Error", { status: 500 }); }
  }

  let saved = {};
  try { saved = (await store.get("settings", { type: "json" })) || {}; }
  catch (e) {
    if (req.method === "GET") return json(DEFAULTS);
    return json({ error: "Databaza nuk është e lidhur: " + e.message }, 500);
  }
  const settings = { ...DEFAULTS, ...saved, gallery: saved.gallery || [] };

  if (req.method === "GET") return json(settings);
  if (req.method !== "POST") return json({ error: "Metodë e palejuar" }, 405);

  let body;
  try { body = await req.json(); } catch { return json({ error: "Kërkesë e gabuar" }, 400); }
  if (body.code !== ADMIN_CODE) return json({ error: "Kodi është i gabuar" }, 401);

  const persist = () => store.setJSON("settings", settings);

  switch (body.action) {
    case "login":
      return json({ ok: true, settings });

    case "save": {
      const d = body.settings || {};
      for (const f of FIELDS) if (typeof d[f] === "string") settings[f] = s(d[f], 2000);
      if (Array.isArray(d.menu)) settings.menu = cleanMenu(d.menu);
      await persist();
      return json({ ok: true, settings });
    }

    case "upload": {
      const m = /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(body.dataUrl || "");
      if (!m) return json({ error: "Foto e pavlefshme" }, 400);
      const id = uid("p");
      await store.set(id, Buffer.from(m[2], "base64"), { metadata: { type: m[1] } });
      const imgUrl = `/api?img=${id}`;
      if (body.kind === "hero") settings.hero = imgUrl;
      else settings.gallery.unshift({ id, url: imgUrl });
      await persist();
      return json({ ok: true, settings });
    }

    case "delete": {
      settings.gallery = settings.gallery.filter((g) => g.id !== body.id);
      try { await store.delete(String(body.id).replace(/[^a-zA-Z0-9_-]/g, "")); } catch {}
      await persist();
      return json({ ok: true, settings });
    }

    case "clearHero":
      settings.hero = "";
      await persist();
      return json({ ok: true, settings });

    default:
      return json({ error: "Veprim i panjohur" }, 400);
  }
};

export const config = { path: "/api" };
