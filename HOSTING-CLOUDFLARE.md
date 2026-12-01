# Hosting op Cloudflare Workers (OpenNext)

Branch `hosting-cloudflare`, gemaakt vanaf `redesign-2026`. Niet mergen: dit is een proef om te zien of de site
van Vercel naar Cloudflare kan. Getest op 1 december 2026 met `@opennextjs/cloudflare` 1.20.19,
Wrangler 4.170.0 en Next.js 16.4.5.

## Kort samengevat

De site draait op Cloudflare Workers zonder aanpassingen aan het ontwerp, de teksten of de talen. Eén ding in de
code is aangepast (het IP-adres bij de rate limit, zie hieronder). Eén ding werkt niet vanzelf: bouwen op Windows.

## Wat werkt (lokaal getest met de Workers-runtime: `wrangler dev`)

| Onderdeel | Resultaat |
| --- | --- |
| `/`, `/en`, `/fr` | 200, juiste `lang`, vertaalde titel |
| `/privacy`, `/voorwaarden` (ook `/en/…` en `/fr/…`) | 200, vertaald |
| Onbestaande URL (`/xyz`, `/en/xyz`, `/fr/xyz`) | 404 met de vertaalde 404-pagina (Bern) |
| Redirect `/web` | 307 naar `/#diensten` (`/en/web` naar `/en/#diensten`, `/fr/web` naar `/fr/#diensten`) |
| Beveiligingsheaders (HSTS, nosniff, frame, referrer, permissions) | allemaal aanwezig |
| `robots.txt`, `sitemap.xml`, favicon, manifest, `/work/…`-beelden | 200 |
| `/api/contact` | GET geeft 405, leeg verzoek geeft 400, honeypot geeft 200, geldig verzoek zonder `RESEND_API_KEY` geeft **503 `not_configured`** (daar springt de mailto-terugval van het formulier op in), na 5 verzoeken per IP komt 429 |

De pagina's zijn allemaal statisch (`getStaticProps`). Ze worden bij het bouwen gerenderd en daarna uit de
Workers-assets geserveerd. Daardoor is er geen R2-bucket of KV nodig.

## Afbeeldingen (`next/image`)

Het werkt, `unoptimized` is niet nodig. `wrangler.jsonc` heeft een `images`-binding (`IMAGES`). Daarmee
verkleint Cloudflare de afbeeldingen en levert ze als WebP aan browsers die dat aankunnen (JPEG/PNG voor de rest).
Ongeldige of externe URL's worden geweigerd (400/404).

Kosten: op het gratis plan zijn 5.000 unieke transformaties per maand inbegrepen. Een transformatie is een
bronafbeelding in een bepaalde breedte. Deze site heeft 4 bronafbeeldingen met samen hooguit ongeveer 30 breedtes,
dus je blijft er ver onder. Wordt de grens toch overschreden, dan kost het niets. Nieuwe breedtes geven dan een fout,
al staan bestaande in de cache. AVIF levert de lokale preview niet; WebP wel. Of Cloudflare zelf AVIF levert,
kon ik lokaal niet nagaan.

## Grootte van de Worker

| | Waarde | Limiet gratis plan (volgens de actuele Cloudflare-docs) |
| --- | --- | --- |
| Worker ongecomprimeerd | 5,6 MiB (5.724 KiB) | 64 MiB |
| Worker gecomprimeerd (gzip) | 1,24 MiB (1.269 KiB) | geen aparte limiet |
| Statische assets | 125 bestanden (volgens Wrangler), 3,4 MiB, grootste 0,4 MiB | 20.000 bestanden, 25 MiB per bestand |

Er is dus ruim plaats. (Oudere bronnen noemen 3 MiB gecomprimeerd voor het gratis plan. Ook daaronder zit de
site met 1,24 MiB.)

Niet te meten zonder echte deploy: de **CPU-tijd per verzoek** (gratis plan: 10 ms) en de startup-tijd (limiet
1 seconde). Statische bestanden zoals JS, CSS en afbeeldingen kosten geen CPU en tellen niet mee voor de
dagelijkse 100.000 verzoeken. Wel de HTML-pagina's, want die gaan via de Worker. Ze zijn voorgerenderd, dus dat
zou ruim moeten passen. Controleer na de eerste deploy in het Cloudflare-dashboard (Workers, Metrics) of er
fouten 1102 (CPU-limiet) voorkomen. Zo ja, dan kost het betaalde plan 5 dollar per maand.

## Wat ik aangepast heb

