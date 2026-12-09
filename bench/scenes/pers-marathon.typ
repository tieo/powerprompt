// tier: full
// tags: topic=personal content=chart,numbers,table anim=chart-morph,counting lang=de amount=one-word,dense look=hard

#talk(lang: "de")

#scene(
  look: "Zahlen so groß, dass sie aus dem Bild ragen, aber immer vollständig lesbar; ein Diagramm, das gleichzeitig ein Höhenprofil und eine Pulskurve ist; Schwarz-Weiß, aber die Pace muss rot sein",
)[
  #state(look: "nur die Zahl, zählt von 0 hoch")[42,195]
  #state(look: "Balkendiagramm der Wochenkilometer über 16 Wochen Training")[
    #span(look: "Balken")[Woche 1: 25 km]
    #span(look: "Balken")[Woche 12: 68 km]
    #span(look: "Balken")[Woche 16: 20 km]
  ]
  #state(
    look: "die Balken morphen in eine Linie der Kilometerzeiten des Rennens; sie steigt ab Kilometer 30",
  )[
    #span(look: "Linienpunkt")[km 10: 5:28]
    #span(look: "Linienpunkt")[km 30: 5:35]
    #span(look: "Linienpunkt")[km 40: 6:40]
  ]
  #state(look: "Tabelle, die Zeilen zählen ihre Zeiten hoch")[
    #table(
      columns: 2,
      [Ich, erster Marathon], [4:08:51],
      [Eliud Kipchoge, Berlin 2022], [2:01:09],
      [Kelvin Kiptum, Chicago 2023], [2:00:35],
    )
  ]
  #notes[Persönliche Geschichte, eigene Zeiten. Marathondistanz 42,195 km seit 1921 festgelegt (World Athletics). Kipchoge 2:01:09 Berlin 2022; Weltrekord Kiptum 2:00:35, Chicago 8. Oktober 2023 (World Athletics).]
]
