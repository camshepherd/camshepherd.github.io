# Deploying camshepherd.com (GitHub Pages)

The site is hosted on **GitHub Pages** from this repo (`camshepherd/camshepherd.github.io`):

- **Every push to `main`** runs `.github/workflows/pages.yml`, which publishes the `public/` folder.
- **Game downloads** (the `.zip` builds) are attached to the **`games-v1` GitHub Release**, not stored in the repo. The download buttons in `public/data/papers.json` point at the Release asset URLs.
- **DNS** for `camshepherd.com` stays in **Google Cloud DNS** and points at GitHub.

There's no build step and no server to pay for.

---

## One-time setup

### 1. Repo settings

**Settings → Pages → Build and deployment → Source: GitHub Actions**.

### 2. Point camshepherd.com at GitHub (Google Cloud DNS)

```bash
gcloud config set project YOUR-GCP-PROJECT-ID
gcloud dns managed-zones list                  # note the NAME of the camshepherd.com zone
ZONE=camshepherd-com                           # ← that name

# See what's there now. Delete any existing A / AAAA / CNAME records on
# camshepherd.com and www.camshepherd.com that point elsewhere first.
# Leave MX (email) and TXT records alone.
gcloud dns record-sets list --zone=$ZONE

# Apex → GitHub Pages
gcloud dns record-sets create camshepherd.com. --zone=$ZONE --type=A --ttl=300 \
  --rrdatas=185.199.108.153,185.199.109.153,185.199.110.153,185.199.111.153
gcloud dns record-sets create camshepherd.com. --zone=$ZONE --type=AAAA --ttl=300 \
  --rrdatas=2606:50c0:8000::153,2606:50c0:8001::153,2606:50c0:8002::153,2606:50c0:8003::153

# www → GitHub (GitHub redirects it to the apex)
gcloud dns record-sets create www.camshepherd.com. --zone=$ZONE --type=CNAME --ttl=300 \
  --rrdatas=camshepherd.github.io.
```

If a record set already exists, `create` fails. Use `gcloud dns record-sets update` with the same flags instead, or delete the old one with `gcloud dns record-sets delete NAME --zone=$ZONE --type=TYPE`.

Check the records have gone live:

```bash
dig +short camshepherd.com A
dig +short www.camshepherd.com CNAME
```

### 3. Set the custom domain on GitHub

In **Settings → Pages → Custom domain**, enter `camshepherd.com` and click **Save**. GitHub checks the DNS and then issues an HTTPS certificate, which can take up to an hour. When it's ready, tick **Enforce HTTPS**.

(If you deploy with a custom Actions workflow, as this repo does, GitHub ignores any `CNAME` file, so the domain lives only in that setting.)

### 4. (Recommended) Verify the domain

Verifying the domain stops anyone else's Pages site from claiming `camshepherd.com`. Go to **github.com → your profile Settings → Pages → Add a domain**. GitHub shows a TXT record. Add it:

```bash
gcloud dns record-sets create _github-pages-challenge-camshepherd.camshepherd.com. --zone=$ZONE \
  --type=TXT --ttl=300 --rrdatas='"THE-CODE-GITHUB-SHOWS"'
```

Then click **Verify**.

### 5. Retire Firebase (if you set it up)

There's nothing to keep, because the site no longer uses Firebase. If you created a Firebase Hosting site, you can disable it from the Firebase console.

---

## Day-to-day

| Task | How |
|---|---|
| Preview locally | `python3 -m http.server 8080 --directory public`, then open http://localhost:8080 |
| Publish | `git push` to `main`. Watch it under the repo's **Actions** tab (about a minute) |
| Add a paper / game / photo | Edit `public/data/papers.json` (see README) and push |
| Add new game builds | Upload the zips to a Release (below), then put the URLs in `papers.json` |
| Roll back | Revert the commit and push, or re-run an older run under **Actions** |

### Uploading game builds to a Release

```bash
gh release upload games-v1 path/to/new-game-windows.zip --repo camshepherd/camshepherd.github.io
# URL: https://github.com/camshepherd/camshepherd.github.io/releases/download/games-v1/new-game-windows.zip
```

Or use **Releases → games-v1 → Edit → attach files** on github.com.

## Limits

- GitHub Pages: the published site can be up to 1 GB, with a soft limit of about 100 GB of traffic a month. The site is about 90 MB.
- Release downloads have no bandwidth cap, and each file can be up to 2 GB.
- Individual files pushed to the repo must be under 100 MB. The largest here is about 24 MB.
