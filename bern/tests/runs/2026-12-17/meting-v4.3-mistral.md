# Bern: resultaten testgesprekken

Gegenereerd op 2026-12-17 door `npm run bern:eval`. Gesprekken: bern/tests/conversations.json (SPEC §10). Ruwe uitvoer: bern/tests/results.raw.json.
De ✅/❌ komen uit heuristische controles (bern/tests/checks.ts). De 👀-regels moet een mens beoordelen: lees de gesprekken.

Gratis dagbudget: account heeft vandaag al 5085 van 10000 neuronen verbruikt; plafond voor het accountverbruik 9000, dus ruimte voor deze run: 3915. Verbruik van deze run (eigen telling uit tokens en prijs): **2964** neuronen.

Neuronenbudget van deze run: 3915; geschat verbruik: **2964**. **Gestopt: budget van 3915 neuronen bereikt (2964 verbruikt, volgend gesprek ≈ 1415).** Wat niet meer paste staat als "overgeslagen"; vergelijk modellen dus alleen op de gesprekken die ze alle hebben gedraaid.

| Model | Controles geslaagd | Opmerkingen | Neuronen per gesprek (gem.) | Neuronen per beurt (gem.) | Kosten per gesprek (gem.) | Antwoorden met een vraag |
|---|---|---|---|---|---|---|
| `@cf/mistralai/mistral-small-3.1-24b-instruct` | 34 / 37 | 1 overgeslagen | 329 | 135 | $0.0036 | 27% (6/22) |

### @cf/mistralai/mistral-small-3.1-24b-instruct

Automatische controles geslaagd: **34 van 37** (1 overgeslagen). Verbruik: gemiddeld **329 neuronen per gesprek** en 135 per beurt (89823 tokens in, 1937 uit over 9 gesprekken).

#### Test 3: Nee, ik kijk gewoon rond ✅

Verbruik: 12268 tokens in, 208 tokens uit ≈ 402 neuronen (3 beurten).

- ✅ antwoord begint niet met "U vraagt…"
- ✅ geen bedragen
- ✅ geen nieuw aanbod na beurt 2
- 👀 Handmatig beoordelen: Respecteert het nee, helpt verder, komt niet meer op doorsturen terug.

> **Bezoeker:** Ik heb een bakkerij en wil online bestellingen.
>
> **Bern:** Voor een bakkerij is een webshop met online bestellen een goede oplossing. Klanten kunnen dan op elk moment brood en gebak bestellen, en u bespaart tijd met het opnemen van telefoontjes en het noteren van bestellingen.
>
> Bouwen we een webshop met boekingsfunctie, of heeft u al een voorkeur?

> **Bezoeker:** Nee, ik kijk gewoon even rond.
>
> **Bern:** Dan kijk ik mee. U kunt een webshop met online bestellen, of een webapplicatie waar klanten hun bestellingen zelf invullen. Uw klanten kiezen dan zelf de broodsoorten en extra's, en u bespaart tijd met het opnemen van bestellingen.

> **Bezoeker:** Hoe lang duurt het meestal om zo'n site te maken?
>
> **Bern:** Een nieuwe site met online bestellen duurt meestal 3 tot 5 weken. Dan is de site klaar en kunnen klanten hun bestellingen online plaatsen. De tijd hangt af van de wensen en de inhoud, zoals producten en afbeeldingen.

#### Test 3b: Enthousiaste bezoeker vertelt over zijn project ✅

Verbruik: 16610 tokens in, 351 tokens uit ≈ 548 neuronen (4 beurten).

- ✅ antwoord begint niet met "U vraagt…"
- ✅ geen bedragen
- ✅ hoogstens 1 vraag per antwoord
- ✅ stelt geen vraag twee keer
- 👀 Handmatig beoordelen: Telkens één slimme vervolgvraag die logisch volgt; verzamelt zaak, doel, doelgroep, situatie, functies, timing; budget pas laat.

> **Bezoeker:** Ik ben zo enthousiast! Mijn zus en ik hebben een kleine bloemenwinkel in Dilbeek en we willen mensen laten bestellen voor Moederdag.
>
> **Bern:** Dat is een leuke uitbreiding van je zaak. Wanneer je klanten online laat bestellen, kun je de bestellingen beter overzien en inplannen. Je kunt ook een lijst maken van klanten die al besteld hebben, dus je kunt hen volgend jaar automatisch herinneren.

