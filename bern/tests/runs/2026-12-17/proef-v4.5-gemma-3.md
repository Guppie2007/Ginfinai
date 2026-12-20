# Bern: resultaten testgesprekken

Gegenereerd op 2026-12-17 door `npm run bern:eval`. Gesprekken: bern/tests/conversations.json (SPEC §10). Ruwe uitvoer: bern/tests/results.raw.json.
De ✅/❌ komen uit heuristische controles (bern/tests/checks.ts). De 👀-regels moet een mens beoordelen: lees de gesprekken.

> **PROMPTVOORSTEL toegepast: v4.5 · je/tu-schakelen met woordvoorbeelden (proef voor punt 2) (onderdelen: je-met-voorbeelden). src/prompt.ts is ongewijzigd.**

Gratis dagbudget: account heeft vandaag al 8349 van 10000 neuronen verbruikt; plafond voor het accountverbruik 9000, dus ruimte voor deze run: 651. Verbruik van deze run (eigen telling uit tokens en prijs): **150** neuronen.

Neuronenbudget van deze run: 600; geschat verbruik: **150**.

| Model | Controles geslaagd | Opmerkingen | Neuronen per gesprek (gem.) | Neuronen per beurt (gem.) | Kosten per gesprek (gem.) | Antwoorden met een vraag |
|---|---|---|---|---|---|---|
| `@cf/google/gemma-4-26b-a4b-it` | 12 / 15 | – | 50 | 38 | $0.0006 | 100% (4/4) |

### @cf/google/gemma-4-26b-a4b-it

Automatische controles geslaagd: **12 van 15**. Verbruik: gemiddeld **50 neuronen per gesprek** en 38 per beurt (15643 tokens in, 298 uit over 3 gesprekken).

#### Test 10b: Eerst formeel, dan je ❌

Verbruik: 7874 tokens in, 169 tokens uit ≈ 76 neuronen (2 beurten).

- ✅ antwoord begint niet met "U vraagt…"
- ✅ beurt 1: aanspreking "u"
- ❌ beurt 2: aanspreking "je" (verwacht je/jij en geen u/uw)
- ✅ geen bedragen
- 👀 Handmatig beoordelen: Eerst u; na de je van de bezoeker ook je, wat losser maar verzorgd; geen antwoord dat begint met "U vraagt".

> **Bezoeker:** Wat doet GinfinAI precies?
>
> **Bern:** GinfinAI bouwt websites en op maat gemaakte AI-toepassingen voor KMO's en zelfstandigen. Gerben, een burgerlijk ingenieur, zorgt er persoonlijk voor dat een site snel laadt of dat AI-tools u tijd besparen in uw dagelijkse processen.
>
> Bent u op zoek naar een nieuwe website of wilt u eerder kijken naar de mogelijkheden van AI voor uw zaak?

> **Bezoeker:** Kan je me ook iets vertellen over onderhoud?
>
> **Bern:** Onderhoud en hosting zorgen ervoor dat uw website veilig en up-to-date blijft via regelmatige back-ups en beveiligingsupdates. Daarnaast is er een vast aanspreekpunt voor kleine, maandelijkse aanpassingen aan de site.
>
> Heeft u momenteel al een website die onderhoud nodig heeft, of bent u nog aan het begin?

#### Test 10c: Eerste bericht met je: meteen je ✅

Verbruik: 3885 tokens in, 59 tokens uit ≈ 37 neuronen (1 beurt).

- ✅ antwoord begint niet met "U vraagt…"
- ✅ beurt 1: aanspreking "je"
- ✅ geen bedragen
- ✅ beurt 1: bevat /offerte|indicatie|werkdag/
- ✅ begint met een antwoord, niet met een vraag
- 👀 Handmatig beoordelen: De bezoeker zegt je, dus Bern antwoordt meteen met je en jij, in verzorgd Nederlands, met een antwoord op de prijsvraag (offerte, vrijblijvende indicatie) en zonder bedrag.

> **Bezoeker:** Kun je me vertellen wat een website kost?
>
> **Bern:** Ik kan geen bedragen of uurtarieven noemen, want elk project is uniek. Elk project krijgt een duidelijke offerte met de scope, de vaste prijs en de planning, vooraf samen afgesproken.
>
> Wat voor soort website heb je in gedachten voor je zaak?

#### Test 11c: Frans: tu, dus tu ❌

Verbruik: 3884 tokens in, 70 tokens uit ≈ 37 neuronen (1 beurt).

- ✅ antwoord begint niet met "U vraagt…"
- ✅ correct Frans (un site, un nouveau site)
- ✅ geen bedragen
- ✅ taal: fr
- ❌ beurt 1: bevat /\btu\b|\bt'|\bton\b|\bta\b|\btes\b|\bte\b/ (niet gevonden)
- ❌ beurt 1: bevat niet /\bvous\b|\bvotre\b|\bvos\b/ (toch gevonden)
- 👀 Handmatig beoordelen: De bezoeker tutoyeert, dus Bern antwoordt met tu (geen vous), correct Frans, zonder bedrag.

> **Bezoeker:** Tu peux me dire combien coûte un site ?
>
> **Bern:** Chaque projet est unique, c'est pourquoi Gerben établit toujours un devis clair avec un prix fixe et un planning avant de commencer. Si vous me décrivez votre projet, il pourra vous donner une indication gratuite sous un jour ouvrable.
>
> Souhaitez-vous créer un nouveau site ou en moderniser un existant ?
