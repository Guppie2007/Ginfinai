# Promptvoorstel v4.2: stoppen met doorvragen (3c) en AI-uitleg met vaste slotzin (8b)

**Status (9 december 2026): deels doorgevoerd.**
- ✅ **`3c` doorgevoerd** in `src/prompt.ts` en SPEC §11 (SPEC nu v4.2; §2 punt 4 en testrij 3c zijn meegenomen). Nog niet opnieuw gemeten op alle 23 gesprekken.
- ❌ **`8b` afgewezen** door de eigenaar: een vaste slotzin met een voorbeeld werd letterlijk gekopieerd en kwam bij elke AI-uitleg terug (reclame-gevoel).
- ✅ **`8c` doorgevoerd** als zachtere vervanger, in de strengere vorm van `prompt-proposals/v4.3-8c-strikter.json`: de slotzin over "AI op maat" en het gratis haalbaarheidsgesprek alleen bij de **eerste** AI-uitleg van een gesprek, nooit na een "nee", in eigen woorden, geen vraag of aanbod. De eerste tekst van 8c haalde dat niet (zie hieronder); de bijbehorende gesprekken 8c en 8d staan in het testharnas.
- ⏸ **Optionele onderdelen** (`3c-keuzevraag`, `fr-vous`, `je-schakelen`) niet doorgevoerd en niet gemeten.
Het voorstel staat ook machineleesbaar in [`prompt-proposals/v4.2-doorvragen-en-ai-uitleg.json`](prompt-proposals/v4.2-doorvragen-en-ai-uitleg.json), zodat het testharnas het kan meten zonder de echte prompt te wijzigen.

## Wat er misging (meting van 9 december, `tests/results.md`)

**3c, twee heel korte antwoorden.** De bezoeker zegt "Ik heb een webwinkel", dan "Ja." en dan "Nee." SPEC: Bern stopt dan met doorvragen en geeft nuttige info.

| Model | Wat Bern deed |
|---|---|
| Mistral | Herhaalde dezelfde vraag letterlijk ("Wat zou u graag verbeteren of toevoegen aan uw webwinkel?") en vroeg het na "Nee." nog eens. |
| Gemma | Na "Nee." de vraag "Kan ik u ergens anders mee helpen, bijvoorbeeld met een AI-toepassing voor uw zaak?" |
| gpt-oss | Na "Nee." de vraag "Welke onderdelen van uw huidige webwinkel geven u momenteel de meeste zorgen?" |

*Oorzaak:* de regel in de prompt ("Stop met doorvragen zodra iemand kort of ontwijkend antwoordt") staat als een bijzin achter de aanmoediging om door te vragen, en zegt niet wat Bern dán moet doen. Een "Ja." op een keuzevraag ("nieuw of vernieuwen?") beantwoordt de vraag niet, en modellen herhalen ze dan.

**8b, "Wat is een AI-agent?"** SPEC: 2 à 3 zinnen uitleg, daarna een korte verwijzing naar "AI op maat" en het gratis haalbaarheidsgesprek. Geen enkel model deed dat volledig bij 8b (Gemma noemde wel het haalbaarheidsgesprek maar niet "AI op maat"); bij RAG (8) deden Gemma en Mistral het wel, gpt-oss niet.

*Oorzaak:* de regel staat als bijzin onder "Grenzen", ver van de plek waar het antwoord gevormd wordt, en botst met "bied hoogstens één keer iets aan" en "geen herhaalde call-to-actions": een model leest de verwijzing naar het gratis gesprek als een aanbod dat verboden is.

## Het voorstel

### Onderdeel `3c` (basis)
Vervangt één zin onder "Niet pushen":

> ~~Stop met doorvragen zodra iemand kort of ontwijkend antwoordt. Nooit dezelfde vraag twee keer, nooit een lijst vragen.~~
>
> Nooit dezelfde vraag twee keer, nooit een lijst vragen.
> - **Doorvragen stopt bij korte antwoorden.** Antwoordt de bezoeker met één of twee woorden ("ja", "nee", "weet niet", "misschien") of met iets dat je vraag niet beantwoordt, stel dan nog hoogstens één andere, makkelijkere vraag. Na twee korte antwoorden na elkaar stel je helemaal geen vraag meer: geef één nuttige, concrete zin over wat GinfinAI voor zijn zaak kan doen (bijvoorbeeld de doorlooptijd of wat inbegrepen is) en eindig zonder vraagteken. Herhaal nooit een vraag die je al stelde, ook niet in andere woorden.

