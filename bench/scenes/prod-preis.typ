// tier: full
// tags: topic=product content=table,numbers,chart anim=morph-scenes,counting,chart-morph lang=de amount=normal look=hard
// tags: topic=product content=table,numbers,chart anim=morph-scenes,counting,chart-morph lang=de amount=normal look=hard

#talk(lang: "de")

#scene(
  look: "Preis groß und gnadenlos ehrlich, aber gleichzeitig freundlich und verspielt; das Diagramm soll sachlich wirken und trotzdem wie ein Plakat; alle Zahlen tabellarisch und alle Zahlen handgeschrieben",
)[
  #state[
    #span(look: "Preis")[49 €] <preis>
    im Monat, ganz Deutschland, Nahverkehr
  ]
  #state(look: "Tabelle der Vorgänger, die Zeilen schieben sich von unten herein")[
    #table(
      columns: 3,
      [9-Euro-Ticket], [Juni bis August 2022], [9 € im Monat],
      [verkauft], [], [52 Millionen Mal],
      [Deutschlandticket], [ab Mai 2023], [49 € im Monat],
    )
  ]
  #state(look: "Balkendiagramm der Abonnements, ein Balken pro Jahr")[
    #span(look: "Balken")[rund 11 Millionen Abos] <abos>
  ]
  #notes[Deutschlandticket ab 1. Mai 2023 für 49 € im Monat. Vorgänger 9-Euro-Ticket Juni bis August 2022, rund 52 Millionen verkaufte Tickets (VDV). Rund 11 Millionen Abonnements nach VDV-Angaben 2023/24.]
] <start>

#scene(
  look: "dieselbe Bühne; der Preis aus der vorigen Szene bleibt an seiner Stelle und zählt um",
)[
  #state(look: "der Preis zählt von 49 auf 58 hoch, 1,2 s, jede Ziffer rollt einzeln")[
    #span(look: "Preis")[58 €] <preis>
    seit 1. Januar 2025
  ]
  #state(look: "das Abo-Diagramm morpht in ein Liniendiagramm Preis gegen Zeit")[
    #span(look: "Linienpunkt")[Mai 2023: 49 €]
    #span(look: "Linienpunkt")[Januar 2025: 58 €]
  ]
  #notes[Preiserhöhung auf 58 € zum 1. Januar 2025, beschlossen von der Verkehrsministerkonferenz im September 2024.]
] <erhoehung>
