# hvadsigerislam.dk

Oplysningsside mod islamofobi: spørgsmål om islam som klikbare firkanter, med kildebaserede svar.

- Hele siden er `index.html` (ingen build). Vercel udgiver den automatisk ved hvert push til `main`.
- Hvert spørgsmål er en `<template id="..." data-tag="..." data-q="...">`-blok i `index.html`. Kopiér en blok for at tilføje et nyt kort.
- Et kort kan linkes direkte, fx `hvadsigerislam.dk/#frafald`.

Teksterne er udkast og skal gennemgås, før de fjernes fra udkast-markeringen.

## Adgangskode og redigering (under ombygning)

- `middleware.js` låser hele siden bag en adgangskode. Den sættes i Vercel som miljøvariablen `ADMIN_PASSWORD`. Mangler den, er siden låst for alle.
- Når man er logget ind, vises en "✎ Rediger"-knap ved alle tekster og i hvert svar. "Gem" skriver rettelsen direkte til `main` via `api/save.mjs`, og Vercel udgiver siden igen efter cirka et minut. Det kræver miljøvariablen `GITHUB_TOKEN` (fine-grained token til dette repo med *Contents: Read and write*).
- Faste tekster redigeres via `data-edit="nøgle"` på elementet. Svarene redigeres som hele `<template>`-blokke.
- **Lancering:** sæt `SITE_OPEN=1` i Vercel og udgiv igen. Så er der ingen kode, og redigering er slået fra.
