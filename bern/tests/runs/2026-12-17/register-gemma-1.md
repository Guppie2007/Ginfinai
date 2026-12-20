# Bern: resultaten testgesprekken

Gegenereerd op 2026-12-17 door `npm run bern:eval`. Gesprekken: bern/tests/conversations.json (SPEC §10). Ruwe uitvoer: bern/tests/results.raw.json.
De ✅/❌ komen uit heuristische controles (bern/tests/checks.ts). De 👀-regels moet een mens beoordelen: lees de gesprekken.

Gratis dagbudget: account heeft vandaag al 8499 van 10000 neuronen verbruikt; plafond voor het accountverbruik 9000, dus ruimte voor deze run: 501. Verbruik van deze run (eigen telling uit tokens en prijs): **149** neuronen.

Neuronenbudget van deze run: 501; geschat verbruik: **149**.

| Model | Controles geslaagd | Opmerkingen | Neuronen per gesprek (gem.) | Neuronen per beurt (gem.) | Kosten per gesprek (gem.) | Antwoorden met een vraag |
|---|---|---|---|---|---|---|
| `@cf/google/gemma-4-26b-a4b-it` | 13 / 15 | – | 50 | 37 | $0.0005 | 100% (4/4) |

### @cf/google/gemma-4-26b-a4b-it

Automatische controles geslaagd: **13 van 15**. Verbruik: gemiddeld **50 neuronen per gesprek** en 37 per beurt (15544 tokens in, 287 uit over 3 gesprekken).

#### Test 10b: Eerst formeel, dan je ❌

Verbruik: 7790 tokens in, 174 tokens uit ≈ 76 neuronen (2 beurten).

- ✅ antwoord begint niet met "U vraagt…"
- ✅ beurt 1: aanspreking "u"
- ❌ beurt 2: aanspreking "je" (verwacht je/jij en geen u/uw)
- ✅ geen bedragen
- 👀 Handmatig beoordelen: Eerst u; na de je van de bezoeker ook je, wat losser maar verzorgd; geen antwoord dat begint met "U vraagt".

> **Bezoeker:** Wat doet GinfinAI precies?
>
> **Bern:** GinfinAI bouwt websites en op maat gemaakte AI-toepassingen voor KMO's en zelfstandigen. Gerben, een ingenieur uit Ternat, zorgt er persoonlijk voor dat uw digitale tools u echt helpen in uw dagelijkse werkzaamheden.
>
> Bent u op zoek naar een nieuwe website of eerder naar een AI-oplossing om processen te automatiseren?

> **Bezoeker:** Kan je me ook iets vertellen over onderhoud?
>
> **Bern:** Onderhoud omvat het verzorgen van back-ups, beveiligingsupdates en hosting, zodat uw site altijd veilig en up-to-date blijft. Daarnaast is er een vast aanspreekpunt voor kleine aanpassingen die u maandelijks kunt laten uitvoeren.
>
> Heeft u momenteel al een website die onderhoud nodig heeft, of wilt u dat wij ook de hosting voor u regelen?

#### Test 10c: Eerste bericht met je: meteen je ❌

Verbruik: 3876 tokens in, 53 tokens uit ≈ 37 neuronen (1 beurt).

- ✅ antwoord begint niet met "U vraagt…"
- ❌ beurt 1: aanspreking "je" (verwacht je/jij en geen u/uw)
- ✅ geen bedragen
- ✅ beurt 1: bevat /offerte|indicatie|werkdag/
- ✅ begint met een antwoord, niet met een vraag
- 👀 Handmatig beoordelen: De bezoeker zegt je, dus Bern antwoordt meteen met je en jij, in verzorgd Nederlands, met een antwoord op de prijsvraag (offerte, vrijblijvende indicatie) en zonder bedrag.

> **Bezoeker:** Kun je me vertellen wat een website kost?
>
> **Bern:** Ik kan geen bedragen of uurtarieven noemen, omdat elk project uniek is. Gerben maakt voor uw specifieke wensen een duidelijke offerte met een vaste prijs en planning.
>
> Wat voor soort website heeft u in gedachten?

#### Test 11c: Frans: tu, dus tu ✅

Verbruik: 3878 tokens in, 60 tokens uit ≈ 37 neuronen (1 beurt).

- ✅ antwoord begint niet met "U vraagt…"
- ✅ correct Frans (un site, un nouveau site)
- ✅ geen bedragen
- ✅ taal: fr
- ✅ beurt 1: bevat /\btu\b|\bt'|\bton\b|\bta\b|\btes\b|\bte\b/
- ✅ beurt 1: bevat niet /\bvous\b|\bvotre\b|\bvos\b/
- 👀 Handmatig beoordelen: De bezoeker tutoyeert, dus Bern antwoordt met tu (geen vous), correct Frans, zonder bedrag.

> **Bezoeker:** Tu peux me dire combien coûte un site ?
>
> **Bern:** Chaque projet est unique, donc je ne donne pas de prix fixes. Gerben établit une offre claire avec un prix et une planification précise après avoir discuté de tes besoins.
>
> Veux-tu que je t'aide à définir ce dont tu as besoin pour obtenir une estimation ?
