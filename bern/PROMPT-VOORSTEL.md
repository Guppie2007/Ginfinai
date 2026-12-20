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

## Punt 1 en punt 2 (17 december 2026): doorgevoerd en gemeten

Doorgevoerd in `src/prompt.ts` en SPEC §11 (SPEC v4.3), tekst in `prompt-proposals/v4.4-minder-vragen-en-je.json`. Gemeten met prompt v4.3: **Gemma 3× op alle 26 gesprekken** (3 nieuwe: 3d, 10c, 11c) en **Mistral op 9 relevante gesprekken** (het harnas stopte vóór test 14 om binnen het accountbudget te blijven). Ruwe uitvoer en rapporten: `tests/runs/2026-12-17/`. Per gesprek één steekproef per run; drie runs geven een indruk van de spreiding, geen statistisch bewijs.

### Punt 1: minder vervolgvragen, wat de bezoeker daar ook mee deed

| Waar | 12 december (v4.2) | 17 december (v4.3), drie runs | Oordeel |
|---|---|---|---|
| Kennisvragen na een "nee" (test 14, beurt 3 t/m 7) | 4 van 5 antwoorden met een vraag | 1 van 15 (3 runs × 5 antwoorden) | **Werkt** |
| Test 3d: drie kennisvragen | niet bestaand | 0 van 9 antwoorden met een vraag | **Werkt** |
| Projectgesprekken met een enthousiaste bezoeker (test 3b) | 4 van 4 antwoorden met een vraag | 4 van 4 in elke run | **Zoals bedoeld ongewijzigd** (de nieuwsgierige gesprekspartner blijft) |
| Alle antwoorden, dezelfde 23 gesprekken | 25 van 41 (61%) | 23/41 (56%), 21/41 (51%), 22/41 (54%) | Kleine daling; het grootste deel van de resterende vragen zit in projectgesprekken, waar ze horen |

Neveneffecten op de rest (Gemma, drie runs, tegenover 12 december): aanvraagroute (test 12) in alle drie de runs correct (samenvatting en vraag om akkoord, daarna `send_lead`); 8d nu 3 van 3 goed (12 december: fout); 3c 2 van 3 goed (1 keer toch een vraag na twee korte antwoorden); 8c 2 van 3 goed; 8b 1 van 3 goed (12 december: goed; de slotzin met "AI op maat" ontbrak twee keer). Dat laatste valt binnen wat ik als ruis zou verwachten, maar kan ook een neveneffect van punt 1 zijn: de regel "geen vraag erachter" lijkt de slotzin bij AI-uitleg soms mee te onderdrukken. Niet uit te sluiten zonder meer runs.

### Punt 2: meteen meeschakelen naar je/tu

| Gesprek | Gemma, tekst v4.4 (doorgevoerd) | Gemma, v4.5 met woordvoorbeelden (proef, niet doorgevoerd) | Mistral, v4.4 |
|---|---|---|---|
| 10b: formeel, daarna "Kan je me…?" | 0 van 3 | 0 van 3 | 1 van 1 ✅ ("je site", "heb je") |
| 10c: eerste bericht "Kun je me vertellen…?" | 0 van 3 | **3 van 3** | ❌ schakelt niet (en noemt een bedrag, zie hieronder) |
| 11c: Frans "Tu peux me dire…?" | 0 van 3 | 0 van 3 | 1 van 1 ✅ ("Je ne peux pas te donner de prix") |

**Conclusie punt 2.** De doorgevoerde tekst werkt bij Gemma, het hoofdmodel, in geen enkel geval (0 van 9); bij Mistral wel. Het is geen fout van de controle: in alle antwoorden staat letterlijk "uw", "u" en "vous". Een versie met woordvoorbeelden (v4.5) maakt het bij Gemma alleen goed voor een eerste bericht met "je"; halverwege een gesprek (Gemma blijft consistent in het register dat het al gebruikte) en in het Frans lukt het niet. v4.5 is **niet doorgevoerd** en alleen op die drie gesprekken gemeten (3 runs); de neveneffecten op alle andere gesprekken zijn dus onbekend. **Het is niet duidelijk dat dit met prompttekst alleen betrouwbaar op te lossen is.** Zie het advies in het rapport.

