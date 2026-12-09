// tier: complex
// from: E23 E36 E11
// tags: topic=policy,teaching content=statement,headline,numbers,chart,diagram,table,quote,list,map anim=none,reveal,build,morph-shape,morph-scenes,counting,chart-morph,camera,typo-motion lang=de amount=one-word,normal,dense look=none,vague,exact,hard

#talk(
  look: "nüchtern, Behördengrau #5A5A5A auf Weiß, Akzent #DD0000 sparsam; Serifenschrift nur für Zitate aus dem Grundgesetz, sonst Grotesk; jede Bewegung ruhig und kurz, nie länger als 600 ms",
  lang: "de",
)

#scene[
  Gesetz.
] <titel>

#chapter(
  look: "eine einzige durchgehende Leinwand: eine Karte von Berlin-Mitte von oben, Spree, Reichstagsgebäude, Bundesrat in der Leipziger Straße, Schloss Bellevue; ein Papierbogen, der Entwurf, wandert von Gebäude zu Gebäude, und die Kamera folgt ihm ohne Schnitt, so lange der Weg eben dauert",
)[
  #scene[
    #state[
      = Wer darf ein Gesetz vorschlagen?
      Artikel 76 Grundgesetz
    ]
    #state(look: "drei Absender als Gebäude auf der Karte, aus jedem kommt ein Pfeil zum Entwurf")[
      - die Bundesregierung
      - der Bundestag, aus seiner Mitte
      - der Bundesrat
    ]
    #state(
      look: "der Papierbogen erscheint bei der Bundesregierung, eine Seite, leer bis auf den Titel",
    )[
      #span(look: "der Entwurf")[Entwurf eines Gesetzes] <entwurf>
    ]
    #notes[Art. 76 Abs. 1 GG. Aus der Mitte des Bundestages heißt: von einer Fraktion oder fünf Prozent der Abgeordneten (§ 76 GO-BT).]
  ] <initiative>

  #scene[
    #state(
      look: "der Entwurf wandert zum Bundesrat in der Leipziger Straße; eine Uhr daneben läuft 6 Wochen ab",
    )[
      #span(look: "der Entwurf")[Stellungnahme in 6 Wochen] <entwurf>
    ]
    #notes[Vorlagen der Bundesregierung gehen zuerst dem Bundesrat zu, der binnen sechs Wochen Stellung nehmen kann (Art. 76 Abs. 2 GG).]
  ] <erster-durchgang>

  #scene(look: "Kamera fährt mit dem Entwurf über die Spree zum Reichstagsgebäude")[
    #state[
      = Drei Lesungen
      Im Bundestag
    ]
    #state(
      look: "der Entwurf bekommt drei Stempel, einen pro Lesung; zwischen erster und zweiter Lesung zerfällt er in Ausschusspapiere und setzt sich wieder zusammen",
    )[
      #span(look: "der Entwurf")[1. Lesung · Ausschüsse · 2. Lesung · 3. Lesung] <entwurf>
    ]
    #notes[Beratung in drei Lesungen, Ausschussarbeit nach der ersten Lesung (§§ 78 bis 86 GO-BT).]
  ] <lesungen>

  #scene[
    #state(
      look: "630 Punkte als Halbkreis des Plenarsaals, sie füllen sich, der Zähler zählt die Ja-Stimmen",
    )[
      #span(look: "Zähler")[Mehrheit der abgegebenen Stimmen]
      630 Abgeordnete
    ]
    #state[
      #span(look: "der Entwurf, jetzt mit einem roten Siegel")[Gesetzesbeschluss] <entwurf>
    ]
    #notes[Der Bundestag beschließt mit der Mehrheit der abgegebenen Stimmen (Art. 42 Abs. 2 GG). 630 Sitze seit der Bundestagswahl 2025.]
  ] <beschluss>

  #scene(
    look: "der Entwurf wandert zurück zum Bundesrat; 69 Punkte, nach Ländern gruppiert, ein Land stimmt immer einheitlich",
  )[
    #state[
      #span(look: "der Entwurf")[zweiter Durchgang] <entwurf>
      69 Stimmen, 35 sind die Mehrheit
    ]
    #state(look: "der Weg gabelt sich in zwei Pfade, die sich als Diagramm aufbauen")[
      #span(look: "Pfad links")[Einspruchsgesetz: Bundestag kann überstimmen]
      #span(look: "Pfad rechts")[Zustimmungsgesetz: ohne Bundesrat kein Gesetz]
    ]
    #notes[Bundesrat mit 69 Stimmen, jedes Land stimmt einheitlich ab (Art. 51 GG). Einspruchs- und Zustimmungsgesetze nach Art. 77 und 78 GG.]
  ] <bundesrat>

  #scene[
    #state(
      look: "ein runder Tisch mit 32 Stühlen, 16 rot für den Bundestag, 16 grau für den Bundesrat; der Entwurf liegt in der Mitte",
    )[
      = Vermittlungsausschuss
      16 aus dem Bundestag, 16 aus dem Bundesrat
    ]
    #state[
      #span(look: "der Entwurf")[Einigungsvorschlag] <entwurf>
    ]
    #notes[Vermittlungsausschuss nach Art. 77 Abs. 2 GG, je 16 Mitglieder aus Bundestag und Bundesrat (Geschäftsordnung des Vermittlungsausschusses).]
  ] <vermittlung>

  #scene(look: "die Kamera folgt dem Entwurf durch den Tiergarten zum Schloss Bellevue")[
    #state[
      #span(look: "der Entwurf, jetzt mit Unterschrift")[ausgefertigt] <entwurf>
      Der Bundespräsident prüft und unterschreibt.
    ]
    #notes[Ausfertigung durch den Bundespräsidenten nach Gegenzeichnung (Art. 82 Abs. 1, Art. 58 GG).]
  ] <bellevue>

  #scene[
    #state(
      look: "der Papierbogen faltet sich zu einem Bildschirm: das Bundesgesetzblatt, seit 2023 nur noch elektronisch",
    )[
      #span(look: "der Entwurf, jetzt ein Bildschirm")[verkündet] <entwurf>
    ]
    #state(look: "ein Kalender, 14 Tage werden abgehakt")[
      Ohne eigenes Datum gilt es ab dem 14. Tag nach der Ausgabe.
    ]
    #notes[Verkündung im Bundesgesetzblatt, seit 1. Januar 2023 elektronisch (Gesetz zur Modernisierung des Verkündungs- und Bekanntmachungswesens). Inkrafttreten mangels Bestimmung am vierzehnten Tag nach Ausgabe (Art. 82 Abs. 2 GG).]
  ] <verkuendung>
]