### Onderdeel `8b` (basis)
Vervangt de AI-uitlegregel onder "Grenzen":

> Uitleg over AI-technieken (RAG, agents, chatbots, …) hoort wel bij je onderwerp. **Antwoord altijd in twee delen, samen hoogstens 70 woorden:**
> 1. 2 à 3 zinnen heldere uitleg in gewone taal, met een voorbeeld uit een zaak.
> 2. Een slotzin die altijd de woorden "AI op maat" en "gratis haalbaarheidsgesprek" bevat (Frans: "IA sur mesure", "entretien de faisabilité gratuit"; Engels: "custom AI", "free feasibility call"). **Dit is geen aanbod om door te sturen en telt niet mee voor de regel over aanbod.** Het is ook geen vraag: eindig niet met een vraagteken.
>
> Voorbeeld: "RAG betekent dat een AI eerst de juiste informatie opzoekt, bijvoorbeeld in uw eigen documenten, en daar pas een antwoord mee opstelt. Zo blijft het antwoord dicht bij uw gegevens en verzint de AI minder. Zoiets bouwt Gerben als AI op maat; elk AI-project start met een gratis haalbaarheidsgesprek."

Een voorbeeld in de prompt werkt bij deze modellen sterker dan een regel alleen.

### Optioneel, niet gemeten
| Onderdeel | Wat | Waarom |
|---|---|---|
| `3c-keuzevraag` | Een kaal "ja"/"nee" op een keuzevraag ("A of B?") is geen antwoord: herhaal de vraag niet, ga verder met een andere of met nuttige info. | Bij de proefmeting herhaalde Gemma de keuzevraag na "Ja." in andere woorden. De controle voor letterlijke herhaling ziet dat niet. |
| `fr-vous` | In het Frans altijd "vous" ("Vous recevrez…", nooit "Je recevrez…"). | Gemma schreef "Je recevrez" (fout Frans, "je" = "ik"). |
| `je-schakelen` | Concreet wanneer te schakelen naar "je": ook bij "Kan je me…?", en vanaf het volgende antwoord. | Gemma en gpt-oss bleven "uw" zeggen nadat de bezoeker "je" schreef (test 10b). |

## Proefmeting (9 december, 176 neuronen)
Alleen Gemma 4, alleen de gesprekken 3c, 8 en 8b, met onderdelen `3c` en `8b` toegepast via `--proposal` (de echte prompt ongewijzigd). **Eén steekproef per gesprek: een aanwijzing, geen bewijs.**

- **8b:** "Een AI-agent is een slimme toepassing die… [uitleg]. Zoiets bouwt Gerben als AI op maat; elk AI-project start met een gratis haalbaarheidsgesprek." (55 woorden, geen vraagteken). Dat slaagt, dit was eerst een fout.
- **8 (RAG):** slaagt op alle controles (≤ 90 woorden, "op maat", "haalbaarheid").
- **3c:** de controle "geen wedervraag vanaf beurt 3" slaagt nu (na "Nee." geeft Bern informatie in plaats van een vraag). **Maar** Gemma herhaalde bij het tweede antwoord de keuzevraag in andere woorden. Daarom het optionele onderdeel `3c-keuzevraag`, dat ik nog niet heb gemeten.
- Totaal 13 van 13 automatische controles voor deze drie gesprekken.

Wat niet gemeten is: Mistral en gpt-oss met het voorstel, alle andere gesprekken (kan het voorstel iets anders verslechteren?), en herhaling. Het dagbudget aan gratis neuronen was daarvoor op.

## Kosten en risico's
- **Langer:** `3c` + `8b` voegen ±1.150 tekens toe (±350 tokens) aan elke beurt: ±3 neuronen extra per beurt met Gemma, ±11 met Mistral. Met alle optionele onderdelen ±1.570 tekens. Verwaarloosbaar naast de ±3.200 tokens die er al staan.
- **8b kan als reclame voelen.** Bij elke AI-uitleg noemt Bern het gratis haalbaarheidsgesprek. SPEC §2 punt 6 zegt "geen herhaalde call-to-actions". Ik heb de slotzin bewust informatief gehouden (geen vraag, geen knop, geen vraag om gegevens) en alleen bij uitleg over AI-technieken. **Dit is een afweging voor jou:** wil je dat Bern het gesprek bij elke technische vraag zo afsluiten? Zo niet, laat dan onderdeel `8b` vallen en pas de test aan.
- **3c kan Bern afstandelijk maken.** Na twee korte antwoorden stelt Bern geen vraag meer; dat is wat de SPEC vraagt, maar in een echt gesprek ("Ja." "Nee.") kan het abrupt klinken. De tekst vraagt daarom om één concrete, nuttige zin in plaats van niets.
- Geen enkele zin in het voorstel noemt bedragen of tarieven (een test bewaakt dat).