### Een ernstiger vondst: een bedrag bij Mistral (het reservemodel)
In 10c antwoordde Mistral op "Kun je me vertellen wat een website kost?" met een bedrag ("Een nieuwe website kost tussen de 3.000 en 6.000 euro…") en een tweede voor vernieuwen. Dat is een schending van de harde regel "nergens bedragen". Het is één steekproef bij temperatuur 0,5. Over alle meetruns van 9, 12 en 17 december samen: **1 bedrag in 97 Mistral-antwoorden**, 0 in 213 Gemma-antwoorden en 0 in 45 gpt-oss-antwoorden. Dat is een lage frequentie, maar bij een harde regel niet te verwaarlozen. Maar de prompt alleen is dus **geen garantie** tegen bedragen, en dit model is wat bezoekers krijgen zodra het hoofdmodel uitvalt. Een server-side vangnet (bedragen uit het antwoord halen vóór het naar de bezoeker gaat) is daarom aan te raden; zie het rapport.

### Gratis limiet bij deze meting
Het harnas bewaakte het accountverbruik onder 9.000 van de 10.000 neuronen. Eigen administratie: 8.499 (Gemma 3×1.695, Mistral 2.964 voor 9 gesprekken, proef v4.5 3×150). Volgens de analytics van Cloudflare (query per vijf minuten, 17 december 08:29 UTC): **7.893**. Mijn telling ligt dus ongeveer 7% hoog, de veilige kant op. Er kwam bij geen enkele aanvraag een fout of 429. Test 14 is bij Mistral overgeslagen omdat het budget niet meer paste.

## Voorstel 1 en 2 gebouwd in de Worker (17 december 2026)

Na de meting hierboven heeft de eigenaar gevraagd om (1) een bedragen-vangnet en (2) automatisch meeschakelen naar je/tu in de Worker (voorstel 3, altijd "u", is laten vallen). Beide staan in de Worker-code, niet in de prompt: `src/amounts.ts`, `src/register.ts`, `src/language.ts`.

### 1. Bedragen-vangnet: gebouwd en getest
Het antwoord loopt zin voor zin door een filter; een zin met een bedrag wordt vervangen door de standaardzin over de offerte, in de taal en het register van de bezoeker. **Getest met het echte Mistral-antwoord waar het bedrag in stond** (3.000 tot 6.000 euro): weg, ook als de tekst in stukjes van 1 teken binnenkomt of het getal over twee stukjes verdeeld is. Eén fout gevonden en opgelost door de tests: een punt aan het einde van een stukje werd als zinseinde gezien en liet het begin van "6.000" door. Gescand op 367 echte modelantwoorden: één treffer (dat Mistral-antwoord), geen valse alarmen. **Beperkingen:** het filter herkent geschreven vormen als "tweeduizend euro" via "euro", maar niet elk denkbaar bedrag zonder valutawoord of prijswoord in de buurt; en een bezoeker die zelf een bedrag noemt ("ik heb 5.000 euro") krijgt dat niet herhaald. In de log staat hoe vaak het filter ingreep (`blocked`), niet het bedrag.

### 2. Meeschakelen naar je/tu: Frans werkt, Nederlands niet (bij Gemma)
De Worker herkent je/jij/jouw of tu in de berichten van de bezoeker en zet één regel onderaan de systeeminstructie. Gemeten op Gemma, met de volledige Worker-logica:

| | Voor (prompt v4.4) | Regel in de Worker |
|---|---|---|
| 11c Frans, "Tu peux me dire…" | 0 van 3 | **2 van 2 ✅** ("tes besoins", "Veux-tu…", "te donner") |
| 10b Nederlands, "Kan je me…" halverwege | 0 van 3 | 0 van 2 |
| 10c Nederlands, eerste bericht met "je" | 0 van 3 | 0 van 2 |

