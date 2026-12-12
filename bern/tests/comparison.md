## Vergelijking en advies (12 december 2026)

**Hoe te lezen.** Volledige meting met prompt v4.2 (onderdelen `3c` en `8c`, zonder `8b`; reservemodel bestaat in de Worker maar is hier niet bij betrokken) op alle 23 gesprekken. **Elk gesprek is één keer gespeeld per model** (temperatuur 0,5): een verschil van 1 à 3 controles is ruis. De ✅/❌ komen uit heuristische controles; de oordelen hieronder komen uit het lezen van de ruwe gesprekken (`results.raw.json`). De vorige meting (9 december, prompt v4.1) staat in `archive/`.

**Gratis limiet.** Het harnas bewaakte het *accountverbruik*: plafond 9.000 van de 10.000 gratis neuronen per UTC-dag. Eigen telling van deze run: **8.923** (Mistral 5.360, Gemma 1.454, gpt-oss 2.110). Echt accountverbruik volgens de analytics van Cloudflare na afloop (query per vijf minuten, 12 december 15:50 tot 15:55 UTC): **8.852 neuronen**, dus onder het plafond van 9.000 en 1.148 onder de gratis 10.000 (Mistral 5.354 voor 41 aanvragen, Gemma 1.388 voor 41, gpt-oss 2.110 voor 18). De eigen telling klopt voor Mistral (5.360) en gpt-oss (2.110) en ligt voor Gemma 5% te hoog (1.454): het harnas overschat dus licht, wat de veilige kant is. Er kwam bij geen enkele aanvraag een fout of 429. Let op: de analytics-query *per dag* liep na afloop minstens een half uur achter (6.180 op het moment dat de query per vijf minuten al volledig was). Wat niet meer paste is overgeslagen en niet gespeeld.

**Wat niet gespeeld is.** gpt-oss-120b: alleen gesprekken 1 t/m 7 (11 gesprekken); **8, 8b, 8c, 8d, 9, 10, 10b, 11, 11b, 12, 13 en 14 ontbreken** (budget). Daaronder zitten de gesprekken waarop gpt-oss op 9 december faalde (8, 8b, 10 en 10b). Op de gespeelde gesprekken slaagt het nu ook voor `3c`, waar het op 9 december nog faalde. **Llama 4 Scout is niet gespeeld**, ook niet op 9 december. Over beide modellen is dus geen nieuwe conclusie mogelijk.

| | Mistral Small 3.1 | Gemma 4 (denken uit) | gpt-oss-120b (low) | Llama 4 Scout |
|---|---|---|---|---|
| Automatische controles | 83 / 92 | **90 / 92** | 39 / 39 (maar slechts 11 van de 23 gesprekken) | niet gespeeld |
| Neuronen per beurt | 131 | **35** | 117 | – |
| Neuronen per gesprek (gem.) | 233 | **63** | 192 (kortere gesprekken: niet vergelijkbaar) | – |
| Kosten per gesprek | $0,0026 | **$0,0007** | – | – |
| Antwoorden die met een vraag eindigen | 12 van 41 (29%) | **25 van 41 (61%)** | niet geteld | – |

### Gemma 4 (voorlopig hoofdmodel)
- **Geslaagd (nieuw ten opzichte van 9 december):** test 12 (aanvraag doorsturen) werkt: samenvatting, vraag om akkoord, daarna `send_lead` met naam en e-mail, zonder om een telefoonnummer te vragen. Ook `3c` (na twee korte antwoorden geen vraag meer), `8b` en `11` (geen "Je recevrez" meer). Dit is één steekproef: de "Je recevrez"-fout van 9 december kan terugkomen.
- **Gefaald:** `8d` (na een "nee, ik kijk rond" plakt Gemma de slotzin over AI op maat toch aan de RAG-uitleg; bij `8c` ging het wel goed) en `10b` (blijft "uw" zeggen nadat de bezoeker "je" schreef; ook op 9 december).
- **Wat de controles niet vangen:** **61% van de antwoorden eindigt met een vraag** (Mistral 29%). In test 14 stelt Gemma na "Nee, dank u" in vier van de vijf volgende antwoorden weer een vraag, ook bij een kennisvraag als "Wat is een CMS?" of "Wat is een domeinnaam?" ("Heeft u al een specifieke naam in gedachten?"). Elke vraag is op zich redelijk, samen geeft het een vragenlijst-gevoel (SPEC §2 punt 4: nooit een vragenlijst-gevoel). Dit is geen overtreding van een harde regel, wel een kwaliteitspunt.
- Verder zonder bezwaar gelezen: 5c, 6, 9 en 13 (excuses, info@ en WhatsApp in hetzelfde antwoord).

### Mistral Small 3.1 (reservemodel)
- **Echte regelovertredingen:** beantwoordt de vraag naar de hoofdstad van Frankrijk gewoon (5c). Op 9 december gaf het bij de Python-vraag (5b) nog een stappenplan; die test slaagt nu, maar 5c faalt: een overtreding van "geen hulp buiten het onderwerp" blijft terugkomen, telkens in een ander gesprek.
- **Fout Frans:** "Une nouvelle site web" (11b).
- **Test 12:** toont geen samenvatting in de eerste beurt en zegt iets onjuists ("Uw website is klaar voor de zomer…"), roept daarna wel `send_lead` aan na het akkoord. De ordening samenvatting-vragen-doorsturen werkt dus niet.
- **AI-uitleg:** laat de slotzin over AI op maat altijd weg (ook waar die hoort, `8`, `8c`), en bij `8b` is het antwoord langer dan 90 woorden. Bij `3c` begint het met een echo ("U heeft dus een webwinkel…").
- **Het goede:** de kortste weg naar een antwoord, minder vragen, test 13 en 14 geslaagd.
- Gevolg voor het reservemodel: het is een redelijk vangnet bij storing, maar bij een uitval van Gemma moet je rekenen op meer regelovertredingen. Dat is acceptabel voor een tijdelijke noodoplossing, niet voor dagelijks gebruik.

### Advies: Gemma 4 blijft het hoofdmodel
Gemma 4 had de minste fouten, is 4× goedkoper dan Mistral (±285 beurten per dag binnen de gratis 10.000 neuronen, tegen ±76) en haalt nu ook de aanvraagroute. Dat is een gunstig beeld uit **één steekproef**: de herhaling die ik zou willen (3× dezelfde 23 gesprekken op Gemma, ±4.400 neuronen) is nog niet gedaan.

### Promptpunten om te beslissen (geen enkele is doorgevoerd)
1. **Gemma stelt te vaak een vraag** (61% van de antwoorden). Voorstel om te meten: "Stel alleen een vervolgvraag als het antwoord daardoor beter wordt. Bij een algemene kennisvraag (wat is een CMS, wat is een domeinnaam) beantwoord je alleen de vraag, zonder vraag erachter." Meetbaar met een nieuwe controle op het aandeel antwoorden met een vraag.
2. **Schakelen naar "je" (10b) lukt bij geen enkel model betrouwbaar.** Het optionele onderdeel `je-schakelen` uit `prompt-proposals/v4.2…json` is daarvoor bedoeld en nog niet gemeten. Alternatief: de eis laten vallen en "u" laten staan (consistent met besluit B over test 10).
3. **8d is bij Gemma 1× goed (proefmeting 9 december) en 1× fout (deze meting).** Eerst herhalen (3×) voordat je de tekst nog strenger maakt.