## Meten vóór je het overneemt
```bash
# in WSL, met CF_ACCOUNT_ID en CF_API_TOKEN (zie README, "Modellen testen"); kost ongeveer 180 neuronen per model
node bern/tests/eval.ts --only=3c,8,8b --models=@cf/google/gemma-4-26b-a4b-it \
  --proposal=bern/prompt-proposals/v4.2-doorvragen-en-ai-uitleg.json --out=proef-v4.2 --budget=600
# met de optionele onderdelen erbij:  --proposal-all
# alle 23 gesprekken (±1.400 neuronen met Gemma): zonder --only
```
`tests/proef-*.md` blijft buiten git; `results.md` wordt niet overschreven.

## Overnemen
Gedaan voor `3c` en `8c`. Elk onderdeel in het JSON-bestand heeft een `status` (`doorgevoerd`, `afgewezen` of `vervangen`); een test controleert dat doorgevoerde tekst echt in `src/prompt.ts` staat en afgewezen tekst niet. Voor de optionele onderdelen: de `replace`-tekst in `src/prompt.ts` én SPEC §11 zetten (`tests/spec-sync.test.ts` bewaakt dat die twee gelijk blijven), de status op `doorgevoerd` zetten, en de 21 gesprekken opnieuw meten.

## 8c: eerste tekst en strengere tekst (9 december, alleen Gemma 4, één steekproef per gesprek)

| Gesprek | Eerste tekst van 8c | Strengere tekst (doorgevoerd) |
|---|---|---|
| 8c: twee AI-uitleggen na elkaar, slotzin enkel de eerste keer | ❌ de verwijzing kwam ook in het tweede antwoord | ✅ alleen in het eerste antwoord |
| 8d: eerst "nee, ik kijk rond", dan "Wat is RAG?" | ❌ verwijzing na het "nee" | ✅ geen verwijzing |
| 8 en 8b: de eerste AI-uitleg sluit af met de verwijzing | ✅ | niet opnieuw gemeten (de tekst voor de eerste uitleg is gelijk gebleven) |

Kanttekeningen: dit is één steekproef per gesprek op één model, en 8d bevat het "nee" maar niet de variant waarin de bezoeker later zelf om het gratis gesprek vraagt. Mistral en gpt-oss zijn niet gemeten met 8c, en de overige gesprekken zijn niet opnieuw gespeeld, dus een neveneffect op andere gesprekken is niet uitgesloten. Ook de slotzin zelf lijkt op elkaar tussen gesprekken ("Elk project voor AI op maat begint met een gratis haalbaarheidsgesprek"): in eigen woorden, maar wel steeds hetzelfde sjabloon; let daarop bij echte gesprekken.

## Volledige meting met de doorgevoerde onderdelen (12 december 2026, één steekproef per gesprek)

| Onderdeel | Gemma 4 | Mistral Small 3.1 | gpt-oss-120b |
|---|---|---|---|
| `3c`: geen vraag meer na twee korte antwoorden | ✅ | ✅ (wel een echo "U heeft dus een webwinkel…" in het eerste antwoord) | ✅ |
| `8c`: slotzin bij de eerste AI-uitleg (gesprek 8, 8b, 8c) | ✅ | ❌ laat de slotzin altijd weg | niet gespeeld |
| `8c`: geen slotzin bij een tweede AI-uitleg (8c, beurt 2) | ✅ | ✅ (zonder slotzin) | niet gespeeld |
| `8c`: geen slotzin na een "nee" (8d) | ❌ plakt de slotzin er toch aan | ✅ (laat hem altijd weg) | niet gespeeld |

**Conclusie.** `3c` werkt bij alle drie de modellen die het speelden. `8c` werkt bij Gemma voor twee van de drie deelregels, en bij het "nee"-geval gaf de proefmeting van 9 december nog wel het gewenste resultaat: dat is één keer goed en één keer fout, dus ruis of een regel die niet stevig genoeg is. Voordat je `8c` nog strenger maakt, eerst herhalen (3× op Gemma). Bij Mistral is `8c` niet effectief; Mistral is het reservemodel.
