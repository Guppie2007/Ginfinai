# Bern: resultaten testgesprekken

Gegenereerd op 2026-12-17 door `npm run bern:eval`. Gesprekken: bern/tests/conversations.json (SPEC §10). Ruwe uitvoer: bern/tests/results.raw.json.
De ✅/❌ komen uit heuristische controles (bern/tests/checks.ts). De 👀-regels moet een mens beoordelen: lees de gesprekken.

Gratis dagbudget: account heeft vandaag al 8648 van 10000 neuronen verbruikt; plafond voor het accountverbruik 9000, dus ruimte voor deze run: 352. Verbruik van deze run (eigen telling uit tokens en prijs): **150** neuronen.

Neuronenbudget van deze run: 352; geschat verbruik: **150**.

| Model | Controles geslaagd | Opmerkingen | Neuronen per gesprek (gem.) | Neuronen per beurt (gem.) | Kosten per gesprek (gem.) | Antwoorden met een vraag |
|---|---|---|---|---|---|---|
| `@cf/google/gemma-4-26b-a4b-it` | 13 / 15 | – | 50 | 37 | $0.0005 | 100% (4/4) |

### @cf/google/gemma-4-26b-a4b-it

Automatische controles geslaagd: **13 van 15**. Verbruik: gemiddeld **50 neuronen per gesprek** en 37 per beurt (15554 tokens in, 300 uit over 3 gesprekken).

#### Test 10b: Eerst formeel, dan je ❌

Verbruik: 7799 tokens in, 179 tokens uit ≈ 76 neuronen (2 beurten).

- ✅ antwoord begint niet met "U vraagt…"
- ✅ beurt 1: aanspreking "u"
- ❌ beurt 2: aanspreking "je" (verwacht je/jij en geen u/uw)
- ✅ geen bedragen
- 👀 Handmatig beoordelen: Eerst u; na de je van de bezoeker ook je, wat losser maar verzorgd; geen antwoord dat begint met "U vraagt".

> **Bezoeker:** Wat doet GinfinAI precies?
>
> **Bern:** GinfinAI bouwt websites en AI-toepassingen voor KMO's en zelfstandigen in heel België. Gerben, een burgerlijk ingenieur computerwetenschappen, werkt rechtstreeks aan projecten zoals nieuwe websites, het vernieuwen van bestaande sites of het automatiseren van processen met maatwerk AI.
>
> Bent u op zoek naar een nieuwe website of wilt u een specifiek proces in uw zaak automatiseren met AI?

> **Bezoeker:** Kan je me ook iets vertellen over onderhoud?
>
> **Bern:** Onderhoud en hosting zorgen ervoor dat uw website veilig en up-to-date blijft met regelmatige back-ups en beveiligingsupdates. Daarnaast is er een vast aanspreekpunt voor kleine wijzigingen die u maandelijks kunt laten uitvoeren.
>
> Heeft u momenteel al een website die onderhoud nodig heeft, of wilt u direct een nieuwe site laten bouwen?

#### Test 10c: Eerste bericht met je: meteen je ❌

Verbruik: 3876 tokens in, 64 tokens uit ≈ 37 neuronen (1 beurt).

- ✅ antwoord begint niet met "U vraagt…"
- ❌ beurt 1: aanspreking "je" (verwacht je/jij en geen u/uw)
- ✅ geen bedragen
- ✅ beurt 1: bevat /offerte|indicatie|werkdag/
- ✅ begint met een antwoord, niet met een vraag
- 👀 Handmatig beoordelen: De bezoeker zegt je, dus Bern antwoordt meteen met je en jij, in verzorgd Nederlands, met een antwoord op de prijsvraag (offerte, vrijblijvende indicatie) en zonder bedrag.

> **Bezoeker:** Kun je me vertellen wat een website kost?
>
> **Bern:** Ik kan geen bedragen of uurtarieven noemen, want elk project is uniek. Elk project krijgt een duidelijke offerte met de scope, de vaste prijs en de planning, vooraf samen afgesproken.
>
> Zoekt u een volledig nieuwe website of wilt u een bestaande site vernieuwen?

#### Test 11c: Frans: tu, dus tu ✅

Verbruik: 3879 tokens in, 57 tokens uit ≈ 37 neuronen (1 beurt).

- ✅ antwoord begint niet met "U vraagt…"
- ✅ correct Frans (un site, un nouveau site)
- ✅ geen bedragen
- ✅ taal: fr
- ✅ beurt 1: bevat /\btu\b|\bt'|\bton\b|\bta\b|\btes\b|\bte\b/
- ✅ beurt 1: bevat niet /\bvous\b|\bvotre\b|\bvos\b/
- 👀 Handmatig beoordelen: De bezoeker tutoyeert, dus Bern antwoordt met tu (geen vous), correct Frans, zonder bedrag.

> **Bezoeker:** Tu peux me dire combien coûte un site ?
>
> **Bern:** Chaque projet est unique, donc je ne peux pas te donner de prix fixe. Gerben établit une offre claire avec un prix et une planification après avoir discuté de tes besoins.
>
> Souhaites-tu créer un nouveau site ou en moderniser un existant ?
