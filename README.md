# Portfólió webapp

Személyes befektetés-követő: ETF-ek, részvények, kripto, állampapírok és ingatlan egy helyen,
Yahoo Finance árfolyamokkal és havi kimutatásokkal. Ingyenes, csak GitHub kell hozzá.

## Hogyan működik

| Rész | Hol van | Ki látja |
|---|---|---|
| Az app kódja | `portfolio-app` repó → GitHub Pages | nyilvános (csak kód, **adat nincs benne**) |
| Az adataid | `portfolio-data` repó (`data.json`, `prices.json`) | **privát**, csak te |
| Árfolyam-frissítés | GitHub Action a `portfolio-data` repóban | – |
| Belépés | GitHub token, eszközönként egyszer | – |

## Helyi futtatás (ezen a gépen)

```
cd app
npm install
npm run dev
```

Majd: http://localhost:5180 – ilyenkor az app közvetlenül a `../data` mappát olvassa és írja, token nem kell.

## Feltöltés a GitHubra (egyszeri beállítás)

1. **GitHub fiók** – ha még nincs: https://github.com/signup
2. **Két repó létrehozása** (https://github.com/new):
   - `portfolio-app` – **Public**
   - `portfolio-data` – **Private** (fontos!)
3. **Feltöltés** – a `app` mappát a `portfolio-app`-ba, a `data` mappát a `portfolio-data`-ba.
4. **GitHub Pages bekapcsolása** – `portfolio-app` → Settings → Pages → Source: **GitHub Actions**.
   Pár perc múlva elérhető: `https://<felhasználónév>.github.io/portfolio-app/`
5. **Token készítése** – https://github.com/settings/personal-access-tokens/new
   - Repository access: **Only select repositories** → `portfolio-data`
   - Permissions → Repository: **Contents: Read and write**, **Actions: Read and write**
   - Lejárat: pl. 1 év (lejáratkor újat kell készíteni, és újra belépni)
6. **Belépés** – nyisd meg a linket (gépen, telefonon), add meg: `<felhasználónév>/portfolio-data` + a token.
   Telefonon: Megosztás → „Hozzáadás a kezdőképernyőhöz”, így appként indul.

## Havi rutin

1. Áttekintés → **Kimutatás készítése** (friss árfolyamokkal elmenti az aktuális értéket)
2. A kimutatás oldalon **Nyomtatás / PDF**, ha meg akarod őrizni fájlként is
3. Ha volt vétel/eladás: Tranzakciók → új sor; bérleti díj: Ingatlan → Bérleti díjak

## Árfolyamok

A Yahoo Finance nem hivatalos végpontját használja (`scripts/fetch-prices.mjs`). Ha egy ticker nem jön le,
a Beállítások → Eszközök táblában javítsd a Yahoo-szimbólumot (pl. Xetra: `SXR8.DE`, London: `VHYD.L`,
kripto: `ETH-USD`), vagy adj meg kézi árat.