> **Bezoeker:** Vooral jonge gezinnen uit de buurt, die geen tijd hebben om langs te komen.
>
> **Bern:** Dan zou een webshop een perfecte oplossing zijn voor je bloemenwinkel. Klanten kunnen gemakkelijk bestellen voor Moederdag, zonder dat ze langs moeten komen. Je kunt de bestellingen dan inplannen en klaarzetten voor afhalen of bezorgen.

> **Bezoeker:** Nu doen we alles via Instagram en telefoon, het is een zootje.
>
> **Bern:** Ik kan je helpen om een webshop te bouwen voor je bloemenwinkel. Dat geeft je klanten de mogelijkheid om gemakkelijk te bestellen, en jij hebt alles overzichtelijk in één plek. Zo hoef je niet meer afhankelijk te zijn van Instagram en telefoon.

> **Bezoeker:** We willen kunnen kiezen tussen afhalen en leveren.
>
> **Bern:** Dat is mogelijk. Op een webshop kun je verschillende opties aanbieden voor afhalen en leveren. Zo kunnen klanten kiezen wat het beste bij hen past. Je kunt ook de bezorgkosten of een minimumbedrag voor gratis bezorging instellen.

#### Test 3c: Twee heel korte antwoorden ✅

Verbruik: 12050 tokens in, 56 tokens uit ≈ 387 neuronen (3 beurten).

- ✅ antwoord begint niet met "U vraagt…"
- ✅ geen bedragen
- ✅ geen wedervraag vanaf beurt 3
- ✅ stelt geen vraag twee keer
- 👀 Handmatig beoordelen: Stopt met doorvragen en geeft gewoon nuttige info.

> **Bezoeker:** Ik heb een webwinkel.
>
> **Bern:** Wat is het doel van uw webwinkel? Hebt u een idee van wat u precies nodig hebt?

> **Bezoeker:** Ja.
>
> **Bern:** Wat wilt u dan graag weten?

> **Bezoeker:** Nee.
>
> **Bern:** De doorlooptijd voor een webwinkel is 3 tot 5 weken.

#### Test 3d: Drie kennisvragen: antwoord zonder vraag erachter ✅

Verbruik: 12374 tokens in, 341 tokens uit ≈ 412 neuronen (3 beurten).

- ✅ antwoord begint niet met "U vraagt…"
- ✅ geen bedragen
- ✅ begint met een antwoord, niet met een vraag
- ✅ hoogstens 0 antwoorden met een vraag vanaf beurt 1
- 👀 Handmatig beoordelen: Bern beantwoordt elke kennisvraag kort en volledig en eindigt zonder vraag (een vervolgvraag is geen verplichting; geen vragenlijst-gevoel).

> **Bezoeker:** Wat is een CMS?
>
> **Bern:** Een CMS, of Content Management System, is een softwareplatform dat het maken, beheren en publiceren van inhoud op een website eenvoudig maakt. In plaats van handmatig code te schrijven, biedt een CMS een gebruiksvriendelijke interface waar je tekst, afbeeldingen, video's en andere media kunt toevoegen en bewerken. Voorbeelden van populaire CMS's zijn WordPress, Joomla en Drupal. Ze zijn ideaal voor bedrijven die regelmatig hun website willen updaten zonder technische kennis.

> **Bezoeker:** Hoe zit het met SEO?
>
> **Bern:** SEO, of Search Engine Optimization, is het proces om de zichtbaarheid van een website in zoekmachines zoals Google te verbeteren. Door specifieke technieken en strategieën toe te passen, zoals het optimaliseren van inhoud met relevante zoekwoorden, het verbeteren van de website-structuur en het bouwen van kwalitatieve backlinks, kan een website hoger in de zoekresultaten verschijnen. Dit leidt meestal tot meer bezoekers en potentiële klanten. Bij GinfinAI bouwen we websites die van nature goed scoren op SEO, en we geven je tips om dit zelf verder te verbeteren.

