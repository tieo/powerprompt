// tier: smoke
// from: E36
// tags: topic=policy content=map,illustration anim=morph-scenes,camera,distortion lang=de amount=normal look=exact
// tags: topic=policy content=map,illustration anim=morph-scenes,camera,distortion lang=de amount=normal look=exact

#talk(lang: "de")

#scene(
  look: "Europakarte, Land #E9E4D8, Meer #CFE0E8, Grenzen 1,5 px #3B3B3B; Schengen-Staaten #2E5EAA; Kamera startet über dem Dreiländereck Luxemburg, Frankreich, Deutschland mit 8-fachem Zoom",
)[
  #state(look: "ein Schiff als 32 px Silhouette auf der Mosel, Text links daneben")[
    = 14. Juni 1985
    Schengen, an Bord der Princesse Marie-Astrid
  ]
  #state(
    look: "Kamera zoomt in 1,8 s auf ganz Westeuropa heraus; fünf Staaten färben sich nacheinander, 200 ms versetzt",
  )[
    #span(
      look: "Staatenliste",
    )[Belgien · Deutschland · Frankreich · Luxemburg · Niederlande] <staaten>
  ]
] <vertrag>

#scene(
  look: "dieselbe Karte, Kamera fährt auf ganz Europa heraus; die Grenzlinien zwischen den Schengen-Staaten zittern 400 ms, zerfallen in Punkte und verschwinden; Außengrenzen bleiben scharf",
)[
  #state[
    #span(look: "Staatenliste")[29 Staaten] <staaten>
    seit 1. Januar 2025
  ]
  #state(look: "eine Zahl unten rechts, 96 px")[
    Grenzkontrollen abgeschafft seit 26. März 1995
  ]
  #notes[Schengener Übereinkommen, unterzeichnet am 14. Juni 1985 auf dem Fahrgastschiff Princesse Marie-Astrid bei Schengen von Belgien, Deutschland, Frankreich, Luxemburg und den Niederlanden. In Kraft gesetzt am 26. März 1995. Seit 1. Januar 2025 mit Bulgarien und Rumänien 29 Staaten (Europäische Kommission).]
] <heute>
