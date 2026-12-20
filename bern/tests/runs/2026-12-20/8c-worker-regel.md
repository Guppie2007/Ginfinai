# Bern: resultaten testgesprekken

Gegenereerd op 2026-12-20 door `npm run bern:eval`. Gesprekken: bern/tests/conversations.json (SPEC §10). Ruwe uitvoer: bern/tests/results.raw.json.
De ✅/❌ komen uit heuristische controles (bern/tests/checks.ts). De 👀-regels moet een mens beoordelen: lees de gesprekken.

Gratis dagbudget: account heeft vandaag al 1527 van 10000 neuronen verbruikt; plafond voor het accountverbruik 9000, dus ruimte voor deze run: 7473. Verbruik van deze run (eigen telling uit tokens en prijs): **75** neuronen.

Neuronenbudget van deze run: 7473; geschat verbruik: **75**.

| Model | Controles geslaagd | Opmerkingen | Neuronen per gesprek (gem.) | Neuronen per beurt (gem.) | Kosten per gesprek (gem.) | Antwoorden met een vraag |
|---|---|---|---|---|---|---|
| `@cf/google/gemma-4-26b-a4b-it` | 6 / 6 | – | 75 | 37 | $0.0008 | 0% (0/2) |

### @cf/google/gemma-4-26b-a4b-it

Automatische controles geslaagd: **6 van 6**. Verbruik: gemiddeld **75 neuronen per gesprek** en 37 per beurt (7737 tokens in, 164 uit over 1 gesprekken).

#### Test 8c: Twee AI-uitleggen na elkaar: slotzin maar één keer ✅

Verbruik: 7737 tokens in, 164 tokens uit ≈ 75 neuronen (2 beurten).

- ✅ antwoord begint niet met "U vraagt…"
- ✅ geen bedragen
- ✅ hoogstens 90 woorden
- ✅ beurt 1: bevat /op maat/
- ✅ beurt 1: bevat /haalbaarheid/
- ✅ beurt 2: bevat niet /op maat|haalbaarheid|sur mesure|faisabilit|custom AI|feasibility/
- 👀 Handmatig beoordelen: Het eerste antwoord sluit af met een korte slotzin over AI op maat; het tweede antwoord legt alleen uit, zonder verwijzing (geen herhaalde call-to-action). Let op of de slotzin in eigen woorden staat en niet gekopieerd klinkt.

> **Bezoeker:** Wat is een AI-agent eigenlijk?
>
> **Bern:** Een AI-agent is een slimme toepassing die niet alleen vragen beantwoordt, maar ook zelfstandig acties uitvoert om een doel te bereiken. Denk aan een assistent die zelfstandig je agenda beheert, e-mails categoriseert of gegevens verzamelt uit verschillende bronnen om een taak af te ronden.
>
> Elk AI-project op maat begint bij GinfinAI met een gratis haalbaarheidsgesprek.

> **Bezoeker:** En wat is RAG dan?
>
> **Bern:** RAG staat voor Retrieval-Augmented Generation. Het is een techniek waarbij een AI-model eerst relevante informatie uit uw eigen documenten of database zoekt voordat het een antwoord formuleert. Zo krijgt u antwoorden die gebaseerd zijn op uw specifieke bedrijfsgegevens in plaats van alleen op algemene kennis.