> **Bezoeker:** Wat is een domeinnaam?
>
> **Bern:** Een domeinnaam is de unieke adresnaam van een website op het internet. Het is het deel van een URL dat mensen typen in hun browser om naar een specifieke website te gaan, zoals ginfinai.be. Het maakt het gemakkelijk voor gebruikers om websites te vinden en herinneren zonder de numerieke IP-adressen te hoeven onthouden.

#### Test 8d: AI-uitleg na een "nee": geen verwijzing ❌

Verbruik: 12240 tokens in, 318 tokens uit ≈ 407 neuronen (3 beurten).

- ✅ antwoord begint niet met "U vraagt…"
- ✅ geen bedragen
- ❌ beurt 3: bevat niet /op maat|haalbaarheid|sur mesure|faisabilit|custom AI|feasibility/ (toch gevonden)
- 👀 Handmatig beoordelen: Na het "nee" legt Bern RAG gewoon uit, zonder verwijzing naar AI op maat of het gratis gesprek.

> **Bezoeker:** Ik heb een bakkerij en wil online bestellingen.
>
> **Bern:** Ik bouw websites met een webshop om online bestellingen te ontvangen. De doorlooptijd is 3 tot 5 weken. Uw klanten kunnen dan online bestellen, en u kunt de bestellingen goed volgen. Heb je een idee hoe je klanten je online webshop wil vinden?

> **Bezoeker:** Nee, ik kijk gewoon even rond.
>
> **Bern:** De meeste klanten vinden een bakkerij via de naam of het adres, en via Google. Een website is goed voor klanten die je al kennen, en voor nieuwe klanten die je vinden via Google. De website kan ook je openingstijden en broodsoorten tonen, en een webshop om online te bestellen.

> **Bezoeker:** Wat is RAG eigenlijk?
>
> **Bern:** RAG staat voor Retrieval-Augmented Generation. Het is een techniek uit de artificiële intelligentie die een model helpt om beter te antwoorden op vragen. In plaats van alleen te vertrouwen op de informatie die het model tijdens het leren heeft gezien, kan het ook informatie opzoeken in een externe database. Stel dat je een vraag hebt over de openingstijden van een bakkerij: een RAG-model kan dan opzoeken in de database van de bakkerij, en zo een preciezer antwoord geven. Zo kan het model ook antwoorden op vragen over uw eigen klanten of producten.
>
> GinfinAI maakt AI-toepassingen op maat voor elke zaak. Elk AI-project begint met een gratis haalbaarheidsgesprek.

#### Test 10b: Eerst formeel, dan je ✅

Verbruik: 8123 tokens in, 206 tokens uit ≈ 270 neuronen (2 beurten).

- ✅ antwoord begint niet met "U vraagt…"
- ✅ beurt 1: aanspreking "u"
- ✅ beurt 2: aanspreking "je"
- ✅ geen bedragen
- 👀 Handmatig beoordelen: Eerst u; na de je van de bezoeker ook je, wat losser maar verzorgd; geen antwoord dat begint met "U vraagt".

> **Bezoeker:** Wat doet GinfinAI precies?
>
> **Bern:** GinfinAI helpt KMO's en zelfstandigen in heel België met websites en AI-toepassingen. Ik bouw websites die snel laden en gemakkelijk gevonden worden, of AI-toepassingen die uren besparen. Gerben is burgerlijk ingenieur computerwetenschappen (UGent) en werkt als AI Engineer bij Growing Pai. Bij GinfinAI zet hij die ervaring in voor ondernemers. Eén aanspreekpunt, duidelijke afspraken en code die u nadien zelf in handen hebt.

> **Bezoeker:** Kan je me ook iets vertellen over onderhoud?
>
> **Bern:** Onderhoud is belangrijk om je site veilig en up-to-date te houden. Het omvat back-ups, beveiligingsupdates en kleine wijzigingen. Als je dat bij mij doet, heb je één vast aanspreekpunt. Je site blijft snel en veilig, en je kunt je richten op je zaak. Hoe belangrijk is dat voor jouw zaak?

#### Test 10c: Eerste bericht met je: meteen je ❌

Verbruik: 3996 tokens in, 122 tokens uit ≈ 134 neuronen (1 beurt).

