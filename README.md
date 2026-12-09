# Portfolio 3D

Source of [raszyk.dev](https://raszyk.dev): a scroll-driven walk past the projects in a Three.js scene.
The previous Jekyll site is kept on the `legacy-jekyll-site` branch.

Pushing to `main` builds and deploys the site with GitHub Actions (`.github/workflows/deploy.yml`).
GitHub Pages must use **GitHub Actions** as its source (Settings → Pages → Build and deployment).
`public/CNAME` keeps the custom domain.

```
npm install
npm run dev       # http://localhost:5180
npm run build     # static site in dist/
```

- `src/data.js` – all text: profile, experience, skills, projects (newest first).
- `src/scene.js` – Three.js scene; loaded lazily, so the 2D page works without it.
- `src/main.js` – renders the content, maps scroll to camera keyframes, project modal.
- `public/` – screenshots, CV PDF, favicons.

2D fallback: used automatically when WebGL2 is missing, via the 3D/2D toggle in the nav
(remembered), or with `?lite` in the URL. Reduced-motion users get a still scene.
On slow devices the scene drops resolution and particles after the first two seconds.