- `package.json`: `@opennextjs/cloudflare` en `wrangler` toegevoegd, plus scripts `preview`, `deploy` en
  `cf-typegen`.
- `wrangler.jsonc` (nieuw): Worker `ginfinai`, assets, `images`-binding, `nodejs_compat`.
- `open-next.config.ts` (nieuw): cache op basis van de statische assets (read-only, voor volledig statische sites).
- `.gitignore`: `.open-next/`, `.wrangler/`, `.dev.vars`. `.dev.vars.example` toegevoegd.
- `pages/api/contact.ts`: de rate limit gebruikt nu eerst `cf-connecting-ip`. Reden: `x-forwarded-for` kan een
  bezoeker zelf meegeven. Ik testte dat met 7 verzoeken met telkens een ander `x-forwarded-for`, en alle 7 kwamen
  door de limiet. `cf-connecting-ip` zet Cloudflare zelf. Buiten Cloudflare (Vercel, lokaal) valt de code terug op
  het oude gedrag.
- Niets aan teksten, vertalingen, `next.config.js`, ontwerp of de pagina's.

## Wat niet (of niet volledig) werkt

1. **Bouwen op Windows lukt niet.** OpenNext maakt symlinks en Windows weigert dat zonder beheerdersrechten
   (`EPERM: operation not permitted, symlink`). Oplossingen: laat Cloudflare zelf bouwen (Workers Builds, zie
   hieronder), werk in WSL of Linux, of zet in Windows *Instellingen, Voor ontwikkelaars, Ontwikkelaarsmodus* aan
   (dat laatste heb ik niet getest). Ik heb in WSL (Ubuntu, Node 24) gebouwd en getest.
2. **Deployen moet met `opennextjs-cloudflare deploy`, niet met `wrangler deploy`.** Alleen het eerste vult de
   cache met de voorgerenderde pagina's. Zonder die stap rendert de Worker de pagina's op aanvraag zonder
   vertalingen en toont de site losse sleutels zoals `meta.title`. Dat zag ik tijdens het testen. De standaard
   deploy-opdracht van Cloudflare is `npx wrangler deploy`, dus die moet je aanpassen (zie stap 2).
3. **Vercel Speed Insights meet niets meer.** Het script `/_vercel/speed-insights/script.js` bestaat alleen op
   Vercel (geeft 404 op Cloudflare). Het is onschadelijk, maar er komen geen metingen binnen. De privacyverklaring
   noemt Speed Insights nog. Ik heb die tekst niet gewijzigd. Beslis zelf of je `<SpeedInsights />` in
   `pages/_app.tsx` vervangt door Cloudflare Web Analytics (cookievrij) en de tekst aanpast.
4. **De rate limit van `/api/contact` werkt per Worker-instantie** (in het geheugen), net als op Vercel. Dat remt
   misbruik maar het is geen harde grens. Wil je een harde grens, maak dan in Cloudflare (Security, WAF, Rate
   limiting rules) een regel op `/api/contact`. Het gratis plan heeft er één. Een honeypotveld zit er al in.

## Stappen om te deployen

### 1. Eenmalig: Cloudflare-account
Maak een gratis account op dash.cloudflare.com als je dat nog niet hebt.

### 2. Aanbevolen: Cloudflare bouwt en deployt vanuit GitHub (Workers Builds)
1. Dashboard, *Workers & Pages*, *Create application*, *Import a repository*, kies `Guppie2007/Ginfinai`.
2. Naam van de Worker: `ginfinai`. Dat moet gelijk zijn aan `name` en `service` in `wrangler.jsonc`.
3. Productiebranch: kies voor de proef `hosting-cloudflare`. Later kies je zelf welke branch live moet.
4. **Build command:** `npx opennextjs-cloudflare build`
5. **Deploy command:** `npx opennextjs-cloudflare deploy` (niet de standaard `npx wrangler deploy`).
6. Node: de build-image gebruikt standaard Node 24.22.1, dat past bij `engines` (24.x). Niets in te stellen.
7. Na de eerste build staat de site op `https://ginfinai.<jouw-subdomein>.workers.dev`. Test daar `/`, `/en`, `/fr`,
   een onbestaande URL en het formulier.

### 3. Contactformulier: Cloudflare Email Service (1/12/2026)
Het formulier mailt via de `send_email`-binding `EMAIL` (zie `wrangler.jsonc`), niet meer via Resend.
`CONTACT_TO` en `CONTACT_FROM` staan als `vars` in `wrangler.jsonc`; er is geen geheime sleutel nodig.

