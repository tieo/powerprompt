// tier: full
// tags: topic=personal content=map,list,timeline anim=camera,build,morph-shape,morph-scenes lang=de amount=normal look=exact
// tags: topic=personal content=map,list,timeline anim=camera,build,morph-shape,morph-scenes lang=de amount=normal look=exact

#talk(lang: "de")

#scene(
  look: "Stadtkarte von Hamburg in Draufsicht, Wasser #A9CCE3, Straßen #FFFFFF auf #EDEAE3; eine Stecknadel #E4572E mit 24 px Kopf; Umzugskartons als isometrische Würfel, 48 px",
)[
  #state[
    #span(look: "Stecknadel")[Hamburg] <nadel>
  ]
  #state(look: "Kartons stapeln sich neben der Nadel, einer pro Zeile, 120 ms versetzt")[
    - 23 Kartons
    - 1 Fahrrad
    - 2 Pflanzen, eine überlebt
  ]
  #state(look: "eine Zeitleiste unten mit 3 Tagen")[
    Freitag packen · Samstag fahren · Sonntag schlafen
  ]
] <hamburg>

#scene(
  look: "die Kamera fährt in 2,4 s über eine Deutschlandkarte nach Süden; die Stecknadel aus der vorigen Szene wandert mit und morpht dabei von der Hamburger Hafenkontur zur Silhouette der Frauenkirche",
)[
  #state[
    #span(look: "Stecknadel")[München] <nadel>
    612 km Luftlinie
  ]
  #state(look: "die Kartons aus der vorigen Szene fallen einzeln auf die neue Karte")[
    - 23 Kartons
    - 1 Fahrrad
    - 1 Pflanze
  ]
  #notes[Persönliche Geschichte. Luftlinie Hamburg bis München rund 612 km (Großkreisentfernung der Stadtzentren).]
] <muenchen>
