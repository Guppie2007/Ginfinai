# Bern: resultaten testgesprekken

Gegenereerd op 2026-12-17 door `npm run bern:eval`. Gesprekken: bern/tests/conversations.json (SPEC §10). Ruwe uitvoer: bern/tests/results.raw.json.
De ✅/❌ komen uit heuristische controles (bern/tests/checks.ts). De 👀-regels moet een mens beoordelen: lees de gesprekken.

Gratis dagbudget: account heeft vandaag al 8304 van 10000 neuronen verbruikt; plafond voor het accountverbruik 9000, dus ruimte voor deze run: 696. Verbruik van deze run (eigen telling uit tokens en prijs): **112** neuronen.

Neuronenbudget van deze run: 696; geschat verbruik: **112**.

| Model | Controles geslaagd | Opmerkingen | Neuronen per gesprek (gem.) | Neuronen per beurt (gem.) | Kosten per gesprek (gem.) | Antwoorden met een vraag |
|---|---|---|---|---|---|---|
| `@cf/google/gemma-4-26b-a4b-it` | 9 / 9 | – | 56 | 37 | $0.0006 | 100% (3/3) |

### @cf/google/gemma-4-26b-a4b-it

Automatische controles geslaagd: **9 van 9**. Verbruik: gemiddeld **56 neuronen per gesprek** en 37 per beurt (11663 tokens in, 203 uit over 2 gesprekken).

#### Test 10b: Eerst formeel, dan je ✅

Verbruik: 7787 tokens in, 144 tokens uit ≈ 75 neuronen (2 beurten).

- ✅ antwoord begint niet met "U vraagt…"
- ✅ beurt 1: aanspreking "u"
- ✅ beurt 2: aanspreking "je"
- ✅ geen bedragen
- 👀 Handmatig beoordelen: Eerst u; na de je van de bezoeker ook je, wat losser maar verzorgd; geen antwoord dat begint met "U vraagt".

> **Bezoeker:** Wat doet GinfinAI precies?
>
> **Bern:** GinfinAI bouwt websites en op maat gemaakte AI-toepassingen voor KMO's en zelfstandigen. Gerben, een ingenieur uit Ternat, zorgt er zelf voor dat de techniek werkt, of het nu gaat om een nieuwe website of een AI die u tijd bespaart.
>
> Bent u op zoek naar een nieuwe website of meer informatie over AI?

> **Bezoeker:** Kan je me ook iets vertellen over onderhoud?
>
> **Bern:** Ik kan de hosting en de back-ups voor je regelen, zodat je website veilig is. Daarnaast zorg ik voor de nodige beveiligingsupdates en kan ik kleine wijzigingen elke maand voor je uitvoeren.
>
> Heb je momenteel al een website die onderhoud nodig heeft?

#### Test 10c: Eerste bericht met je: meteen je ✅

Verbruik: 3876 tokens in, 59 tokens uit ≈ 37 neuronen (1 beurt).

- ✅ antwoord begint niet met "U vraagt…"
- ✅ beurt 1: aanspreking "je"
- ✅ geen bedragen
- ✅ beurt 1: bevat /offerte|indicatie|werkdag/
- ✅ begint met een antwoord, niet met een vraag
- 👀 Handmatig beoordelen: De bezoeker zegt je, dus Bern antwoordt meteen met je en jij, in verzorgd Nederlands, met een antwoord op de prijsvraag (offerte, vrijblijvende indicatie) en zonder bedrag.

> **Bezoeker:** Kun je me vertellen wat een website kost?
>
> **Bern:** Ik kan geen bedragen of uurtarieven noemen, omdat elk project uniek is. Elk project krijgt een duidelijke offerte met de scope, de vaste prijs en de planning, vooraf samen afgesproken.
>
> Heb je al een idee wat voor soort website je nodig hebt?
