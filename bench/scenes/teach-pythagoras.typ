// tier: full
// from: E32
// tags: topic=teaching content=illustration,diagram,statement,quote,code anim=morph-shape,morph-scenes lang=de amount=normal look=hard
// tags: topic=teaching content=illustration,diagram,statement,quote,code anim=morph-shape,morph-scenes lang=de amount=normal look=hard

#talk(lang: "de")

#scene(
  look: "die drei Quadrate müssen zugleich mathematisch exakt und völlig handgezeichnet wirken, mit zittrigen Kanten, die trotzdem bis auf den Pixel stimmen; keine Farbe außer Schwarz, und dennoch muss man a, b und c sofort auseinanderhalten",
)[
  #state[
    #span(look: "rechtwinkliges Dreieck")[a, b, c] <dreieck>
  ]
  #state(look: "auf jeder Seite wächst ein Quadrat aus der Kante")[
    #span(look: "Quadrat an a")[a²] <qa>
    #span(look: "Quadrat an b")[b²] <qb>
    #span(look: "Quadrat an c")[c²] <qc>
  ]
  #state(look: "Zitat klein, unten, kursiv")[
    Es gibt keinen Königsweg zur Geometrie.
  ]
  #notes[Euklid, Elemente I.47. Das Zitat wird Euklid durch Proklos zugeschrieben.]
] <quadrate>

#scene(
  look: "dieselben Quadrate aus der vorigen Szene; das Quadrat über c zerlegt sich in Teile, die in die Quadrate über a und b gleiten; die Fläche darf in keinem Bild kleiner aussehen als vorher",
)[
  #state[
    #span(look: "Quadrat an c")[c²] <qc>
  ]
  #state(look: "die Teile setzen sich in a² und b² zusammen; Dreieck bleibt stehen")[
    #span(look: "Quadrat an a")[a²] <qa>
    #span(look: "Quadrat an b")[b²] <qb>
    a² + b² = c²
  ]
  #state(look: "Code unten rechts, klein")[
    ```python
    c = (a * a + b * b) ** 0.5
    ```
  ]
  #notes[Zerlegungsbeweis: Die Teile des Quadrats über der Hypotenuse füllen genau die beiden Kathetenquadrate.]
] <beweis>