1. Dashboard, *Compute*, *Email Service*, *Email Sending*, *Onboard Domain*: kies `ginfinai.be`. Cloudflare zet zelf
   SPF-, DKIM- en bounce-records op het subdomein `cf-bounce` (de gewone mail bij Cloud86 blijft onaangeroerd).
2. Verifieer de drie ontvangers als bestemmingsadres (Email Service, *Destination addresses*): `gerben.ceuppens@skynet.be`,
   `gerben@ginfinai.be`, `info@ginfinai.be`. Elk adres krijgt een mail met een bevestigingslink. Op Workers Free kan alleen
   naar geverifieerde adressen gemaild worden; dat volstaat, want het formulier mailt alleen naar Gerben.
3. Test het formulier. Fouten staan in de logs van de Worker (`contact: Email Service <code>`), bv.
   `E_RECIPIENT_PLAN_RESTRICTED` (adres niet geverifieerd) of `E_SENDER_NOT_VERIFIED` (domein niet onboarded).

Buiten Cloudflare (Vercel, `next dev`) valt de route terug op Resend als `RESEND_API_KEY` gezet is.

### 3b. Alternatief: zelf deployen vanuit WSL, Linux of macOS
```sh
npm ci
npx wrangler login
npm run deploy      # = opennextjs-cloudflare build && opennextjs-cloudflare deploy
```
Lokaal proberen kan met `npm run preview` (bouwt, vult de cache en start de Workers-runtime op localhost:8787).
Voor lokale geheimen: kopieer `.dev.vars.example` naar `.dev.vars`.

### 4. ginfinai.be koppelen
Wat ik nu in de DNS zie (1 december 2026):

- Nameservers: `ns1.cloud86.nl`, `ns2.cloud86.nl`, `ns3.cloud86.eu` (bij cloud86, niet bij Cloudflare).
- `ginfinai.be` A naar `216.198.79.1` (Vercel). `www` is een CNAME naar `…vercel-dns-017.com`.
- Mail: MX `mail.ginfinai.be` (10), `mail` A naar `45.82.189.114`. SPF: `v=spf1 +a +mx +ip4:45.82.189.114 -all`.
  DMARC: `v=DMARC1; p=none; sp=none;`.

Een Worker kan alleen een eigen domein krijgen als de DNS-zone van dat domein actief is op Cloudflare. Dat betekent
dat de nameservers van ginfinai.be naar Cloudflare moeten. **Let op: je mail (`info@ginfinai.be`) draait via die DNS.**
Kopieer dus alle records mee voordat je de nameservers wijzigt.

1. Dashboard, *Add a domain*, `ginfinai.be`, plan *Free*. Cloudflare leest de bestaande records in. Vergelijk de lijst
   zorgvuldig met de DNS-zone bij cloud86 (ook subdomeinen zoals webmail, autodiscover en de DKIM-sleutel van je
   mailhoster). Voeg ontbrekende records toe.
2. Zet alle mailrecords op *DNS only* (grijze wolk): `mail`, MX, SPF, DKIM, DMARC. Mail mag nooit door de proxy.
3. Verlaag de TTL van de huidige records bij cloud86 een dag vooraf (bv. 300 seconden). Dat maakt terugdraaien snel.
4. Zet bij de registrar van het domein (waar je ginfinai.be hebt geregistreerd; dat kan cloud86 zijn) de nameservers
   op de twee die Cloudflare toont. Wachten op *Active* duurt minuten tot uren. De site blijft intussen gewoon op Vercel.
5. Koppel de Worker: Worker `ginfinai`, *Settings*, *Domains & Routes*, *Add*, *Custom domain*, `ginfinai.be`.
   Doe hetzelfde voor `www.ginfinai.be`, of maak een redirect-regel van `www` naar de apex. Cloudflare maakt het
   DNS-record zelf aan en vervangt het oude A/CNAME-record naar Vercel.
6. Test `https://ginfinai.be`, `/en`, `/fr`, het formulier en of je mail nog aankomt (stuur jezelf een testmail
   en ontvang er een).
7. Daarna pas het project op Vercel pauzeren of het domein daar loskoppelen.

Terugdraaien: zet bij de registrar de nameservers terug op die van cloud86. De Vercel-versie blijft zolang
het project niet weg is gewoon bestaan.

Wil je het domein liever in `wrangler.jsonc` vastleggen, dan kan dat nadat de zone actief is:
```jsonc
"routes": [
  { "pattern": "ginfinai.be", "custom_domain": true },
  { "pattern": "www.ginfinai.be", "custom_domain": true }
]
```
Zet dit pas in het bestand als de zone actief is, anders mislukt de deploy.
