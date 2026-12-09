// tier: full
// tags: topic=history content=code,quote,timeline,numbers,diagram anim=counting,reveal,distortion lang=en amount=one-word,normal look=hard

#scene(
  look: "the inside of a 1969 mission control console but rendered as pure vector, no photos; amber DSKY digits on black; every alarm number must look like it hurts, the screen flickers on it but the flicker must never make any digit unreadable",
)[
  #state(look: "only the code, huge, centred, glowing amber")[1202]
  #state(look: "a mission clock in the top right counts the descent from 102:38:00 to 102:45:40")[
    #span(look: "clock")[102:45:40]
    #span(look: "alarm list, one line each")[1202 · 1201 · 1202 · 1202 · 1201]
  ]
  #state(
    look: "diagram of the computer's executive: 7 core sets as boxes, the radar job keeps stealing one; on overflow the boxes empty and only the high priority jobs refill",
  )[
    #span(look: "box row")[7 core sets]
    #span(look: "highlighted")[Restart, keep only what matters]
  ]
  #state(look: "code in a monospaced panel; the routine name line is highlighted")[
    ```
    # BURN, BABY, BURN -- MASTER IGNITION ROUTINE
    ```
  ]
  #state(look: "quote set like a radio transcript, with the speaker in small caps")[
    #span(look: "speaker")[CAPCOM, Charlie Duke]
    Roger. We got, we're GO on that alarm.
  ]
  #notes[
    Apollo 11 lunar descent, 20 July 1969: program alarms 1202 and 1201 (executive overflow) while the rendezvous radar loaded the guidance computer. The executive restarted and kept the high priority jobs; landing at 102:45:40 ground elapsed time. Routine name from the Luminary099 source (file BURN_BABY_BURN--MASTER_IGNITION_ROUTINE). Quote from the Apollo 11 air-to-ground transcript.
  ]
]
