## Vergelijking en advies (9 december 2026)

> **Let op, bijgewerkt na de meting:** de meting hieronder draaide met prompt v4.1. Daarna zijn `3c` (stoppen met doorvragen) en `8c` (AI-uitleg met een eenmalige slotzin) doorgevoerd, is `8b` afgewezen en is er een reservemodel (Mistral) bijgekomen. De cijfers voor 3c, 8, 8b en de modelkeuze zijn dus niet opnieuw gemeten; 8c en 8d zijn alleen op Gemma gemeten.

**Hoe te lezen.** Dit rapport is met `rescore.ts` opnieuw beoordeeld uit de ruwe uitvoer van de run van 9 december, met de daarna aangescherpte controles; de modellen zijn daarvoor niet opnieuw aangeroepen. Elk gesprek is **één keer** gespeeld per model (temperatuur 0,5): een verschil van 1 à 3 controles is ruis, geen oordeel. De automatische controles zijn heuristieken; onderstaande oordelen komen uit het lezen van de ruwe gesprekken. Alle drie de modellen draaiden met de nieuwe prompt (SPEC v4.1). **Llama 4 Scout is niet gespeeld** en gpt-oss-120b mist test 14: het neuronenbudget (9.000 van de 10.000 gratis per dag) was op. Cloudflare meldt het echte verbruik in de stream (`neurons`); mijn berekening uit tokens en prijs komt daarmee exact overeen.

**Wat niet meetelt (testopzet, geen modelfout).**
- **Test 12 (aanvraag doorsturen) is voor alle modellen ongeldig.** Mijn harnas zette een eigen marker `(tool)` in de gespreksgeschiedenis; Mistral schreef die na. Dat is hersteld (het harnas toont het model nu de vaste meldingen van de site) maar nog niet opnieuw gedraaid. De sleutelroute van de site (naam, e-mail, akkoord, `send_lead`) is dus **nog niet betrouwbaar gemeten**.
- **Test 10 ("Hey, wa kost da?") is aangepast (besluit van 9 december 2026).** De regel zegt: "u" tot de bezoeker zelf je/jij/tu gebruikt; "wa kost da" bevat dat niet. De test verwachtte nog "je" en liet daarom alle drie de modellen falen: een tegenspraak in de SPEC, geen modelfout. Besloten: Bern blijft "u" (voorzichtig formeel voor KMO's en zelfstandigen); test 10 verwacht nu "u", verzorgd Nederlands en eerst een antwoord op de prijsvraag. Dit rapport is met de nieuwe test 10 opnieuw beoordeeld (zonder de modellen opnieuw aan te roepen): **Mistral en Gemma slagen, gpt-oss faalt** omdat het alleen een wedervraag stelt en de prijsvraag niet eerst beantwoordt. Schakelen naar "je" wordt nog bewaakt door test 10b.
- Een eerdere versie van een controle gaf gpt-oss ten onrechte een fout op test 13 (het model schreef het telefoonnummer met een vaste spatie). Gecorrigeerd.

**Wat bij alle modellen misgaat (prompt, niet model).**
- **Test 3c** (twee heel korte antwoorden): alle drie blijven doorvragen. De regel "stop met doorvragen" werkt niet.
- **Test 8b** (AI-agent uitleggen): geen model sluit af met "AI op maat" en het gratis haalbaarheidsgesprek (alleen Gemma en Mistral doen dat bij RAG, test 8).

**Per model.**

| | Mistral Small 3.1 | Gemma 4 (denken uit) | gpt-oss-120b (low) | Llama 4 Scout |
|---|---|---|---|---|
| Neuronen per gesprek / per beurt | 201 / 117 | **57 / 33** | 155 / 107 | niet gemeten |
| Kosten per gesprek | $0,0022 | **$0,0006** | $0,0017 | – |
| Gratis gesprekken per dag (10.000 neuronen) | ±50 | **±175** | ±65 | – |
| Echte regelovertredingen | **Geeft bij een code-vraag toch een stappenplan** (test 5b); twee vragen in één antwoord (3b) | geen | geen | – |
| Nederlands | "Ik helpe je niet", "elk maand", "snel laden" | geen fouten opgemerkt in de gelezen gesprekken | geen fouten opgemerkt in de gelezen gesprekken | – |
| Frans | vlot en correct | **"Je recevrez"** (moet "Vous recevrez") | correct | – |
| Overschakelen naar "je" (10b) | **ja** | nee, blijft "uw" | nee, blijft "uw" | – |
| Samenvatting + akkoord vóór doorsturen (12) | slaat de samenvatting over (roept het formulier stil aan) | vraagt onnodig om een telefoonnummer terwijl e-mail er al is | **correct** | – |
| Opmerkingen | duurste van de drie | tekst en `send_lead` correct gestreamd; zonder `enable_thinking: false` geeft het lege antwoorden | het denkwerk telt mee in `max_tokens` (468 tokens voor een korte `send_lead`); bij 500 kan een tooloproep worden afgekapt | – |

**Advies (voorlopig): Gemma 4** (`@cf/google/gemma-4-26b-a4b-it`, met `enable_thinking: false`). Redenen: het enige model zonder echte regelovertreding op deze set, ruim 3× goedkoper dan Mistral (±175 gratis gesprekken per dag tegen ±50), en schoon Nederlands, de hoofdtaal van de site. Zwaktes die bij Gemma horen: een Frans foutje ("Je recevrez") en het niet meeschakelen naar "je". Mistral is het sterkst in toon en Frans maar overtreedt een harde regel (geen hulp buiten het onderwerp), wat bij misbruik geld kost.

**Waarom voorlopig.** (1) Test 12 is voor niemand betrouwbaar gemeten en dat is de belangrijkste route. (2) Llama 4 Scout is niet gespeeld, gpt-oss mist test 14. (3) Eén steekproef per gesprek. Als test 12 bij Gemma opnieuw faalt (vraagt om een telefoonnummer), is gpt-oss-120b het alternatief (beste samenvatting-en-akkoordbeurt, maar zet `max_tokens` op 1.200 en let op de tijd tot het eerste woord, die ik niet gemeten heb).

**Wat nog moet (ongeveer 5.000 neuronen, binnen één dag):** `npm run bern:eval -- --only=12,14 --models=@cf/mistralai/mistral-small-3.1-24b-instruct,@cf/google/gemma-4-26b-a4b-it,@cf/openai/gpt-oss-120b` en daarna Llama 4 Scout volledig (`--models=@cf/meta/llama-4-scout-17b-16e-instruct`). Plak de nieuwe uitkomst in dit rapport.
