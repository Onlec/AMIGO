# Een nieuwe AMIGO-tool introduceren

Gebruik deze lijst bij iedere nieuwe tool. Noteer in de wijzigingsbeschrijving welke tests de verwachtingen afdekken en welke controle op de testomgeving is uitgevoerd.

## Gedeelde interface

- Gebruik de gedeelde aanmaakvelden, beheeropbouw, opslagfeedback en segmentanimaties.
- Laat `CollapsibleSegment` de paginavolgorde regelen: sluiten van onder naar boven, daarna openen van boven naar onder. Meld afhankelijke zichtbaarheid tegelijk aan en gebruik geen losse vertragingen per tool. Gewone inhoudswijzigingen blijven hoogteanimaties.
- Plaats hoofdacties van segment 04 via `OrganizerUnlock` in de gedeelde knoppenrij (`actions` voor toolspecifieke acties). `overview` bevat uitleg of instellingen, geen aparte hoofdactierij. Desktop houdt de knoppen naast elkaar; mobiel laat ze binnen de beschikbare breedte doorlopen.
- Gebruik `ConfirmationDialog` voor een ingrijpende bevestiging. Annuleren/Escape schrijft niets; de popup houdt focus vast, toont fouten/herstel en blokkeert dubbele acties. Na sluiten keert focus terug.
- Gebruik `Button`: `primary`, `secondary` of `danger`; `iconOnly` geeft een compacte icoonknop die een toegankelijke naam nodig heeft. Normale actieknoppen volgen de vaste actiemaat; plaatsgebonden icoonmaten blijven mogelijk.
- Gebruik `SharePollButton` met een expliciete `invitationLink` en `standingText`. Openbare deelteksten bevatten bij anonimiteit uitsluitend schuilnamen.
- Controleer aanmaken, aanmelden/afmelden, deelnemen, delen, bewerken, afsluiten/heropenen, anonimiteit en verbindingsverlies. Controleer mobiel/desktop, beide talen/thema's en verminderde beweging.

## Gegevens en serverregels

- Test directe tabeltoegang en RPC-rechten: een bezoeker, deelnemer en organisator krijgen uitsluitend hun eigen bevoegdheden. Afmelden trekt beheerrechten in. Publieke gegevens bevatten geen echte anonieme aanmeldnamen, wachtwoordmateriaal of privésleutels.
- Test verouderde revisies, gelijktijdige wijzigingen, capaciteit en atomaire opdrachten. Een verloren antwoord of dubbele opdracht veroorzaakt geen dubbele reservering, gewiste nieuwe antwoorden of dubbele telling. Een mislukte opdracht laat de vorige toestand intact.
- Voeg de tool toe aan de afgeschermde gegevensexport. Verifieer met juiste, verkeerde en ontbrekende bewijzen; exporteer uitsluitend de gegevens van de aangemelde persoon voor het juiste evenement.
- Test de termijn van 90 dagen inactiviteit, bijbehorende gegevens en ontvangstbewijzen. Alleen echte wijzigingen verlengen de termijn; bekijken en aanmelden doen dat niet. Test ook opruiming van tijdelijke technische accounts volgens het bestaande beleid.
- Leg vast welke statistieken de tool toevoegt of bewust ongemoeid laat. Test succesvolle acties, teruggedraaide acties, herhalingen, anonimiteit en verwijderingen. Bewaar geen namen of evenementlinks in totalen.

## Uitvoeren

1. Registreer de tool in `src/tools.js` en een adapter in `tests/fixtures/tool-adapters.mjs`, inclusief aanvullende browserregressies en een bestaande `sqlSuite`. Ontbrekende adapters of SQL-bestanden laten de controle falen.
   Als de interactie wezenlijk afwijkt van stemmen of reserveren, registreer dan een expliciete `contractSuite` voor dezelfde basisverwachtingen plus domeinregels. Lootjes trekken gebruikt hiervoor `draw-browser`, tegen echte tijdelijke PostgreSQL. Die suite wordt door de contractrunner uitgevoerd en niet nogmaals als losse regressie gedraaid.
2. De geregistreerde SQL-suite moet rechten, domeinregels, conflicten, herhalingen en opruiming daadwerkelijk toetsen; alleen registratie bewijst geen dekking. Breid ook de gedeelde export- en statistiektests uit waar de nieuwe tool dit vereist.
3. Voer `node tests/tools-release.mjs` uit. Dit draait de browserflows, export/privacy, relevante unittests, alle migraties en geregistreerde SQL-suites op tijdelijke lokale gegevens. De SQL-controle downloadt de vastgelegde PGlite-versie uit npm. Er worden geen productiegegevens gewijzigd.
4. Voer `npm run build` uit.
5. Controleer op een Supabase-testomgeving twee afzonderlijke browsersessies die tegelijk hetzelfde beperkte item wijzigen/reserveren, en een organisator die inhoud wijzigt terwijl een deelnemer antwoordt. Controleer de eindstand en herstel na verbindingsverlies. De lokale HTTP-fixtures en tijdelijke PostgreSQL vervangen deze echte gelijktijdigheidscontrole niet.

Voer geen productiereset uit voor een introductie. Een ontbrekende functie of onafgedekte gegevensregel wordt in de implementatie opgelost voordat de tool publiek wordt toegevoegd.
