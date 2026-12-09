// tier: full
// from: pdoom-mexicat
// tags: topic=science content=diagram,numbers anim=camera,counting lang=en amount=normal look=hard

#scene(
  look: "one continuous 3D camera falling straight down through the ocean that never cuts; each zone is a translucent horizontal plane the camera passes through, its name engraved on the plane in perspective so it slides towards the lens and overhead; light dies with depth, blue to black by the third zone, after that only drifting bioluminescent specks; a depth gauge on the right edge counts metres in step with the fall, never ahead of the camera; particles drift upward past the lens for parallax",
)[
  #state(look: "start just below the surface, sun shafts swaying")[
    = Epipelagic
    0 to 200 m: enough light for photosynthesis
  ]
  #state[
    = Mesopelagic
    200 to 1,000 m: twilight, too dark for plants
  ]
  #state[
    = Bathypelagic
    1,000 to 4,000 m: no sunlight at all
  ]
  #state[
    = Abyssopelagic
    4,000 to 6,000 m: near freezing, crushing pressure
  ]
  #state(
    look: "the fall brakes and lands on the trench floor, raising a slow silt cloud; the gauge stops on the last number; the camera tilts up and the whole column above shows as thin stacked planes",
  )[
    = Hadal
    6,000 m to nearly 11,000 m in the Challenger Deep
  ]
  #notes[Zone boundaries: NOAA Ocean Service, "How far does light travel in the ocean?" and NOAA Ocean Exploration, ocean zones (epipelagic to 200 m, mesopelagic to 1,000 m, bathypelagic to 4,000 m, abyssopelagic to 6,000 m, hadal below). Challenger Deep in the Mariana Trench is the deepest known point, close to 11,000 m.]
]
