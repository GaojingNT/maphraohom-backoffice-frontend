# Self-hosted fonts

Served through `next/font/local` in `src/app/layout.tsx`, so `next build`
needs no network access to Google Fonts.

| File | Source (github.com/google/fonts) | Version | Subset |
| --- | --- | --- | --- |
| `NotoSansThai.woff2` | `ofl/notosansthai/NotoSansThai[wdth,wght].ttf` at `8b0a1d0f5983` | 2.002 | Thai + Latin |
| `Archivo.woff2` | `ofl/archivo/Archivo[wdth,wght].ttf` at `56384eb502e3` | 2.001 | Latin |

Both are variable fonts cut down with fonttools: width fixed at 100, weight
limited to 400–800, and characters limited to the ranges Google Fonts uses for
those subsets. Characters outside them fall back to the next font in the stack.

Licensed under the SIL Open Font License 1.1: see `NotoSansThai-OFL.txt` and
`Archivo-OFL.txt`.