#chapter(
  look: "laut und plakativ, knallige Verläufe von Magenta nach Orange, Zahlen so groß wie das Bild",
)[
  #scene(
    look: "die volle Fläche, Kante an Kante, jede Zahl lesbar, eine Tabelle, die man in drei Sekunden versteht",
  )[
    #table(
      columns: 3,
      [Was], [Zahl], [Wo],
      [Abgeordnete im Bundestag], [630], [Bundeswahlgesetz],
      [Stimmen im Bundesrat], [69], [Art. 51 GG],
      [Mehrheit im Bundesrat], [35], [Art. 52 GG],
      [Mitglieder im Vermittlungsausschuss], [32], [GO-VA],
      [Frist für die erste Stellungnahme], [6 Wochen], [Art. 76 GG],
      [Einspruch überstimmen, einfacher Einspruch], [316], [Art. 77 GG],
      [Einspruch mit Zweidrittelmehrheit überstimmen], [zwei Drittel, mindestens 316], [Art. 77 GG],
      [Grundgesetz ändern, Bundestag], [420], [Art. 79 GG],
      [Grundgesetz ändern, Bundesrat], [46], [Art. 79 GG],
      [Inkrafttreten ohne Datum], [14. Tag], [Art. 82 GG],
    )
    #notes[Mehrheit der Mitglieder des Bundestages: 316 von 630 (Art. 121 GG). Zwei Drittel: 420 von 630 und 46 von 69 (Art. 79 Abs. 2 GG).]
  ] <zahlen>

  #scene[
    #state(look: "ein Balken, 630 Sitze breit; er füllt sich bis 316, die Zahl zählt mit")[
      #span(look: "Balken")[316 von 630] <balken>
      reichen für ein einfaches Gesetz gegen den Einspruch
    ]
    #state(
      look: "derselbe Balken wächst auf 420, dann morpht er in zwei Balken, Bundestag und Bundesrat",
    )[
      #span(look: "Balken")[420 von 630 · 46 von 69] <balken>
      braucht eine Änderung des Grundgesetzes
    ]
  ] <mehrheiten>

  #scene(
    look: "nur der Text, gesetzt wie in Stein gemeißelt; die Wörter erscheinen eins nach dem anderen, und die Wörter Artikeln 1 und 20 bleiben am Ende stehen, als einzige in Rot",
  )[
    Eine Änderung dieses Grundgesetzes, durch welche die Gliederung des Bundes in Länder, die grundsätzliche Mitwirkung der Länder bei der Gesetzgebung oder die in den Artikeln 1 und 20 niedergelegten Grundsätze berührt werden, ist unzulässig.
    #notes[Art. 79 Abs. 3 GG, die Ewigkeitsklausel.]
  ] <ewigkeit>
]

#scene[
  #span(look: "die Neonschrift einer Bar, flackernd, pink")[Fragen?] <fragen>
] <ende>