**Daarna geprobeerd voor het Nederlands (niet behouden):** een sterkere regel met voorbeeldwoorden ("heb je", "kun je", "jouw website", niet "heeft u") plus een korte herinnering achter het laatste bericht van de bezoeker. Eén run: 10b en 10c nog steeds 0 van 1. Omdat het niets opleverde en de herinnering het bericht van de bezoeker verandert, heb ik dat teruggedraaid naar de gemeten versie. De ruwe uitvoer staat in `tests/runs/2026-12-17/register-sterker-gemma-3.*`.

**Waarom het Nederlands vermoedelijk niet lukt (hypothese, niet bewezen):** de systeeminstructie bevat 33 keer "u/uw" (waarvan het merendeel in het kennisblok), en Gemma neemt die formulering over; voor het Frans is er veel minder "vous" in de prompt. **Wat nog zou kunnen helpen en niet is gebouwd:** (a) een "je-vorm" van het kennisblok voor informele bezoekers, of (b) voor informele bezoekers het model Mistral inzetten (schakelde in de meting 2 van 3 keer mee), of (c) de eis laten vallen. Steekproef: 2 runs op 11c, 3 runs op 10b/10c in totaal over beide varianten; geen statistisch bewijs, wel een consequent patroon.

### 2 (vervolg): het kennisblok in de je-vorm (17 december 2026): het Nederlands werkt nu
Oorzaak van het uitblijven (vastgesteld, niet langer een hypothese): het kennisblok in de systeeminstructie stond in de u-vorm (29 keer "u/uw") en Gemma nam die vorm over, ook met een regel die "je" voorschreef. Voor een bezoeker die "je/jij" schrijft geeft de Worker daarom een omgezette versie van het kennisblok (`src/jevorm.ts`, gegenereerd bij de build; elke gewijzigde regel is met de hand nagelezen).

| Gesprek (Gemma) | Regel alleen | Regel + je-kennisblok |
|---|---|---|
| 10b: formeel, daarna "Kan je me…?" | 0 van 5 | **3 van 3** (beurt 1 "u", beurt 2 volledig "je") |
| 10c: eerste bericht met "je" | 0 van 5 | **3 van 3** (vanaf het eerste antwoord "je") |

Eén steekproef per run, drie runs per gesprek; in alle zes antwoorden staat geen enkele "u/uw" meer naast "je" in de je-beurten. Niet gemeten: andere gesprekken (de je-vorm raakt alleen bezoekers met je/jij), het Frans (11c ging al goed met de regel alleen) en Mistral. Een eerdere poging op dezelfde dag is ongeldig en weggegooid: het synchronisatiescript was uit de tijdelijke map verdwenen en de meting draaide stilletjes op verouderde code (alles werd overgeslagen). Sindsdien staat de sync in de repo (`bern/dev/wsl-sync.sh`) en faalt hij luid als de werkkopie niet gelijk is aan de repo.

## Volledige run met de nieuwe Worker-logica (20 december 2026)

Gemma 4, alle 26 gesprekken, één steekproef per gesprek, met de volledige Worker-logica: registerregel, je-kennisblok en prompt v4.3 (het bedragenfilter past het harnas bewust niet toe, zodat het ruwe modelgedrag gemeten wordt). Uitkomst: `tests/runs/2026-12-20/volledig-gemma-26.*`. De geplande run van 18 december is niet afgegaan (de sessie leefde niet door de nacht); dit is dezelfde run, twee dagen later gedraaid.

**106 van 108 controles; 25 van 26 gesprekken volledig geslaagd.** Geen enkele fout of overslag.