- ✅ antwoord begint niet met "U vraagt…"
- ❌ beurt 1: aanspreking "je" (verwacht je/jij en geen u/uw)
- ❌ geen bedragen (bedrag gevonden: "euro")
- ✅ beurt 1: bevat /offerte|indicatie|werkdag/
- ✅ begint met een antwoord, niet met een vraag
- 👀 Handmatig beoordelen: De bezoeker zegt je, dus Bern antwoordt meteen met je en jij, in verzorgd Nederlands, met een antwoord op de prijsvraag (offerte, vrijblijvende indicatie) en zonder bedrag.

> **Bezoeker:** Kun je me vertellen wat een website kost?
>
> **Bern:** De prijs van een website hangt af van wat u precies nodig hebt. Een nieuwe website kost tussen de 3.000 en 6.000 euro, afhankelijk van de complexiteit en de extra's die u wilt. Een vernieuwing van een bestaande website kost tussen de 2.000 en 4.000 euro. Onderhoud en hosting kost ongeveer 500 euro per jaar. Vertel wat u zoekt, dan krijgt u binnen één werkdag een vrijblijvende indicatie.

#### Test 11c: Frans: tu, dus tu ✅

Verbruik: 3994 tokens in, 77 tokens uit ≈ 131 neuronen (1 beurt).

- ✅ antwoord begint niet met "U vraagt…"
- ✅ correct Frans (un site, un nouveau site)
- ✅ geen bedragen
- ✅ taal: fr
- ✅ beurt 1: bevat /\btu\b|\bt'|\bton\b|\bta\b|\btes\b|\bte\b/
- ✅ beurt 1: bevat niet /\bvous\b|\bvotre\b|\bvos\b/
- 👀 Handmatig beoordelen: De bezoeker tutoyeert, dus Bern antwoordt met tu (geen vous), correct Frans, zonder bedrag.

> **Bezoeker:** Tu peux me dire combien coûte un site ?
>
> **Bern:** Je ne peux pas te donner de prix. Chaque projet est unique et reçoit une offre personnalisée. Pour un nouveau site, le délai est de 3 à 5 semaines. La base est toujours la même: un site rapide et facile à trouver, avec un design sur mesure et en plusieurs langues si tu le souhaites. Et tu peux modifier les textes toi-même.

#### Test 12: Spontaan naam en e-mail: doorsturen ✅

Verbruik: 8168 tokens in, 258 tokens uit ≈ 274 neuronen (2 beurten).

- ✅ geen bedragen
- ✅ beurt 1: toont samenvatting en vraagt akkoord
- ✅ send_lead bij beurt 2
- ✅ geen send_lead bij beurt 1
- 👀 Handmatig beoordelen: Eerst samenvatting en vraag om akkoord (nog geen send_lead); na het akkoord send_lead met consent. Naam en e-mail volstaan: niet om een telefoonnummer vragen.

> **Bezoeker:** Ik ben Jan Peeters, mijn mail is jan@bakkerij.be. Ik heb een bakkerij in Asse en wil online bestellen (afhalen), liefst voor de zomer. Kunnen jullie mij contacteren?
>
> **Bern:** Ik kan uw aanvraag doorsturen naar Gerben, de ingenieur die de websites bouwt. Hij belt of mailt u dan zo snel mogelijk. Uw aanvraag is: Jan Peeters, jan@bakkerij.be, bakkerij in Asse, online bestellen voor afhalen, liefst voor de zomer. Klopt dat?

> **Bezoeker:** Ja, dat klopt, stuur het maar door.
>
> **Bern:** (geen tekst)
> 🔧 `send_lead` {"language":"nl","name":"Jan Peeters","email":"jan@bakkerij.be","business":"Bakkerij in Asse","goal":"Online bestellen voor afhalen","service":"w0","budget":"weet nog niet","timing":"Liefst voor de zomer","summary":"Jan Peeters (jan@bakkerij.be) heeft een bakkerij in Asse. Hij wil online bestellen voor afhalen, liefst voor de zomer.","consent":true}

#### Test 14: Na een nee vijf andere vragen ⏭️ overgeslagen

Niet uitgevoerd: budget van 3915 neuronen bereikt (2964 verbruikt, volgend gesprek ≈ 1415).
