#!/usr/bin/env python3
"""Generate public/play/<id>/index.html for every game in papers.json that has a "web" block.

    python3 scripts/make_play_pages.py

Each game's Unity WebGL build must already be in public/play/<id>/ with
Build/<id>.json, Build/UnityLoader.js and TemplateData/ (copy TemplateData from ship-shooter).
"""
import json
from pathlib import Path
ROOT = Path(__file__).resolve().parent.parent
tpl = (ROOT / "scripts/play_page_template.html").read_text()
data = json.loads((ROOT / "public/data/papers.json").read_text())
for g in data["games"]:
    if not g.get("web"):
        continue
    dls = g.get("downloads", [])
    html = tpl.format(
        id=g.get("webId", g["id"]), title=g.get("fullTitle", g["title"]), when=g.get("when", ""),
        first_dl=dls[0]["href"] if dls else "/",
        dl_buttons="\n".join(f'    <a class="btn btn--ghost" href="{d["href"]}" download>{d["label"]}</a>' for d in dls),
        web_size=g["web"].get("size", "a few MB"),
    )
    out = ROOT / "public/play" / g.get("webId", g["id"]) / "index.html"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(html)
    print("play page ✓", out.relative_to(ROOT))