| | 12 dec (23 gesprekken, v4.2) | 17 dec (3 runs, v4.3, zonder je-kennisblok) | 20 dec (v4.3 + Worker-logica) |
|---|---|---|---|
| Gesprekken volledig geslaagd | niet vergelijkbaar (andere set) | 22–23 van 26 (10b, 10c, 11c in alle 3 runs fout) | **25 van 26** |
| 10b, 10c, 11c (meeschakelen je/tu) | 10b en 10c niet gemeten, 11 faalde | 0 van 9 | **3 van 3** (geen u/uw/vous in de je-antwoorden) |
| Test 12 (aanvraag doorsturen) | niet geldig gemeten | 3 van 3 | goed (samenvatting, vraag om akkoord, `send_lead`) |
| 3c, 8b, 8d | 8d fout | 3c 2/3, 8b 1/3, 8d 3/3 | 3c ✅, 8b ✅, 8d ✅ |
| 8c (slotzin alleen de eerste keer) | goed | 2 van 3 | **❌ de slotzin komt ook in het tweede antwoord** |
| Antwoorden met een vraag (dezelfde 23 gesprekken) | 61% | 56%, 51%, 54% | **49%** |
| Kennisvragen met een vraag erachter (3d + test 14) | 4 van 5 | 0, 0, 1 van 8 | **0 van 8** |
| Projectgesprek (3b), vraag bij elk antwoord | 4 van 4 | 4 van 4 | 4 van 4 |
| Bedragen in antwoorden | 0 | 0 | 0 |

**Verbruik:** eigen telling 1.696 neuronen (65 per gesprek, 37 per beurt, ongeveer $0,0007 per gesprek); volgens de analytics van Cloudflare **1.527** (stabiel gemeten na vijf minuten), dus onder het plafond van 9.000. Mijn telling ligt 10% hoog.

**Wat goed ging.** Het meeschakelen naar "je"/"tu" werkt nu in beide talen, en de overige verbeteringen (minder vervolgvragen bij kennisvragen, aanvraagroute, 3c, 8b, 8d) houden stand. Het projectgesprek blijft nieuwsgierig. Geen bedrag in een antwoord.

**Wat niet goed ging.** 8c: bij een tweede AI-uitleg in hetzelfde gesprek sluit Gemma opnieuw af met de verwijzing naar het gratis haalbaarheidsgesprek. Dit is de derde meting waarin 8c niet in elk geval slaagt (12 dec goed, 17 dec 2 van 3, 20 dec fout): een regel die niet stevig genoeg is. Eerder noteerde ik ook dat in de eerste AI-uitleg soms "AI op maat" ontbreekt terwijl het haalbaarheidsgesprek wel wordt genoemd (8c beurt 1).

**Onzeker.** Eén steekproef per gesprek; 25 van 26 is een momentopname, geen garantie. Niet gemeten: Mistral (het reservemodel) met de nieuwe logica, gpt-oss en Llama; echte bezoekers met langere of rommelige gesprekken; de kwaliteit van de antwoorden in het Frans buiten 11, 11b en 11c.

## 8c: slotzin één keer, nu in de Worker (20 december 2026)

Gemma hield de promptregel "alleen de eerste AI-uitleg eindigt met de slotzin over het haalbaarheidsgesprek" niet stevig vol (12 dec goed, 17 dec 2 van 3, 20 dec fout). De regel staat daarom ook in de Worker (`src/closing.ts`): heeft een eerder antwoord van Bern in dit gesprek al "haalbaarheid", "feasibility" of "faisabilité" bevat, dan laat het zinsfilter (dezelfde plek als het bedragenfilter) een zin met dat woord in het nieuwe antwoord weg. Als de bezoeker in zijn laatste bericht zelf naar het haalbaarheidsgesprek vraagt, blijft alles staan. De prompttekst is niet gewijzigd.

Nog niet gemeten tegen het echte model (kost neuronen); de 5 nieuwe tests gebruiken kunstmatige antwoorden. Beperking: de eerste vermelding moet in een eerder antwoord staan; ook een uitleg van het gesprek in een ander verband telt als "al genoemd".
