# Livegang van Bern (20 december 2026)

Wat er is gedaan, wat is gecontroleerd en wat niet. Geen geheimen in dit bestand: het Turnstile-geheim staat alleen als Worker-secret, het inlogtoken van wrangler staat alleen op de computer van de eigenaar.

## Wat er live staat

| Onderdeel | Stand |
| --- | --- |
| Worker `bern` | Gedeployed op `ginfinai.be/api/bern/*`, versie `01e3f6a1-9f3b-47d7-937a-7989f84a7a81` (met `DAILY_MAX_TURNS = 200`). Eerdere versies: `8df688fc…` (eerste deploy), `9ecfc7b0…` (voorbeeldbouw toegelaten). |
| Model | Gemma 4 (`@cf/google/gemma-4-26b-a4b-it`), reserve Mistral Small 3.1 |
| Site | `main`, samengevoegd via pull request #3 (commit `b595f91`). Productiebouw van `main` met de bouwvariabelen `NEXT_PUBLIC_BERN_URL` (`https://ginfinai.be/api/bern`) en `NEXT_PUBLIC_TURNSTILE_SITE_KEY`. Deploy-commando voor productie: `npx opennextjs-cloudflare deploy` (zie "Valkuilen"). |
| Turnstile | Widget "Bern" (invisible); het geheim staat als Worker-secret `TURNSTILE_SECRET`. |
| Mail | Afzender `bern@ginfinai.be` (geen mailbox nodig; Cloudflare Email Sending, DKIM en SPF op `cf-bounce.ginfinai.be`), naar de adressen in `CONTACT_TO`. |
| Rate limiting (WAF) | Regel `bern-api`: pad begint met `/api/bern/`, actie Block, actief (gratis plan, één regel). |
| Dagplafond | 200 beurten per 24 uur voor de hele Worker (`DAILY_MAX_TURNS`), ≈ 7.400 neuronen, onder de 10.000 gratis per dag. Was 500, dat is ≈ 18.500 neuronen en dus boven het gratis budget. |
| Branches | `hosting-cloudflare` en `bern-ai` bestaan nog (opruimen is aan de eigenaar). Pull requests #1 en #2 zijn gesloten of samengevoegd. |

## Wat is gecontroleerd

- **Worker:** zonder Turnstile-token `403 turnstile`; vreemde `Origin` `403 origin`; GET `405`; de route krijgt voorrang boven de site (de site geeft nog `200`).
- **Live site:** de JavaScript bevat `api/bern` en de Turnstile-sitekey; `/`, `/en`, `/fr` en `/privacy` geven `200`.
- **Echte chat in een browser (eigenaar, 20 december):** een volledig Nederlands gesprek met aanvraag (20 beurten) en een tweede aanvraag (12 beurten). `lead=true`; **de mails kwamen aan** op de adressen. Geen bedragen, geen gefilterde zinnen (`blocked=0`), model Gemma 4.
- **Frans:** een kort gesprek (6 beurten): correct Frans, consequent "vous", geen bedragen.
- **Anonieme logs:** namen en contactgegevens zijn vervangen door "[verwijderd]", ook de naam van de eigenaar als die als bezoeker wordt ingevuld.

## Wat niet is gecontroleerd

- Het Franse afronden van een aanvraag en het tutoyeren in het Frans op de live site (alleen in testscripts gemeten).
- Een telefoon (de logs tonen het apparaat niet).
- Echte bezoekers met rommelig of kwaadwillend gedrag; één steekproef per gesprek in de metingen.
- Het reservemodel (Mistral) met de huidige Worker-logica, en de slotzinregel (8c) tegen een echt falen van Gemma: alleen met kunstmatige antwoorden getest. In de twee runs van 20 december hoefde ze niet in te grijpen.
- De instelling van de WAF-regel zelf (aantal aanvragen en periode): alleen de naam, actie, status en het pad zijn gezien.
- Fouten in de Worker-logs (alleen de gespreklogs in KV zijn gelezen).

## Waarnemingen uit de logs

- Gemma schakelde bij "Ben jij dan een AI-agent?" nog niet meteen naar "je" (beurt 3), vanaf beurt 4 wel. De Worker herkende "jij" wel; dit is de ruis die de metingen al lieten zien.
- Een naam en e-mail in één bericht, zonder apart "ja", telt voor Bern als bevestiging na de samenvatting. Een strengere variant is een promptwijziging en is niet doorgevoerd.

## Valkuilen die tijdens de livegang opdoken

1. **`wrangler secret put` in de verkeerde Worker:** in de map `bern/` pakte wrangler toch de naam `ginfinai` (de site). Gebruik altijd `--config wrangler.toml --name bern`. Controleer in de eerste regel dat er "bern" staat.
2. **Het eerste secret maakt de Worker aan:** `bern` bestond nog niet; wrangler vroeg of hij hem mocht aanmaken.
3. **Bouwvariabelen:** `NEXT_PUBLIC_*` moeten bij de **build**-variabelen staan (niet bij runtime) en werken pas bij een nieuwe bouw.
4. **Deploy-commando:** een bouw met `npx opennextjs-cloudflare upload` uploadt alleen een nieuwe versie zonder die live te zetten. Voor de productiebranch moet het deploy-commando `npx opennextjs-cloudflare deploy` zijn; anders blijft de live site op de oude versie staan.
5. **Een alert op Workers AI-neuronen bestaat niet** voor het gratis plan. `ai_gateway_policy_alert` hoort bij AI Gateway, dat Bern niet gebruikt. De echte bescherming zijn de limieten in de Worker en de WAF-regel. Op het gratis plan stopt Workers AI als het dagbudget op is; de chat valt dan terug op de vaste vragen.
6. **Eén WAF-regel op het gratis plan**; de periode en duur zijn daar beperkt.
7. **`gh` op Windows:** het commando `gh` kan naar een Python-pakket wijzen. De GitHub CLI staat op `C:\Program Files\GitHub CLI\gh.exe`.

## Nog te doen door de eigenaar

- `npx wrangler logout` in WSL (het inlogtoken staat anders op die computer).
- Optioneel: `bern-ai` en `hosting-cloudflare` opruimen als alles goed draait.
- Na ongeveer een week de anonieme logs terugkijken (KV `BERN_LOGS`, 30 dagen bewaard).
- `npm audit fix` voor de bouwgereedschappen in een aparte wijziging (zie "Veiligheid" in README.md).
- (Gedaan op 22 december 2026) De privacytekst zegt niet meer "anoniem" maar "zonder IP-adres en zonder naam of contactgegevens", met de toevoeging dat de rest van wat een bezoeker typt wel bewaard blijft.
