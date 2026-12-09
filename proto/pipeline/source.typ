#import "pre2.typ": *

#scene(look: "left a morphing SVG, right headline and subtitle")[
  #state(look: "smooth gray circle")[
    = Durchschnitt
    Ohne Vorgaben
  ]
  #state(look: "sharp 8-pointed amber star with glowing tip dots")[
    = Exakt
    100 % sicher
  ]
  #state(look: "irregular rose criss-cross mess")[
    = Exakt falsch
    Geraten & vorgegeben
  ]
  #state(look: "sharp emerald star")[
    #span(look: "amber rule")[100 % sicher → exakt]
    #span(look: "emerald rule")[Unsicher → fragen · Websuche]
  ]
  #notes[Ohne Vorgaben zieht KI immer zum Durchschnitt.]
]

#scene(look: "asymmetric 50/50 split, second half appears on click")[
  #state[#span(look: "giant green")[+20%] #span(look: "muted")[perceived faster]]
  #state[#span(look: "giant red")[-19%] #span(look: "muted")[measured slower · METR 2025]]
]

#scene(look: "code left, faint watermark 01, line 2 highlighted")[
  #state[
    ```ts
    export function hashVisuals(ast: VisualAST, model: string) {
      return sha256(`${ast}::${model}`)
    }
    ```
  ]
  #state[#span(look: "green badge, appears on click")[0 tokens]]
]

#scene(look: "centered")[#span(look: "super absurdly crooked and jagged, every letter at its own angle and height")[Prompts as Source]]
