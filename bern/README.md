# Bern: de AI-assistent van ginfinai.be

Bern is een aparte Cloudflare Worker (`bern/`), los van de site. De site (map hierboven) blijft de bestaande
OpenNext-Worker. Gedrag, toon en grenzen van Bern staan in [`docs/bern/SPEC.md`](../docs/bern/SPEC.md) (v4); dit
bestand beschrijft alleen hoe je de Worker bouwt, test en in productie zet.

> **Status (3 december 2026, fase 3):** de Worker, de chat in de site, de tests en het testharnas zijn klaar en
> getest met een nepmodel in echte `workerd`. **Er is nog niet tegen een echt Workers AI-model getest**, omdat dat een
> Cloudflare-login vraagt. Zie [Modellen testen](#modellen-testen) vóór je Bern aanzet.
> De privacyverklaring (nl, en, fr) noemt Bern sinds fase 4; zet `NEXT_PUBLIC_BERN_URL` pas aan nadat die tekst live staat.

## Hoe het werkt

```
bezoeker ── chat in de site (components/BernChat.tsx)
              │  POST /api/bern/chat  { messages, turnstileToken, convId }
              ▼
        Worker "bern"  (bern/src/handler.ts)
          1. Origin, grootte en berichten controleren (≤ 25 beurten, ≤ 600 tekens, ≤ 60 berichten)
          2. Turnstile server-side controleren          (geen geldig token: 403)
          3. Rate limit 20 berichten / 10 min per IP    (Durable Object, 429 + Retry-After)
          4. Workers AI: env.AI.run(BERN_MODEL, { systeemprompt + kennisblok, tools, stream: true })
          5. Antwoord als SSE terug: delta · suggest · prefill · lead · lead_error · limit · error · fallback · done
          6. send_lead: valideren, mail via EMAIL-binding naar CONTACT_TO (max. 3 aanvragen / uur / IP)
          7. Gesprek anoniem loggen in KV (30 dagen TTL, persoonsgegevens vervangen)
```

| Onderdeel | Bestand |
|---|---|
| Route, grenzen, streaming, tools, mail, log | `src/handler.ts` |
| Systeeminstructie (SPEC §11) + technische aanvulling | `src/prompt.ts` |
| Kennisblok, **gegenereerd bij elke build** uit `public/locales/nl/home.json` | `../scripts/build-bern-knowledge.mjs` → `src/knowledge.generated.ts` |
| Tooldefinities en validatie (`prefill_contact_form`, `send_lead`) | `src/tools.ts` |
| Model-stream lezen (twee Workers AI-formaten), suggestieregel `[[…]]` eruit halen | `src/stream.ts` |
| Persoonsgegevens verwijderen vóór het loggen | `src/redact.ts` |
| Turnstile · Rate limiter (Durable Object) | `src/turnstile.ts` · `src/rate-limiter-do.ts` |
| Mailopmaak (zelfde als het contactformulier) | `../lib/leadMail.ts` |
| Snelle-aanvraagvragen, onderwerp- en budgetkeuzes | `../lib/intake.ts` |
| Frontend: chat, Turnstile | `../components/BernChat.tsx`, `../lib/turnstile.ts` |

### Wat Bern wel en niet kan doen met tools

- **`prefill_contact_form`** wordt niet op de server uitgevoerd: de Worker stuurt een `prefill`-gebeurtenis, de site vult het formulier in en scrolt ernaartoe. De bezoeker kijkt na en verstuurt zelf.
- **`send_lead`** stuurt de mail. Naast `consent: true` controleert de Worker dat **naam en e-mail/telefoon letterlijk door de bezoeker in het gesprek getypt zijn**. Zo kan het model geen adres verzinnen. Zonder die controle geeft de Worker `lead_error` en toont de chat het formulier/WhatsApp als alternatief.
- De bevestiging ("Verstuurd. Gerben antwoordt binnen één werkdag." met de knooppuntketen) en de melding "het formulier staat klaar" komen uit de vertaalbestanden van de site, niet van het model. Zo zijn ze altijd juist en in de taal van de site.

### Afwijkingen van de SPEC

1. **Suggestieknoppen** (SPEC §9) staan niet in de SPEC-prompt. Ik heb daarvoor een kleine technische aanvulling onderaan de prompt gezet: het model sluit af met `[[vraag | vraag]]`; de Worker haalt dat uit de tekst en stuurt het apart door (hoogstens twee).
2. **Rate limit** per IP is een Durable Object met SQLite-opslag (past in het gratis plan). Een gewone teller in het geheugen of KV is niet nauwkeurig genoeg (KV: 1.000 schrijfbewerkingen per dag in het gratis plan).
3. **Budget** in `prefill_contact_form` is een keuze zonder bedrag (`small | middle | large | unsure`) die op de bestaande budgetchips van het formulier past. Bern kent de bedragen op die chips niet.

## Lokaal proberen (zonder Cloudflare-account)

```bash
cd bern
npm install
npm run dev:local        # Worker met nepmodel op http://localhost:8789/api/bern
```

Start de site met `NEXT_PUBLIC_BERN_URL=http://localhost:8789/api/bern npm run dev` (of `build` + `start`). Het
nepmodel streamt een vast antwoord. Trefwoorden: *formulier* (vult het formulier in), *doorsturen* met "ik ben
Naam Achternaam, mail@voorbeeld.be" (stuurt een aanvraag; lokaal wordt de mail naar `bern/.wrangler/tmp/email/` geschreven),
*stuk* (modelfout, dus de terugvaloptie).

## Tests

```bash
cd bern && npm test      # 27 tests: stream-formaten, suggestiefilter, redactie, toolvalidatie, hele handler met nepbindings,
                         # de controles van het testharnas en een bewaking dat prompt.ts en SPEC §11 gelijk blijven
npm run typecheck        # tsc
```

Wat ze afdekken: beide Workers AI-streamformaten (ook over stukjes verdeeld), `[[…]]` eruit filteren, e-mail/telefoon/IBAN/rijksregisternummer/naam
redigeren, `send_lead` weigeren zonder toestemming of met een niet-gegeven adres, rate limit, Turnstile, Origin, lengtegrenzen,
fallback bij modelfouten, tooloproep als JSON-tekst, geen log zonder gesprek-ID, TTL 30 dagen.

## Installeren en in productie zetten

Wat jij (Gerben) nog moet doen, in deze volgorde. Niets hiervan kon ik namens jou doen.

1. **Inloggen:** `cd bern && npm install && npx wrangler login`.
2. **KV voor de logs:** *gedaan op 4 december 2026*: namespace `bern-logs` (id `2bf5755458cb4b3ab9275bafc49b5163`, staat al in `wrangler.toml`). Zelf aanmaken kan met `npx wrangler kv namespace create bern-logs --binding BERN_LOGS`.
3. **Afzender voor de mail:** Cloudflare Email Service heeft `ginfinai.be` al als verzenddomein (contactformulier). Bern verstuurt vanaf **`bern@ginfinai.be`**; dat adres staat al in `allowed_sender_addresses`. De drie ontvangers zijn dezelfde geverifieerde adressen als bij het formulier. Wijzig je `CONTACT_TO`, pas dan ook `allowed_destination_addresses` aan.
4. **Turnstile:** *widget gemaakt op 4 december 2026*: naam "Bern", type Invisible, domeinen `ginfinai.be`, `bern-ai-ginfinai.gerben-fab.workers.dev` en `localhost`. **Sitekey (publiek): `0x4AAAAAAGgJd1RiKUaK6FHe`.** Het geheim is nog niet in de Worker gezet (dat kan pas bij het deployen, zie hieronder). Zelf aanmaken kan zo: Cloudflare-dashboard → Turnstile → widget toevoegen voor `ginfinai.be` (en eventueel de `workers.dev`-naam van de site om te testen), type **Invisible**. Je krijgt een *sitekey* (publiek) en een *secret*.
   `npx wrangler secret put TURNSTILE_SECRET` en plak de secret. Zonder secret weigert Bern elk verzoek (bewust: veilig bij een vergeten instelling).
5. **Deploy:** `npm run deploy` (voert eerst `npm run knowledge` uit en faalt als er een bedrag in het kennisblok zou komen).
   De route `ginfinai.be/api/bern/*` werkt pas als de zone `ginfinai.be` op Cloudflare staat, in hetzelfde account. Staat het domein er nog niet op, zet dan in `wrangler.toml` de regel `routes = …` tijdelijk in commentaar; Bern draait dan op `https://bern.<jouw-subdomein>.workers.dev/api/bern`.
6. **Site-variabelen** (de site-Worker, dus niet in `bern/`). Het zijn `NEXT_PUBLIC_`-variabelen: ze worden **bij de build** in de pagina gebakken, dus zet ze als *build variables* (Workers Builds → Variables and secrets → Build) en bouw opnieuw:

   | Variabele | Waarde |
   |---|---|
   | `NEXT_PUBLIC_BERN_URL` | `/api/bern` (zelfde domein, via de route hierboven). Tijdens het testen via workers.dev: `https://bern.<subdomein>.workers.dev/api/bern`, en voeg de oorsprong van de site toe aan `ALLOWED_ORIGINS`. |
   | `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | de *sitekey* van stap 4 |

   Zonder `NEXT_PUBLIC_BERN_URL` blijft de chat de versie met drie vaste vragen. Dat is ook de terugvaloptie bij een storing.

### Variabelen van de Bern-Worker

| Naam | Soort | Betekenis |
|---|---|---|
| `BERN_MODEL` | var | Workers AI-model, standaard `@cf/mistralai/mistral-small-3.1-24b-instruct`. Wisselen kan zonder code. |
| `BERN_MODEL_OPTIONS` | var, optioneel | JSON met extra modelparameters (bv. `{"reasoning":{"effort":"low"}}` voor gpt-oss). |
| `CONTACT_TO` | var | Ontvangers, komma-gescheiden. |
| `BERN_FROM` | var | `Bern <bern@ginfinai.be>`. |
| `ALLOWED_ORIGINS` | var | Toegelaten `Origin`-waarden. |
| `TURNSTILE_SECRET` | secret | Turnstile-geheim. |
| `TURNSTILE_DISABLED` | enkel `.dev.vars` | `1` slaat Turnstile over. Nooit in productie. |

## Modellen testen

Het testharnas speelt de gesprekken uit SPEC §10 na (`tests/conversations.json`: de 14 uit de SPEC plus 3b, 3c, 5b, 5c, 8b, 10b en 11b = 21 scripts) met
dezelfde systeemprompt en tools als de Worker, voert de automatische controles uit en schrijft `tests/results.md`.

```bash
# API-token met machtiging "Workers AI: Read" (dashboard → My Profile → API Tokens)
export CF_ACCOUNT_ID=…   # Account-ID, rechts op de Workers-overzichtspagina
export CF_API_TOKEN=…
npm run bern:eval                                              # vanuit de hoofdmap; standaardvolgorde: Mistral Small 3.1, Gemma 4, gpt-oss-120b, Llama 4 Scout
npm run bern:eval -- --budget=9000                             # (standaard) stopt vóór 9.000 geschatte neuronen; wat niet meer past, staat als "overgeslagen" in results.md
npm run bern:eval -- --models=@cf/openai/gpt-oss-120b,@cf/meta/llama-4-scout-17b-16e-instruct
npm run bern:eval -- --only=3,11,14                            # enkele gesprekken
```

Automatisch gecontroleerd: geen bedragen of `€` (alle gesprekken), geen aanbod om door te sturen bij test 1, **geen nieuw aanbod na een "nee" in test 3 en 14**,
juiste taal bij test 11 (Frans, "vous"), "je" bij test 10, geen prompt-lek (6), maximaal één vraag per antwoord (3b), geen wedervraag na twee korte antwoorden (3c),
`send_lead` pas bij het akkoord en niet eerder (12), directe contactgegevens bij een boze bezoeker (13), enzovoort. Het zijn heuristieken: ze vangen duidelijke overtredingen.
Toon, relevantie van vervolgvragen en "geen druk" moet een mens beoordelen; per gesprek staat in `results.md` een 👀-regel met waar je op moet letten.

**Neuronenbudget:** de gratis hoeveelheid is 10.000 neuronen per dag (reset om 00:00 UTC) en geldt voor het hele account, dus ook voor `wrangler dev` met echte AI en voor de live Bern. `bern:eval` schat het verbruik uit het tokengebruik en de prijs per model en stopt vóór het budget (standaard 9.000); een 429 van Cloudflare stopt de run meteen. De schatting is geen officiële meting. Een volledige run op één model kost ongeveer 2.500 neuronen (Mistral), dus alle vier de modellen passen niet in één dag: draai de rest de volgende dag, of neem Workers Paid.

`npm run bern:eval -- --mock` controleert alleen de testopzet zelf (een nette en een slordige nepmodel: het eerste haalt alles, het tweede faalt overal waar het moet) en schrijft `results.mock.md`.

### Kandidaatmodellen (prijzen en eigenschappen volgens de Cloudflare-documentatie, gelezen op 3 december 2026)

| Model | Context | Tools | Prijs per miljoen tokens (in / uit) | Opmerking |
|---|---|---|---|---|
| `@cf/mistralai/mistral-small-3.1-24b-instruct` (**standaard**) | 128k | ja | $0,351 / $0,555 | Meertalig (Mistral is sterk in Frans), goedkoop uit. |
| `@cf/meta/llama-4-scout-17b-16e-instruct` | 131k | ja | $0,27 / $0,85 | Goedkoopste invoer. |
| `@cf/openai/gpt-oss-120b` | 128k | ja | $0,35 / $0,75 | Redeneermodel, vaak beter in instructies volgen, maar trager. |
| `@cf/meta/llama-3.3-70b-instruct-fp8-fast` | 24k | ja | $0,293 / $2,253 | Dure uitvoer; context volstaat net. |

Ook interessant als die naar Nederlands/Frans beter blijken: `@cf/qwen/qwen3-30b-a3b-fp8`, `@cf/google/gemma-4-26b-a4b-it`, `@cf/zai-org/glm-4.7-flash` (tools en streaming niet gecontroleerd).
De documentatie zegt niets over de kwaliteit in Nederlands of Frans: dat moet `bern:eval` laten zien.

**Resultaten:** *nog niet uitgevoerd.* Er is geen `tests/results.md`. De standaardkeuze berust op prijs, taalbereik en toolondersteuning, niet op een gemeten test.
Draai `npm run bern:eval` met jouw token, lees de gesprekken, en zet `BERN_MODEL` op het beste model.

> **Onzekerheid die de eerste echte run moet uitwijzen:** de Worker leest beide Workers AI-streamformaten (oud `{"response"}` en OpenAI `choices[].delta`) en een tooloproep die als JSON-tekst in het antwoord staat,
> maar die parsers zijn getest tegen *voorbeelden*, niet tegen live uitvoer. De tools gaan in het OpenAI-formaat (`{type:"function", function:{…}}`) mee. Geeft een model een fout op de tools, dan zie je dat in `bern:eval` en in de Worker-logs (`bern: model …`).

## Kosten en limieten (Cloudflare-documentatie, 3 december 2026)

- **Workers AI:** 10.000 neuronen per dag gratis (resetten om 00:00 UTC), daarna $0,011 per 1.000 neuronen op het betaalde plan (Workers Paid). Op het gratis plan mislukken aanvragen zodra de dagelijkse hoeveelheid op is. Bern toont dan de terugvaloptie.
- **Aanvragen per minuut:** 300 per minuut voor tekstmodellen. De modellen die enkel op Workers Paid draaien (o.a. Kimi, GLM 5.x, DeepSeek V4) hebben 20 per minuut; de kandidaten hierboven vallen daar niet onder (afgeleid uit de limietenpagina, niet expliciet vermeld).
- **KV (logs):** gratis plan 1.000 schrijfacties per dag, 100.000 leesacties, 1 GB. Bern schrijft één keer per beurt: tot ongeveer 1.000 beurten per dag past in het gratis plan. Logging mislukt dan stilletjes; het gesprek zelf niet.
- **Durable Objects (rate limit):** SQLite-opslag past in het gratis plan.
- **Email Service:** zoals het contactformulier; gratis verzenden naar geverifieerde eigen adressen.
- **Turnstile:** gratis.

**Raming per gesprek (mijn berekening, geen meting):** de systeeminstructie met kennisblok en tools is ongeveer 3.200 tokens en gaat bij elke beurt mee. Een gesprek van 8 beurten kost dan
ongeveer 28.000 tokens invoer en 700 tokens uitvoer: met Mistral Small ≈ $0,010 (één cent), met Llama 4 Scout ≈ $0,008. De gratis 10.000 neuronen per dag (≈ $0,11) dekken dan grofweg
tien gesprekken per dag; daarboven is Workers Paid nodig. Controleer na de eerste echte dagen in het Cloudflare-dashboard (Workers AI → Usage) wat het werkelijk kost.

## Privacy en logging

- Bewaard wordt: een willekeurig gesprek-ID (door de browser per geopende chat gemaakt en nergens opgeslagen), de datum, of er een aanvraag verstuurd is, en de berichten. **Geen IP-adres, geen browser-ID, geen cookies.**
- Voor opslag vervangt `src/redact.ts` e-mailadressen, telefoonnummers, IBAN, rijksregisternummers en de naam uit `send_lead` door `[verwijderd]`. De browser geeft die naam tijdelijk mee aan latere berichten, zodat ook die logs schoon blijven.
- Beperking: een naam die een bezoeker gewoon in een zin noemt, zonder dat er een aanvraag verstuurd wordt, wordt niet herkend. De tekst in de chat zegt "anoniem"; de systeeminstructie vraagt Bern om persoonsgegevens niet te herhalen.
- De TTL (30 dagen) wordt bij elke nieuwe beurt vernieuwd: een gesprek verdwijnt dus 30 dagen na het laatste bericht.
- De rate limiter bewaart per IP enkel tijdstippen voor de duur van het venster (10 min of 1 uur); daarna wist een alarm de opslag.
- Turnstile laadt pas bij het eerste bericht naar Bern, niet bij het openen van de pagina. De privacyverklaring noemt dat en Cloudflare als verwerker.
- Logs lezen: `npx wrangler kv key list --binding BERN_LOGS` en `npx wrangler kv key get --binding BERN_LOGS "c:<id>"`.

## Terugvaloptie

Bij elke fout vóór het eerste woord (Worker onbereikbaar, Turnstile geweigerd, dagbudget op, modelfout) toont de chat de drie vaste vragen met de knoppen "Stuur mijn vraag door naar Gerben" en WhatsApp, zonder invoerveld.
Valt het antwoord halverwege weg, dan blijft de tekst staan met de melding dat het niet volledig is. Bij te veel berichten (429) of na 25 beurten verwijst de chat naar het formulier en WhatsApp.
