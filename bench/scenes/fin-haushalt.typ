// tier: full
// from: E11
// tags: topic=finance content=chart,numbers,list,diagram,table,statement anim=build,counting,morph-shape lang=de amount=dense look=exact

#talk(lang: "de")

#scene(
  look: "ein einziger Balken in #1F4FD1, 120 px breit, mittig; Hintergrund #F7F7F4; Zahlen in Inter Tabular, 64 px; Teilbalken versetzt um 33 ms; nie ein Kreisdiagramm",
)[
  #state(
    look: "Balken wächst in 900 ms von 20 % auf 300 % seiner Höhe, die Zahl zählt dabei von 0 hoch",
  )[
    #span(look: "Zahl über dem Balken")[476,8 Mrd. €]
    Bundeshaushalt 2024
  ]
  #state(
    look: "der Balken teilt sich in Teilbalken, die nach rechts in eine Reihe wandern; jeder Teilbalken behält seine Höhe und ist beschriftet",
  )[
    - Arbeit und Soziales: 175,7 Mrd. €
    - Verteidigung: 52,0 Mrd. €
    - Bildung und Forschung: 20,3 Mrd. €
    - Gesundheit: 16,7 Mrd. €
    - Alles andere: 212,1 Mrd. €
  ]
  #state(
    look: "der Teilbalken Arbeit und Soziales morpht in einen Kreis aus 3 Dritteln, eines davon gefüllt und etwas mehr",
  )[
    Mehr als jeder dritte Euro geht in Arbeit und Soziales.
  ]
  #state(
    look: "Tabelle rechts, 28 px, Spalte Anteil rechtsbündig; der Teilbalken jeder Zeile leuchtet auf, wenn sie erscheint",
  )[
    #table(
      columns: 3,
      [Bereich], [Mrd. €], [Anteil],
      [Arbeit und Soziales], [175,7], [36,8 %],
      [Verteidigung], [52,0], [10,9 %],
      [Bildung und Forschung], [20,3], [4,3 %],
      [Gesundheit], [16,7], [3,5 %],
    )
  ]
  #notes[Bundeshaushalt 2024, Soll, Einzelpläne gerundet (Bundesministerium der Finanzen, bundeshaushalt.de). Anteile berechnet auf 476,8 Mrd. €.]
]
