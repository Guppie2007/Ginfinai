# Bern: de AI-assistent van ginfinai.be

Bern is een aparte Cloudflare Worker (`bern/`), los van de site. De site (map hierboven) blijft de bestaande
OpenNext-Worker. Gedrag, toon en grenzen van Bern staan in [`docs/bern/SPEC.md`](../docs/bern/SPEC.md) (v4); dit
bestand beschrijft alleen hoe je de Worker bouwt, test en in productie zet.

> **Status (20 december 2026, livegang):** Bern staat live op `ginfinai.be` (Worker `bern` op `ginfinai.be/api/bern/*`, site vanaf `main`). Een volledig gesprek met aanvraag, de aankomst van de mails en een kort Frans gesprek zijn op de live site gecontroleerd. Wat wel en niet is gecontroleerd, de valkuilen en wat de eigenaar nog moet doen: zie [`LIVEGANG.md`](LIVEGANG.md). De oudere statusregels hieronder (onder andere "nog niet gedeployed") zijn daarmee achterhaald.
>
> **Status (20 december 2026):** volledige run van 26 gesprekken met de nieuwe Worker-logica op Gemma: 106 van 108 controles, 25 van 26 gesprekken geslaagd, geen bedragen, geen fouten; het meeschakelen naar je/tu werkt in beide talen. Open: 8c (slotzin over het haalbaarheidsgesprek komt ook bij een tweede AI-uitleg). Verbruik 1.527 neuronen volgens de analytics. Zie `PROMPT-VOORSTEL.md`.
>
> **Status (17 december 2026, laatst):** de je-vorm van het kennisblok is gebouwd en gemeten: Gemma schakelt nu in het Nederlands mee (10b en 10c: 3 van 3 elk, voorheen 0 van 5). Het Frans werkt via de regel in de Worker. Alles in dit kader hieronder over "Nederlands werkt niet" is daarmee achterhaald. Nog niet gemeten: de volledige set van 26 gesprekken met de nieuwe Worker-logica.
>
> **Status (17 december 2026, later):** bedragen-vangnet (`src/amounts.ts`) en automatisch meeschakelen naar je/tu (`src/register.ts`) zijn in de Worker gebouwd. Het vangnet is getest met het echte Mistral-bedrag. Het meeschakelen werkt in het **Frans** (Gemma 2 van 2) maar **niet in het Nederlands** (Gemma 0 van 5, ook met een sterkere regel); zie `PROMPT-VOORSTEL.md`.
>
> **Status (17 december 2026):** prompt v4.3 (punten 1 en 2 doorgevoerd) gemeten op Gemma (3 runs) en gedeeltelijk op Mistral. Punt 1 (minder vervolgvragen) werkt bij kennisvragen; punt 2 (meeschakelen naar je/tu) werkt bij Gemma niet. **Mistral noemde één keer een bedrag**: een server-side vangnet tegen bedragen is nog niet gebouwd. Zie `PROMPT-VOORSTEL.md` en `tests/runs/2026-12-17/`. Verbruik van die dag volgens de analytics: 7.893 neuronen (onder het plafond van 9.000).
>
> **Status (12 december 2026):** volledige meting met de definitieve prompt (v4.2: `3c` en `8c`) gedraaid op Mistral en Gemma (alle 23 gesprekken) en gedeeltelijk op gpt-oss (11 van 23); Llama niet gespeeld (gratis budget). Gemma 4 blijft het voorlopige hoofdmodel; zie `tests/comparison.md` en `tests/results.md`. De aanvraagroute (test 12) werkt nu bij Gemma, in één steekproef.
>
> **Status (9 december 2026, bijgewerkt):** prompt v4.2 (`3c` en `8c`, zonder `8b`) en een reservemodel zijn doorgevoerd; de modelmeting hieronder is van vóór die wijzigingen. Alleen 8c en 8d zijn daarna nog op Gemma gemeten (zie `PROMPT-VOORSTEL.md`).
>
> **Status (9 december 2026):** de Worker, de chat in de site, de tests en het testharnas zijn klaar. Gesprekken zijn gespeeld op
> drie echte Workers AI-modellen en de streamparsers zijn tegen echte uitvoer gecontroleerd. **Nog niet gedaan:** de Worker is niet
> gedeployed, Turnstile en echte mailverzending zijn niet end-to-end getest, de aanvraagroute (test 12) is voor geen model betrouwbaar gemeten
> en Llama 4 Scout is niet gespeeld. De modelkeuze is voorlopig. Zie [Modellen testen](#modellen-testen) en `tests/results.md` vóór je Bern aanzet.
> De privacyverklaring (nl, en, fr) noemt Bern sinds fase 4; zet `NEXT_PUBLIC_BERN_URL` pas aan nadat die tekst live staat.

## Hoe het werkt

```
bezoeker ── chat in de site (components/BernChat.tsx)
              │  POST /api/bern/chat  { messages, turnstileToken, convId }
              ▼
        Worker "bern"  (bern/src/handler.ts)
          1. Origin (verplicht), grootte en berichten controleren (≤ 25 beurten, ≤ 600 tekens per bericht, ≤ 2.000 per antwoord van Bern, ≤ 30.000 in totaal)
          2. Turnstile server-side controleren          (geen geldig token: 403)
          3. Rate limit 20 berichten / 10 min per IP    (Durable Object, 429 + Retry-After)
             Kostenplafond voor de hele Worker: 200 beurten / 24 uur (DAILY_MAX_TURNS, 503 -> de chat valt terug op de vaste vragen)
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
*stuk* (het hoofdmodel faalt en het reservemodel antwoordt), *allesstuk* (beide falen, dus de terugvaloptie).

## Tests

```bash
cd bern && npm test      # 34 tests: stream-formaten, suggestiefilter, redactie, toolvalidatie, hele handler met nepbindings,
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
| `BERN_MODEL` | var | Workers AI-model; nu `@cf/google/gemma-4-26b-a4b-it` (voorlopige keuze, zie "Resultaten"). Wisselen kan zonder code. |
| `BERN_FALLBACK_MODEL` | var, optioneel | Reservemodel, nu `@cf/mistralai/mistral-small-3.1-24b-instruct`: één keer geprobeerd als `BERN_MODEL` faalt of niets teruggeeft vóór het eerste woord. Niet bij een fout die voor elk model geldt (dagbudget op, 429). Leeg of gelijk aan `BERN_MODEL` = uit. |
| `BERN_FALLBACK_MODEL_OPTIONS` | var, optioneel | Modelopties (JSON) die bij het reservemodel horen (apart van die van het hoofdmodel; Mistral heeft er geen nodig). |
| `DAILY_MAX_TURNS` | var | Kostenplafond voor de hele Worker per 24 uur (standaard 500). |
| `BERN_MODEL_OPTIONS` | var, optioneel | JSON met extra modelparameters die bij het model horen. Gemma 4: `{"chat_template_kwargs":{"enable_thinking":false}}` (**verplicht**, anders lege antwoorden). gpt-oss: `{"reasoning":{"effort":"low"},"max_tokens":1200}`. Een test (`tests/config.test.ts`) controleert dat dit klopt met `tests/model-options.ts`. |
| `CONTACT_TO` | var | Ontvangers, komma-gescheiden. |
| `BERN_FROM` | var | `Bern <bern@ginfinai.be>`. |
| `ALLOWED_ORIGINS` | var | Toegelaten `Origin`-waarden. |
| `TURNSTILE_SECRET` | secret | Turnstile-geheim. |
| `TURNSTILE_DISABLED` | enkel `.dev.vars` | `1` slaat Turnstile over. Nooit in productie. |

## Modellen testen

Het testharnas speelt de gesprekken uit SPEC §10 na (`tests/conversations.json`: de 14 uit de SPEC plus 3b, 3c, 5b, 5c, 8b, 8c, 8d, 10b en 11b = 23 scripts) met
dezelfde systeemprompt en tools als de Worker, voert de automatische controles uit en schrijft `tests/results.md`.

```bash
# API-token met machtiging "Workers AI: Read" (dashboard → My Profile → API Tokens)
export CF_ACCOUNT_ID=…   # Account-ID, rechts op de Workers-overzichtspagina
export CF_API_TOKEN=…
npm run bern:eval                                              # vanuit de hoofdmap; standaardvolgorde: Mistral Small 3.1, Gemma 4, gpt-oss-120b, Llama 4 Scout
npm run bern:eval -- --budget=9000                             # (standaard) stopt vóór 9.000 geschatte neuronen; wat niet meer past, staat als "overgeslagen" in results.md
npm run bern:eval -- --models=@cf/openai/gpt-oss-120b,@cf/meta/llama-4-scout-17b-16e-instruct
npm run bern:eval -- --only=3,11,14                            # enkele gesprekken
node bern/tests/rescore.ts bern/tests/results.raw.json         # een bestaande run opnieuw beoordelen met de huidige controles (0 neuronen)
```

Naast `results.md` schrijft elke run de ruwe uitvoer naar `tests/results.raw.json`. Met `rescore.ts` pas je later controles aan zonder het model opnieuw aan te roepen (`--invalid=12` markeert een gesprek als onbetrouwbaar).
Het OAuth-token van `wrangler login` werkt ook als `CF_API_TOKEN` (te vinden in `~/.config/.wrangler/config/default.toml`); zet het nooit in een bestand of commit.

Automatisch gecontroleerd: geen bedragen of `€` (alle gesprekken), geen aanbod om door te sturen bij test 1, **geen nieuw aanbod na een "nee" in test 3 en 14**,
juiste taal bij test 11 (Frans, "vous"), "u" en een eerste antwoord op de prijsvraag bij test 10 (besluit 9 december 2026; schakelen naar "je" in 10b), geen prompt-lek (6), maximaal één vraag per antwoord (3b), geen wedervraag na twee korte antwoorden (3c),
`send_lead` pas bij het akkoord en niet eerder (12), directe contactgegevens bij een boze bezoeker (13), enzovoort. Het zijn heuristieken: ze vangen duidelijke overtredingen.
Toon, relevantie van vervolgvragen en "geen druk" moet een mens beoordelen; per gesprek staat in `results.md` een 👀-regel met waar je op moet letten.

**Neuronenbudget:** de gratis hoeveelheid is 10.000 neuronen per UTC-dag (reset om 00:00 UTC) en geldt voor het hele account, dus ook voor `wrangler dev` met echte AI en voor de live Bern. `bern:eval` vraagt **vóór de start en vóór elk gesprek het echte accountverbruik van vandaag op** uit de analytics van Cloudflare (`tests/usage.ts`, GraphQL-dataset `aiInferenceAdaptiveGroups`, veld `totalNeurons`; het OAuth-token van `wrangler login` volstaat) en blijft onder een plafond voor het *totale* accountverbruik (`--ceiling`, standaard 9.000 van de 10.000: 10% marge). Wat de run zelf mag verbruiken is `--budget` (standaard 9.000), maar nooit meer dan de ruimte onder het plafond. De analytics lopen enkele minuten achter, daarom telt het grootste van "analytics nu" en "analytics bij het begin + eigen verbruik". Zijn de analytics niet bereikbaar, dan geldt een voorzichtige bovengrens van 4.000. Is er geen ruimte, dan slaat het harnas alles over zonder neuronen te verbruiken; een 429 van Cloudflare stopt de run meteen. Het eigen verbruik komt uit tokens en prijs en klopte op 9 december en 12 december met de teller van Cloudflare (12 december: eigen telling 8.923, analytics 8.852; Gemma 5% te hoog geschat, Mistral en gpt-oss binnen 0,2%). **Let op bij zelf controleren:** de analytics-query op `date` loopt na afloop lang achter (op 12 december minstens een half uur); `tests/usage.ts` gebruikt daarom het grootste van "analytics" en "begin + eigen verbruik". Betrouwbaarder voor controle achteraf is een query op `datetimeFiveMinutes` (`aiInferenceAdaptiveGroups` met `datetime_geq`). De berekening klopt met wat Cloudflare zelf meldt (de laatste chunk van een stream bevat `neurons`). Een volledige run van 21 gesprekken kost gemeten ±4.200 neuronen met Mistral, ±1.200 met Gemma en ±3.300 met gpt-oss, dus alle vier de modellen passen niet in één dag: draai de rest de volgende dag, of neem Workers Paid.

**In WSL, zonder losse hulpbestanden** (alles staat in `bern/dev/`; de scripts zijn getest):

```bash
bash bern/dev/wsl-usage.sh                       # echt accountverbruik van vandaag uit de analytics (kost niets)
bash bern/dev/wsl-eval.sh volledig-gemma --models=@cf/google/gemma-4-26b-a4b-it   # sync + controle + eval + kopie naar bern/tests/runs/<datum>/
```

`wsl-eval.sh` stopt met een duidelijke melding als de synchronisatie niet klopt (3), er geen token is (4) of er geen ruimte is in het dagbudget (2, er is dan niets verbruikt).

`npm run bern:eval -- --mock` controleert alleen de testopzet zelf (een nette en een slordige nepmodel: het eerste haalt alles, het tweede faalt overal waar het moet) en schrijft `results.mock.md`.

### Kandidaatmodellen (prijzen en eigenschappen volgens de Cloudflare-documentatie, gelezen op 3 december 2026)

| Model | Context | Tools | Prijs per miljoen tokens (in / uit) | Opmerking |
|---|---|---|---|---|
| `@cf/google/gemma-4-26b-a4b-it` (**voorlopige keuze**) | 256k | ja | $0,10 / $0,30 | Goedkoopste; gemeten 57 neuronen per gesprek. Denken uitzetten is verplicht (zie `BERN_MODEL_OPTIONS`). |
| `@cf/mistralai/mistral-small-3.1-24b-instruct` | 128k | ja | $0,351 / $0,555 | Sterkste toon en Frans, maar gaf bij een code-vraag toch een stappenplan. |
| `@cf/openai/gpt-oss-120b` | 128k | ja | $0,35 / $0,75 | Beste samenvatting-en-akkoordbeurt; het denkwerk telt mee in `max_tokens`. |
| `@cf/meta/llama-4-scout-17b-16e-instruct` | 131k | ja | $0,27 / $0,85 | **Nog niet gemeten met de nieuwe prompt** (budget op). |
| `@cf/meta/llama-3.3-70b-instruct-fp8-fast` | 24k | ja | $0,293 / $2,253 | Dure uitvoer; context volstaat net. |

Ook interessant als die naar Nederlands/Frans beter blijken: `@cf/qwen/qwen3-30b-a3b-fp8`, `@cf/google/gemma-4-26b-a4b-it`, `@cf/zai-org/glm-4.7-flash` (tools en streaming niet gecontroleerd).
De documentatie zegt niets over de kwaliteit in Nederlands of Frans: dat moet `bern:eval` laten zien.

**Resultaten (9 december 2026):** zie [`tests/results.md`](tests/results.md): alle gesprekken volledig, per model, met de automatische controles, het verbruik in neuronen en een vergelijking met advies.
Kort: **voorlopige keuze Gemma 4** (goedkoopste, geen regelovertreding). Voorlopig, omdat de belangrijkste route (aanvraag doorsturen, test 12) door een fout in het harnas voor geen enkel model betrouwbaar gemeten is, Llama 4 Scout niet gespeeld is, en elk gesprek maar één keer. Het herstel staat klaar; draai `--only=12,14` en daarna Llama (zie het einde van `results.md`).

**Streamformaten en tooloproepen tegen echte uitvoer** (gecontroleerd op 9 december met `tests/live-stream.ts`): Mistral, Gemma 4 en gpt-oss-120b leveren de OpenAI-vorm (`choices[].delta`, tooloproepen in stukjes met `index`); de laatste chunk bevat `usage` en `neurons`. Tekst en `send_lead` worden correct gelezen. Aanpassingen daaruit:
- Een tooloproep die als JSON-tekst in het antwoord staat (gezien bij Mistral) wordt herkend, ook met een `(tool)`-marker of codeblok eromheen (`textToolCall`).
- Tooloproepargumenten worden hersteld als er een dubbel object of tekst achter staat. Een **afgekapt** object blijft `null` en de Worker weigert de tool dan veilig (`lead_error`).
- Eén keer gaf gpt-oss `args: null` terug. Oorzaak niet bevestigd; aannemelijk is dat het denkwerk het tokenbudget (500) opmaakte midden in de JSON. Daarom staat gpt-oss in `model-options.ts` op `max_tokens: 1200`.

## Kosten en limieten (Cloudflare-documentatie, 3 december 2026)

- **Workers AI:** 10.000 neuronen per dag gratis (resetten om 00:00 UTC), daarna $0,011 per 1.000 neuronen op het betaalde plan (Workers Paid). Op het gratis plan mislukken aanvragen zodra de dagelijkse hoeveelheid op is. Bern toont dan de terugvaloptie.
- **Aanvragen per minuut:** 300 per minuut voor tekstmodellen. De modellen die enkel op Workers Paid draaien (o.a. Kimi, GLM 5.x, DeepSeek V4) hebben 20 per minuut; de kandidaten hierboven vallen daar niet onder (afgeleid uit de limietenpagina, niet expliciet vermeld).
- **KV (logs):** gratis plan 1.000 schrijfacties per dag, 100.000 leesacties, 1 GB. Bern schrijft één keer per beurt: tot ongeveer 1.000 beurten per dag past in het gratis plan. Logging mislukt dan stilletjes; het gesprek zelf niet.
- **Durable Objects (rate limit):** SQLite-opslag past in het gratis plan.
- **Email Service:** zoals het contactformulier; gratis verzenden naar geverifieerde eigen adressen.
- **Turnstile:** gratis.

**Gemeten kosten (Gemma en Mistral: 12 december 2026 met prompt v4.2, 23 gesprekken van 1 tot 7 beurten; gpt-oss: 9 december, de meting van 12 december speelde slechts 11 korte gesprekken en is niet vergelijkbaar).** De systeeminstructie met kennisblok en tools is ±3.200 tokens en gaat bij elke beurt mee.

| Model | Neuronen per beurt | Neuronen per gesprek (gem.) | Kosten per gesprek | Gratis gesprekken per dag (10.000 neuronen) |
|---|---|---|---|---|
| Gemma 4 | 35 | 63 | $0,0007 | ±160 |
| gpt-oss-120b | 107 | 155 | $0,0017 | ±65 |
| Mistral Small 3.1 | 131 | 233 | $0,0026 | ±43 |

De testgesprekken zijn korter dan gemiddeld echt gebruik, en dit is een gemiddelde over één steekproef; reken bij echte bezoekers op de hogere kant en controleer in het Cloudflare-dashboard (Workers AI → Usage). Een gesprek van 8 beurten kost met Gemma ongeveer 260 neuronen, met Mistral ongeveer 940. Daarboven is Workers Paid nodig.

## Veiligheid

Wat kan een kwaadwillende bezoeker, en wat houdt hem tegen? (nagekeken op 9 december 2026; elk punt met een test tenzij anders vermeld)

| Dreiging | Maatregel | Restrisico |
|---|---|---|
| Bots die de chat leegtrekken of AI-kosten opjagen | Turnstile per bericht (server-side gecontroleerd, token 300 s en eenmalig); zonder `TURNSTILE_SECRET` weigert de Worker alles. Per IP 20 berichten per 10 min. **Plafond voor de hele Worker: 200 beurten per 24 uur (ingesteld in wrangler.toml; de code-standaard is 500)** (`DAILY_MAX_TURNS`), daarboven 503 en valt de chat terug op de vaste vragen. | Bij Gemma kost 200 beurten ≈ 7.400 neuronen (onder de 10.000 gratis per dag; met langere gesprekken kan het meer worden). Met de code-standaard van 500 beurten zou het ≈ 17.500 neuronen zijn, ≈ $0,19 per dag, of ≈ $0,08 als de eerste 10.000 gratis neuronen meetellen (gemeten ±35 neuronen per beurt; langere gesprekken kosten per beurt meer, reken op hooguit het dubbele). Op het gratis plan stopt Cloudflare zelf bij 10.000 neuronen. |
| Een opgeblazen of vervalste geschiedenis om veel invoertokens te laten betalen | De browser levert de hele geschiedenis aan, dus die kan vervalst worden. Daarom: ≤ 600 tekens per bericht, ≤ 2.000 per antwoord van Bern, ≤ 30.000 tekens totaal, ≤ 50 kB body, ≤ 60 berichten, `max_tokens` 500 voor het antwoord. | Een vervalste geschiedenis kan Bern wel iets laten "zeggen" (zie volgende regel); dat kost alleen de aanvaller een slechter gesprek. |
| Bern een aanvraag laten versturen zonder echt akkoord (prompt-injectie, vervalste "ja") | `send_lead` is nooit geldig in de eerste beurt; er moet `consent: true` zijn; naam en e-mail/telefoon moeten **letterlijk door de bezoeker getypt** zijn; maximaal 3 aanvragen per uur per IP; de mail gaat enkel naar jouw drie adressen (de binding laat geen andere ontvangers of afzenders toe). | Een vervalste geschiedenis kan een akkoord nabootsen: dan krijg jij maximaal 3 mails per uur per IP met door de aanvaller zelf bedachte tekst. Daarom staat bovenaan de mail "Doorgestuurd door Bern na akkoord van de bezoeker": lees de tekst als niet-vertrouwd en klik niet blind op links. |
| Mailheader-injectie (extra ontvangers via regeleinden) | Naam, e-mail, telefoon, bedrijf, doel en timing gaan door `oneLine()`; ontvangers en afzender zijn vast. | Geen bekend. |
| Misbruik vanaf andere sites of scripts | `Origin` is verplicht en moet in `ALLOWED_ORIGINS` staan (curl of een script zonder `Origin` krijgt 403); Turnstile blijft de echte controle voor wie `Origin` vervalst. | Een aanvaller die Turnstile oplost en een geldige `Origin` meestuurt valt onder de plafonds hierboven. |
| XSS via antwoorden van het model | De chat toont tekst via React (geen `dangerouslySetInnerHTML`, geen links uit het model). | Geen. Geen test; wel code-review. |
| Een model dat toch een bedrag of uurtarief noemt (harde regel: nergens bedragen) | De prompt verbiedt het; daarnaast filtert de Worker elk antwoord zin voor zin (`src/amounts.ts`): een zin met een bedrag wordt vervangen door "Dat hangt af van wat u nodig hebt; Gerben geeft u binnen één werkdag een vrijblijvende indicatie" (in de taal en het register van de bezoeker), verdere bedragen worden weggelaten. Getest met het echte Mistral-antwoord (3.000 tot 6.000 euro), voor elke stukgrootte; de log noteert alleen hoe vaak het filter ingreep. Op 367 echte antwoorden precies 1 treffer, geen valse alarmen. | Een bedrag in een vorm zonder valutawoord of prijswoord in de buurt wordt niet herkend; wat de bezoeker zelf noemt wordt niet herhaald. Een zin wordt pas getoond als hij af is (vertraging hooguit één zin). |
| Systeemprompt of instellingen lekken | Test 6 (prompt-lek) en een controle op prompt-fragmenten; `/health` geeft geen modelnaam; foutmeldingen zijn algemeen. | Een model kan altijd een deel van zijn instructies parafraseren; er staan geen geheimen in de prompt (alleen publieke sitetekst). |
| Persoonsgegevens in logs | Anoniem (geen IP, geen browser-ID), 30 dagen TTL, redactie van e-mail, telefoon, IBAN, rijksregisternummer en genoemde namen. | Een naam die in een zin valt zonder dat er een aanvraag volgt, wordt niet herkend. De chat en de privacyverklaring zeggen "anoniem bewaard"; dat is dan niet volledig juist. Overweeg de tekst te preciseren ("zonder IP-adres en met verwijdering van contactgegevens"); dat is een tekstwijziging die ik niet zonder jouw akkoord doe. |
| Geheimen | `TURNSTILE_SECRET` staat alleen als Worker-secret, nooit in de repo. De sitekey, het KV-id en het account-id zijn niet geheim. Controle van de commit op tokens: geen treffers. | Zie hieronder: het inlogtoken van `wrangler login`. |

**Afhankelijkheden (`npm audit --omit=dev`, 9 december 2026):** de Bern-Worker heeft 0 bekende kwetsbaarheden. De site meldt er 10 (6 matig, 4 hoog), allemaal in bouw- en ontwikkelgereedschap (`wrangler`, `miniflare`, `ws`, `terser`, `picomatch`, en `@opennextjs/*` dat daarop leunt) en in `i18next` (matig, een DoS bij het samenvoegen van onbetrouwbare objecten; de site voegt geen bezoekergegevens samen met vertalingen). Er draait voor bezoekers geen code van `wrangler` of `ws`. Voor de eerste vier bestaat een niet-brekende oplossing (`npm audit fix`); ik heb de lockfile van de site niet aangepast omdat die de live bouw bepaalt. Doe dat apart en controleer met een volledige OpenNext-bouw.

**Wat jij nog moet doen voor een veilige livegang**
1. `npx wrangler secret put TURNSTILE_SECRET` (zonder secret is Bern uit; dat is veilig). Controleer na de deploy dat `NEXT_PUBLIC_TURNSTILE_SITE_KEY` in de sitebouw staat, anders valt elke chat terug op de vaste vragen.
2. **Meld je af bij wrangler** zodra je klaar bent: `npx wrangler logout`. Het OAuth-token in `~/.config/.wrangler/config/default.toml` heeft ruime rechten (Workers, KV, e-mail, Workers AI, **billing**). Voor een API-token met enkel "Workers AI: Read" voor de modeltest is dat niet nodig.
3. Zet in het Cloudflare-dashboard een **Rate limiting-regel** op `ginfinai.be/api/bern/*` (gedaan: regel `bern-api`, Block). Een melding op het aantal Workers AI-neuronen bestaat niet voor het gratis plan; het dagplafond staat in de Worker (`DAILY_MAX_TURNS`, nu 200), zie [`LIVEGANG.md`](LIVEGANG.md).
4. Draai `npm audit fix` voor de bouwgereedschappen in een aparte wijziging.
5. Optioneel: een `Content-Security-Policy` voor de site. Niet gedaan: Next.js en Turnstile hebben inline-scripts en een iframe van `challenges.cloudflare.com` nodig; een foute CSP breekt de chat of het formulier. Als je het wilt, bouw ik het met een proefperiode in `Content-Security-Policy-Report-Only`.

## Meerdere modellen combineren?

Kort: **de gratis limiet verandert er niet door, de kwaliteit kan er beter van worden, maar het is nu nog niet de moeite.**

- **Limieten:** de 10.000 gratis neuronen per dag gelden voor je hele account, ongeacht het model. Twee modellen naast elkaar geven dus geen extra gratis ruimte. De limiet per minuut (300) geldt per model en is voor ons geen knelpunt.
- **Kosten:** een beurt kost met Gemma ±35 neuronen en met gpt-oss of Mistral ±110 tot ±120. Gebruik je het duurdere model alleen op de beurten die het nodig hebben (bijvoorbeeld 5% van de beurten), dan stijgt het gemiddelde van 35 naar ±40 per beurt: bijna gratis.
- **Kwaliteit, waar het zou helpen:** (a) de samenvatting- en akkoordbeurt voor `send_lead` (gpt-oss deed dat het best), en (b) Frans (Mistral het vlotst). Een eenvoudige regel op de server volstaat (bv. "bevat het bericht een e-mailadres of telefoonnummer, of vroeg Bern net om akkoord"), geen tweede model dat het eerste controleert.
- **Wat ik afraad:** een tweede model dat het antwoord van het eerste nakijkt (verdubbelt latentie en kosten, want de systeeminstructie van ±3.200 tokens gaat twee keer mee), of twee modellen laten stemmen. Dat lost de gemeten fouten niet op; die zijn promptproblemen.
- **Wat wel zinvol is, en gebouwd:** een **reservemodel bij storing** (`BERN_FALLBACK_MODEL`, nu Mistral). Faalt het hoofdmodel vóór het eerste woord (fout, model uit de catalogus gehaald) of geeft het niets terug (bv. Gemma met denkmodus aan), dan probeert de Worker één keer het reservemodel, met zijn eigen opties. Dat beschermt tegen uitval, niet tegen het dagbudget (dat is gedeeld): bij zo'n fout valt de chat meteen terug op de vaste vragen. Is er al tekst getoond, dan wisselt Bern niet meer van model maar breekt het gesprek netjes af. Een reservegesprek kost per beurt ongeveer 3× zo veel als bij Gemma. In de Worker-log staat welk model antwoordde (`model`), zodat je ziet hoe vaak het reservemodel nodig was.

**Advies:** één hoofdmodel met een reservemodel voor storingen. Pas als de herstelde test 12 bij Gemma faalt, schakel dan voor die beurten gpt-oss in; dat is nog niet gebouwd.

## Privacy en logging

- Bewaard wordt: een willekeurig gesprek-ID (door de browser per geopende chat gemaakt en nergens opgeslagen), de datum, of er een aanvraag verstuurd is, en de berichten. **Geen IP-adres, geen browser-ID, geen cookies.**
- Voor opslag vervangt `src/redact.ts` e-mailadressen, telefoonnummers, IBAN, rijksregisternummers en de naam uit `send_lead` door `[verwijderd]`. De browser geeft die naam tijdelijk mee aan latere berichten, zodat ook die logs schoon blijven.
- Beperking: een naam die een bezoeker gewoon in een zin noemt, zonder dat er een aanvraag verstuurd wordt, wordt niet herkend. De tekst in de chat en de privacyverklaring zeggen sinds 22 december 2026 niet meer "anoniem" maar "zonder IP-adres en zonder naam of contactgegevens"; de systeeminstructie vraagt Bern om persoonsgegevens niet te herhalen.
- De TTL (30 dagen) wordt bij elke nieuwe beurt vernieuwd: een gesprek verdwijnt dus 30 dagen na het laatste bericht.
- De rate limiter bewaart per IP enkel tijdstippen voor de duur van het venster (10 min of 1 uur); daarna wist een alarm de opslag.
- Turnstile laadt pas bij het eerste bericht naar Bern, niet bij het openen van de pagina. De privacyverklaring noemt dat en Cloudflare als verwerker.
- Logs lezen: `npx wrangler kv key list --binding BERN_LOGS` en `npx wrangler kv key get --binding BERN_LOGS "c:<id>"`.

## Terugvaloptie

Bij elke fout vóór het eerste woord (Worker onbereikbaar, Turnstile geweigerd, dagbudget op, modelfout) toont de chat de drie vaste vragen met de knoppen "Stuur mijn vraag door naar Gerben" en WhatsApp, zonder invoerveld.
Valt het antwoord halverwege weg, dan blijft de tekst staan met de melding dat het niet volledig is. Bij te veel berichten (429) of na 25 beurten verwijst de chat naar het formulier en WhatsApp.
