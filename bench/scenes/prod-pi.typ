// tier: smoke
// from: E06
// tags: topic=product content=illustration,numbers,table,diagram,timeline,map anim=camera,counting,reveal,morph-shape lang=de amount=dense look=vague,exact

#talk(lang: "de")

#scene(
  look: "verspielt, aber aufgeräumt; eine Platine in Draufsicht bleibt die ganze Szene über in der Mitte, alles andere kreist um sie",
)[
  #state(
    look: "Platine exakt 85 × 56 mm im Verhältnis, grün #1E7B3A, Bauteile als flache Rechtecke; Preis oben rechts in 96 px",
  )[
    = Raspberry Pi
    29. Februar 2012 · 35 \$
  ]
  #state(
    look: "die Platine morpht von Modell zu Modell: Bauteile wandern an ihre neuen Plätze, Anschlüsse wachsen oder verschwinden; eine Zeitleiste unten markiert das aktuelle Modell",
  )[
    - 2012 Model B · 700 MHz, 1 Kern
    - 2015 Pi 2 · 900 MHz, 4 Kerne
    - 2016 Pi 3 · 1,2 GHz, 64 Bit, WLAN
    - 2019 Pi 4 · 1,5 GHz, bis 8 GB
    - 2023 Pi 5 · 2,4 GHz
  ]
  #state(
    look: "die Kamera zieht von der Platine auf eine Karte von Großbritannien zurück; ein Punkt in Südwales",
  )[
    #span(look: "Kartenpunkt")[Pencoed, Wales] Hier wird gefertigt
  ]
  #state(look: "Zähler zählt in 2 s hoch, darunter eine kleine Tabelle")[
    #span(look: "Zähler")[über 60 Millionen] verkaufte Geräte
    #table(
      columns: 2,
      [Ziel 2012], [Schulen, Informatikunterricht],
      [Heute], [Industrie, Bastelkeller, Schulen],
    )
  ]
  #notes[Model B erschien am 29. Februar 2012 für 35 US-Dollar. Taktraten nach den offiziellen Produktseiten von Raspberry Pi Ltd. Fertigung im Sony UK Technology Centre in Pencoed. Über 60 Millionen verkaufte Einheiten bis 2024 (Raspberry Pi Holdings, Börsenprospekt 2024).]
]
